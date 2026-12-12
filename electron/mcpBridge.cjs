'use strict';

/**
 * electron/mcpBridge.cjs
 * VaultEngine と Electron メインプロセスを MCP プロトコルハンドラ（shared/mcpProtocol.ts）へ接続するホストおよび
 * AI CLI サブプロセス（mcpServer.cjs）とのプロセス間通信（Named Pipe / Unix Domain Socket）ブリッジ。
 */

const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const shared = require('./shared-dist/index.js');
const { callGoogleWorkspaceGas } = require('./googleWorkspaceGas.cjs');
const { readWebPage, markAiTouchedLink } = require('./webPage/readWebPage.cjs');
const { callNotebookTool, NOTEBOOK_WRITE_KINDS } = require('./notebook/notebookTools.cjs');

const PROJECT_THINK_TAG_RE = /^(?:\*\s+)?\[(?:([A-Za-z0-9_-]+):)?([^\]:\s]+)\]/;

/**
 * Project 本文からリンクされている Think ID 一覧を抽出する。
 */
function extractLinkedIdsFromProjectBody(body) {
  const ids = new Set();
  for (const line of String(body || '').split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    const tagMatch = s.match(PROJECT_THINK_TAG_RE);
    if (tagMatch && shared.isSafeThinkId(tagMatch[2])) {
      ids.add(tagMatch[2]);
      continue;
    }
    if (s.startsWith('* ')) {
      const candidate = s.slice(2).split('|')[0].trim().replace(/^\[|\]$/g, '');
      if (shared.isSafeThinkId(candidate)) {
        ids.add(candidate);
      }
    }
  }
  return ids;
}

/**
 * Project 本文の「# 対象」セクション（または末尾）に新規 Think 参照行を追加する。
 */
function appendThinkToProjectBody(body, item) {
  const tag = shared.projectTargetTag(item.category);
  const targetLine = item.title ? `[${tag}:${item.thinkid}]: ${item.title}` : `[${tag}:${item.thinkid}]`;
  const existingIds = extractLinkedIdsFromProjectBody(body);
  if (existingIds.has(item.thinkid)) return body;

  const lines = String(body || '').split(/\r?\n/);
  const targetHeadingIdx = lines.findIndex((l) => /^#\s+対象\s*$/.test(l.trim()));
  if (targetHeadingIdx === -1) {
    const trimmed = String(body || '').trimEnd();
    return trimmed ? `${trimmed}\n${targetLine}` : targetLine;
  }

  let nextHeadingIdx = lines.findIndex(
    (l, idx) => idx > targetHeadingIdx && /^#+\s+/.test(l.trim()),
  );
  if (nextHeadingIdx === -1) nextHeadingIdx = lines.length;

  return [
    ...lines.slice(0, nextHeadingIdx),
    targetLine,
    ...lines.slice(nextHeadingIdx),
  ].join('\n');
}

/**
 * 既存 ID と衝突しない新規 thinkid (yyyy-MM-dd-HHmmss) を生成する。
 */
function generateUniqueThinkId(existingIdsSet, baseDate = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const formatId = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;

  let current = new Date(baseDate.getTime());
  for (let i = 0; i < 60; i++) {
    const id = formatId(current);
    if (!existingIdsSet.has(id)) return id;
    current = new Date(current.getTime() - 1000);
  }
  return `${formatId(baseDate)}-${crypto.randomBytes(2).toString('hex')}`;
}

/** shared.classifyMcpError が優先して読む `code` を付けた Error を作る。 */
function createCodedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/** 書き換えの前の版を残す。タイトル行しかない Think は残さない（画面の snapshotBeforeWrite と同じ）。失敗しても書き換えは止めない */
function snapshotBeforeAiWrite(vaultEngine, existing) {
  if (!String(existing.body || '').trim()) return;
  try {
    vaultEngine.createSnapshot(existing.meta.thinkid);
  } catch (err) {
    console.warn(`[mcpBridge] 書き換え前のスナップショットを作れませんでした (${existing.meta.thinkid}):`, err);
  }
}

class ThinktankMcpHost {
  /**
   * @param {{
   *   vaultEngine: import('./vaultEngine.cjs').VaultEngine,
   *   isThinkDirty?: (thinkid: string) => Promise<boolean> | boolean,
   *   onRecordMutated?: (event: { action: string, thinkid: string, projectId?: string, candidateId?: string, snapshotBefore?: boolean }) => Promise<void> | void,
   *   webFetch?: typeof fetch,
   *   runNlm?: ReturnType<import('./notebook/nlmRunner.cjs').createNlmRunner> | null,
   * }} options
   *   webFetch: Web のページを取る fetch（テスト用。省略時は Electron の net.fetch）
   *   runNlm: Notebook の道具が nlm を実行する関数。渡したホストだけが Notebook を操作する
   *   （MCP サーバーの子プロセスの予備のホストには渡さない。中継が時間切れになったとき、Notebook の作成などを二重に行わないため）
   */
  constructor({ vaultEngine, isThinkDirty, onRecordMutated, webFetch, runNlm }) {
    if (!vaultEngine) {
      throw new Error('ThinktankMcpHost requires a vaultEngine instance.');
    }
    this.vaultEngine = vaultEngine;
    this.isThinkDirty = isThinkDirty || null;
    this.onRecordMutated = onRecordMutated || null;
    this.webFetch = webFetch || null;
    this.runNlm = runNlm || null;
  }

  async search({ query, limit = 50, category }) {
    const effectiveQuery = category ? `category:${category} ${query || ''}`.trim() : (query || '');
    return this.vaultEngine.search(effectiveQuery, limit);
  }

  async listMeta({ projectId, category, limit = 50 } = {}) {
    let metas = this.vaultEngine.listMeta();

    if (projectId) {
      const projectRec = this.vaultEngine.getRecord(projectId);
      const linkedIds = new Set();
      if (projectRec) {
        for (const id of extractLinkedIdsFromProjectBody(projectRec.body)) {
          linkedIds.add(id);
        }
        if (projectRec.meta.relatedIds) {
          for (const id of String(projectRec.meta.relatedIds).split(',')) {
            const trimmed = id.trim();
            if (trimmed) linkedIds.add(trimmed);
          }
        }
      }
      metas = metas.filter((m) => {
        if (m.thinkid === projectId) return false;
        if (linkedIds.has(m.thinkid)) return true;
        if (m.relatedIds) {
          const rels = String(m.relatedIds)
            .split(',')
            .map((s) => s.trim());
          if (rels.includes(projectId)) return true;
        }
        return false;
      });
    }

    if (category) {
      const catLower = category.toLowerCase();
      metas = metas.filter((m) => {
        const mCat = String(m.category || '').toLowerCase();
        if (catLower === 'project') {
          return mCat === 'project' || mCat === 'bundle';
        }
        return mCat === catLower;
      });
    }

    return metas.slice(0, limit);
  }

  async getRecord({ thinkid, includeSupport = true }) {
    const rec = this.vaultEngine.getRecord(thinkid);
    if (!rec) return null;
    return {
      meta: rec.meta,
      body: rec.body,
      support: includeSupport !== false ? rec.support : {},
      updatedAt: rec.updatedAt,
    };
  }

  async getProjectContext({ projectId }) {
    const rec = this.vaultEngine.getRecord(projectId);
    if (!rec) return null;
    const profile = this.vaultEngine.getActiveDomainProfile();
    const ops = shared.extractOperationsState(rec.support, profile);
    const relatedThinks = await this.listMeta({ projectId, limit: 100 });
    return {
      projectId,
      title: rec.meta.title,
      updatedAt: rec.updatedAt,
      body: rec.body,
      thinkSupport:
        rec.support && typeof rec.support.thinkSupport === 'object'
          ? rec.support.thinkSupport
          : undefined,
      relatedThinks,
      activePromotedRecords: ops.promotedRecords.filter((r) => r.status !== 'superseded'),
      pendingCandidates: ops.promotionCandidates.filter((c) => c.status === 'pending_review'),
      gates: ops.gates,
    };
  }

  async createThink({
    title,
    body = '',
    category = 'memo',
    keywords = '',
    relatedIds = '',
    projectId,
    projectIds,
  }) {
    // linkファイルは1リンク1ファイル。同じ # Link の linkファイルがあれば作らずそれを使う
    const isLinks = shared.normalizeCategory(String(category || 'memo')) === 'links';
    const linkTarget = isLinks ? shared.linkTargetOfLinkContent(`${title}\n${body}`) : '';
    const reused = linkTarget ? this.findLinkRecord(linkTarget) : null;
    const existingIds = reused ? null : new Set(this.vaultEngine.listMeta().map((m) => m.thinkid));
    const thinkid = reused ? reused.meta.thinkid : generateUniqueThinkId(existingIds);

    // projectId（後方互換）と projectIds をまとめ、順序を保ったまま重複を除く。先頭が親（ホーム）Project。
    const targetProjectIds = [];
    for (const id of [projectId, ...(Array.isArray(projectIds) ? projectIds : [])]) {
      if (id && !targetProjectIds.includes(id)) targetProjectIds.push(id);
    }

    const relSet = new Set(
      String(relatedIds || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    );
    for (const id of targetProjectIds) relSet.add(id);

    const savedMeta = reused
      ? reused.meta
      : this.vaultEngine.saveRecord({
          thinkid,
          title,
          body,
          category,
          keywords,
          relatedIds: Array.from(relSet).join(','),
          // 一覧のメタデータだけで重複を判定できるよう、リンク先を控えておく（画面の CreateLinksThink と同じ）
          ...(linkTarget ? { metadata: { linkTarget } } : {}),
        });
    if (isLinks && !reused) markAiTouchedLink(thinkid);
    const projectItem = reused
      ? { thinkid, category: reused.meta.category, title: reused.meta.title }
      : { thinkid, category, title };

    // 画面で編集中の Project は保護して書き込まない（Think 側の relatedIds では紐づく）。
    const updatedProjectIds = [];
    for (const targetId of targetProjectIds) {
      const projectRec = this.vaultEngine.getRecord(targetId);
      if (!projectRec) continue;
      const projectDirty = this.isThinkDirty ? await this.isThinkDirty(targetId) : false;
      if (projectDirty) continue;
      const nextProjectBody = appendThinkToProjectBody(projectRec.body, projectItem);
      const projectRelSet = new Set(
        String(projectRec.meta.relatedIds || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      );
      // 既存の linkファイルを使うときは、すでに載っている Project を書き直さない
      if (reused && nextProjectBody === projectRec.body && projectRelSet.has(thinkid)) continue;
      projectRelSet.add(thinkid);
      this.vaultEngine.saveRecord({
        thinkid: targetId,
        title: projectRec.meta.title,
        body: nextProjectBody,
        category: projectRec.meta.category,
        keywords: projectRec.meta.keywords,
        relatedIds: Array.from(projectRelSet).join(','),
      });
      updatedProjectIds.push(targetId);
    }

    if (this.onRecordMutated) {
      if (reused) {
        for (const id of updatedProjectIds) await this.onRecordMutated({ action: 'update', thinkid: id });
      } else {
        await this.onRecordMutated({ action: 'create', thinkid, projectId: targetProjectIds[0] });
        // 画面側は create イベントの projectRecord（先頭 Project）しか反映しないため、他の Project は個別に通知する。
        for (const extraId of updatedProjectIds) {
          if (extraId === targetProjectIds[0]) continue;
          await this.onRecordMutated({ action: 'update', thinkid: extraId });
        }
      }
    }
    // reused: 新しく作らず、同じリンク先の既存 linkファイルを返した
    return reused ? { ...savedMeta, reused: true } : savedMeta;
  }

  /**
   * 同じリンク先（# Link の値）の linkファイルを Vault の全 linkファイルから探す。
   * メタデータの控え（linkTarget）が合うものは本文で確かめ、控えの無い旧ファイルは本文を読んで比べる。
   * @returns {{ meta: object, body: string } | null}
   */
  findLinkRecord(target) {
    const key = shared.linkTargetKey(target);
    if (!key) return null;
    const links = this.vaultEngine
      .listMeta()
      .filter((m) => !m.isDeleted && shared.normalizeCategory(String(m.category || '')) === 'links');
    const recordedOf = (m) => (m.metadata && typeof m.metadata.linkTarget === 'string' ? m.metadata.linkTarget : null);
    const bodyMatches = (m) => {
      const rec = this.vaultEngine.getRecord(m.thinkid);
      if (!rec) return null;
      return shared.linkTargetKey(shared.linkTargetOfLinkContent(`${rec.meta.title}\n${rec.body}`)) === key ? rec : null;
    };
    for (const m of links) {
      const recorded = recordedOf(m);
      if (recorded === null || shared.linkTargetKey(recorded) !== key) continue;
      const rec = bodyMatches(m);
      if (rec) return rec;
    }
    for (const m of links) {
      if (recordedOf(m) !== null) continue;
      const rec = bodyMatches(m);
      if (rec) return rec;
    }
    return null;
  }

  async updateThink({ thinkid, expectedVersion, title, body, appendBody, keywords, relatedIds }) {
    if (this.isThinkDirty && (await this.isThinkDirty(thinkid))) {
      throw createCodedError(
        'EDITING_IN_PROGRESS',
        `Think "${thinkid}" は現在画面のエディタで編集中（未保存変更あり）のため、AI からの上書きは保護されています。`,
      );
    }

    const existing = this.vaultEngine.getRecord(thinkid);
    if (!existing) {
      throw createCodedError('NOT_FOUND', `更新対象の Think が見つかりません: ${thinkid}`);
    }

    let nextBody = existing.body;
    if (body !== undefined) {
      nextBody = body;
    } else if (appendBody !== undefined) {
      nextBody = existing.body ? `${existing.body}\n${appendBody}` : appendBody;
    }

    const nextTitle = title !== undefined ? title : existing.meta.title;
    // linkファイルの # Link を書き換えたら、リンク先の控え（linkTarget）も合わせる（重複判定が古い控えを見ないように）
    let metadata;
    if (shared.normalizeCategory(String(existing.meta.category || '')) === 'links') {
      const linkTarget = shared.linkTargetOfLinkContent(`${nextTitle}\n${nextBody}`);
      // リンク先を AI が変えた linkファイルは、Web のページを読む道具で読ませない（概要の書き足しだけなら読める）
      if (linkTarget !== shared.linkTargetOfLinkContent(`${existing.meta.title}\n${existing.body}`)) markAiTouchedLink(thinkid);
      const support = existing.support && typeof existing.support === 'object' ? existing.support : {};
      if (linkTarget && support.linkTarget !== linkTarget) metadata = { ...support, linkTarget };
    }

    // AI による書き換えの前の版を残す（D16）。.md が正本のローカル運用モードはここで取る。
    // Firestore が正本のときは、画面が Firestore へ反映する直前に取る（onRecordMutated の snapshotBefore）
    if (this.vaultEngine.isLocalMode?.()) snapshotBeforeAiWrite(this.vaultEngine, existing);

    const savedMeta = this.vaultEngine.saveRecord({
      thinkid,
      expectedVersion,
      title: nextTitle,
      body: nextBody,
      category: existing.meta.category,
      keywords: keywords !== undefined ? keywords : existing.meta.keywords,
      relatedIds: relatedIds !== undefined ? relatedIds : existing.meta.relatedIds,
      ...(metadata ? { metadata } : {}),
    });

    if (this.onRecordMutated) {
      await this.onRecordMutated({ action: 'update', thinkid, snapshotBefore: true });
    }
    return savedMeta;
  }

  async addPromotionCandidate(params) {
    const {
      projectId,
      type,
      title,
      summary,
      rationale,
      impactScope,
      proposedOwner,
      dueDate,
      citations,
    } = params;

    const existing = this.vaultEngine.getRecord(projectId);
    if (!existing) {
      throw createCodedError('NOT_FOUND', `昇格候補の登録先 Project が見つかりません: ${projectId}`);
    }

    const profile = this.vaultEngine.getActiveDomainProfile();
    const opsState = shared.extractOperationsState(existing.support, profile);
    const candidateId = `cand_mcp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const nextOps = shared.addPromotionCandidate(
      opsState,
      {
        id: candidateId,
        bundleId: projectId,
        type,
        title,
        summary,
        rationale,
        impactScope,
        proposedOwner,
        dueDate,
        citations: citations || [],
        createdBy: 'ai',
      },
      'ai',
    );

    const saved = this.vaultEngine.saveSupportMetadata(
      projectId,
      { operations: nextOps },
      existing.updatedAt,
    );

    if (this.onRecordMutated) {
      await this.onRecordMutated({
        action: 'promotion_candidate',
        thinkid: projectId,
        projectId,
        candidateId,
      });
    }

    return {
      projectId,
      candidateId,
      updatedAt: saved.updatedAt,
      totalPendingCandidates: nextOps.promotionCandidates.filter(
        (c) => c.status === 'pending_review',
      ).length,
    };
  }

  async getDomainProfile(profileId) {
    return profileId
      ? this.vaultEngine.getDomainProfileById(profileId)
      : this.vaultEngine.getActiveDomainProfile();
  }

  async readWebPage(params) {
    return readWebPage({
      vaultEngine: this.vaultEngine,
      isThinkDirty: this.isThinkDirty,
      onRecordMutated: this.onRecordMutated,
      generateId: (existingIds) => generateUniqueThinkId(existingIds),
      fetchImpl: this.webFetch || undefined,
    }, params);
  }

  async callNotebook(kind, params = {}) {
    return callNotebookTool({
      runNlm: this.runNlm,
      getRecord: async (thinkid) => this.getRecord({ thinkid, includeSupport: false }),
      createThink: (p) => this.createThink(p),
    }, kind, params);
  }

  async callGoogleWorkspace(kind, params = {}) {
    const cfg = this.vaultEngine.config || {};
    return callGoogleWorkspaceGas({
      url: cfg.workspaceGasUrl || '',
      token: cfg.workspaceGasToken || '',
      kind,
      params,
    });
  }
}

/**
 * 1回の依頼の間に起きた書き込み・競合・参照を記録する MCP ホスト。
 * 依頼の結果（作成/更新したThink、登録した候補、競合、使った材料）を AI の自己申告ではなく
 * 実際のツール呼び出しから組み立てるために使う。依頼ごとに新しく作り、他の依頼とは共有しない。
 */
class RecordingMcpHost extends ThinktankMcpHost {
  /**
   * @param {ThinktankMcpHost} base
   * @param {{ writableIds?: string[], allowCreate?: boolean }} [options]
   *   writableIds を渡すと、既存 Think の更新はその ID だけに限る（AIハーネスで記録を書く AIWork）。
   *   規約上の約束ではなく仕組みで守るため、AI がほかの Think を書き換えようとしても拒否する。
   *   allowCreate: false で新規作成も拒否する（project を作る前の相談は、読むだけにするため）。
   */
  constructor(base, options = {}) {
    super({
      vaultEngine: base.vaultEngine,
      isThinkDirty: base.isThinkDirty,
      onRecordMutated: base.onRecordMutated,
      webFetch: base.webFetch,
      runNlm: base.runNlm,
    });
    this.writableIds = Array.isArray(options.writableIds) ? new Set(options.writableIds.map(String)) : null;
    this.allowCreate = options.allowCreate !== false;
    this.recorded = {
      createdThinkIds: [],
      updatedThinkIds: [],
      candidateIds: [],
      usedSourceIds: [],
      conflicts: [],
      deniedThinkIds: [],
      webPageCopyIds: [],
    };
  }

  _pushUnique(list, id) {
    if (id && !list.includes(id)) list.push(id);
  }

  _recordConflict(err, thinkid) {
    const code = shared.classifyMcpError(err);
    if (code === 'VERSION_CONFLICT' || code === 'EDITING_IN_PROGRESS') {
      this.recorded.conflicts.push({
        thinkid,
        code,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  async getRecord(params) {
    const rec = await super.getRecord(params);
    if (rec) this._pushUnique(this.recorded.usedSourceIds, params.thinkid);
    return rec;
  }

  async createThink(params) {
    if (!this.allowCreate) {
      throw createCodedError('PERMISSION_DENIED', 'この依頼では Think を作れません（読むだけの依頼です）。');
    }
    const meta = await super.createThink(params);
    // 同じリンク先の既存 linkファイルを使ったときは、作ったのではなく使った材料として記録する
    this._pushUnique(meta.reused ? this.recorded.usedSourceIds : this.recorded.createdThinkIds, meta.thinkid);
    return meta;
  }

  async updateThink(params) {
    if (this.writableIds && !this.writableIds.has(String(params.thinkid))) {
      this._pushUnique(this.recorded.deniedThinkIds, params.thinkid);
      throw createCodedError(
        'PERMISSION_DENIED',
        `Think "${params.thinkid}" はこの依頼で書き換えを許されていません。書き換えてよいのは ${[...this.writableIds].join(', ')} だけです。`,
      );
    }
    try {
      const meta = await super.updateThink(params);
      this._pushUnique(this.recorded.updatedThinkIds, params.thinkid);
      return meta;
    } catch (err) {
      this._recordConflict(err, params.thinkid);
      throw err;
    }
  }

  async addPromotionCandidate(params) {
    try {
      const res = await super.addPromotionCandidate(params);
      this._pushUnique(this.recorded.candidateIds, res.candidateId);
      return res;
    } catch (err) {
      this._recordConflict(err, params.projectId);
      throw err;
    }
  }

  async readWebPage(params) {
    const res = await super.readWebPage(params);
    this._pushUnique(this.recorded.usedSourceIds, res.linkId);
    // ページの写しはアプリが保存するもので、AI が作った成果物ではない（project の # 対象 には加えない）
    if (res.saved) this._pushUnique(this.recorded.webPageCopyIds, res.pageCopyId);
    return res;
  }

  async callNotebook(kind, params = {}) {
    // Notebook の作成・ソースの追加・生成は、新しいものを足すだけで Vault の Think は書き換えない。
    // そのため新規作成を許す依頼（定刻の実行も）では使え、読むだけの依頼（allowCreate: false）では使えない
    if (NOTEBOOK_WRITE_KINDS.has(kind) && !this.allowCreate) {
      throw createCodedError('PERMISSION_DENIED', 'この依頼では Notebook の作成・ソースの追加・生成はできません（読むだけの依頼です）。');
    }
    return super.callNotebook(kind, params);
  }

  async callGoogleWorkspace(kind, params = {}) {
    // 書き込み不可のチーム担当ワーカー（writableIds: []）には Google ドライブへの書き込みも許可しない
    if (kind === 'drive_write' && this.writableIds && this.writableIds.size === 0) {
      throw createCodedError(
        'PERMISSION_DENIED',
        'この担当 AI は読み取り専用のため、Google ドライブへの書き込み（thinktank_google_drive_write）は許可されていません。',
      );
    }
    return super.callGoogleWorkspace(kind, params);
  }
}

/**
 * プロセス間通信用の Named Pipe (Windows) / Unix Domain Socket (POSIX) パスを生成する。
 */
function createUniquePipePath() {
  const token = `${process.pid}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  if (process.platform === 'win32') {
    return `\\\\.\\pipe\\thinktank-mcp-${token}`;
  }
  return path.join(os.tmpdir(), `tt-mcp-${token}.sock`);
}

/**
 * 親プロセス（Electron main / aiCliRunner）内で MCP JSON-RPC ブリッジサーバーを起動する。
 * AI CLI が起動した `electron/mcpServer.cjs` サブプロセスからの JSON-RPC 要求を受け取り、
 * 親プロセスの `ThinktankMcpHost` で処理して応答を返す。
 */
async function startMcpBridgeServer(mcpHost, timing) {
  const pipePath = createUniquePipePath();
  const sockets = new Set();
  const pendingTools = new Set();

  // 中断時にはCLIの終了時刻で打ち切る。自由入力の引数や未知のツール名は計測に残さない。
  function beginTool(req) {
    if (!timing || req.method !== 'tools/call') return null;
    const name = shared.THINKTANK_MCP_TOOLS.find(tool => tool.name === req.params?.name)?.name ?? 'unknown';
    const stat = timing.tools[name] ??= { count: 0, errors: 0, ms: 0, maxMs: 0 };
    const start = performance.now();
    const end = failed => {
      if (!pendingTools.delete(end)) return;
      const ms = Math.round(performance.now() - start);
      stat.count++;
      if (failed) stat.errors++;
      stat.ms += ms;
      stat.maxMs = Math.max(stat.maxMs, ms);
    };
    pendingTools.add(end);
    return end;
  }

  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => {
      // クライアント側が先に切断した場合の EPIPE / ECONNRESET を無視する
    });
    socket.on('close', () => sockets.delete(socket));

    let buffer = '';
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      let nlIdx;
      while ((nlIdx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nlIdx).trim();
        buffer = buffer.slice(nlIdx + 1);
        if (!line) continue;
        void (async () => {
          let req;
          try {
            req = JSON.parse(line);
          } catch {
            const errRes = {
              jsonrpc: '2.0',
              id: null,
              error: { code: -32700, message: 'Parse error' },
            };
            if (!socket.destroyed) socket.write(JSON.stringify(errRes) + '\n');
            return;
          }
          const endTool = beginTool(req ?? {});
          let res;
          try {
            res = await shared.handleMcpJsonRpcMessage(req, mcpHost);
          } finally {
            endTool?.(!res || Boolean(res.error || res.result?.isError));
          }
          if (res && !socket.destroyed) {
            socket.write(JSON.stringify(res) + '\n');
          }
        })();
      }
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(pipePath, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  return {
    pipePath,
    close: async () => {
      for (const endTool of pendingTools) endTool(true);
      for (const s of sockets) {
        try {
          s.destroy();
        } catch {
          // ignore
        }
      }
      await new Promise((resolve) => {
        server.close(() => resolve());
      });
      if (process.platform !== 'win32' && fs.existsSync(pipePath)) {
        try {
          fs.unlinkSync(pipePath);
        } catch {
          // ignore
        }
      }
    },
  };
}

/**
 * Named Pipe 経由で親プロセスの MCP ブリッジサーバーへ JSON-RPC リクエストを転送するクライアント。
 */
function forwardJsonRpcOverPipe(pipePath, request, timeoutMs = 30_000) {
  if (request.id === undefined || String(request.method || '').startsWith('notifications/')) {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const client = net.createConnection(pipePath);
    let buffer = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      client.destroy();
      reject(new Error('MCP Bridge pipe request timed out'));
    }, timeoutMs);

    client.on('connect', () => {
      client.write(JSON.stringify(request) + '\n', 'utf8');
    });

    client.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const nlIdx = buffer.indexOf('\n');
      if (nlIdx !== -1 && !settled) {
        settled = true;
        clearTimeout(timer);
        const line = buffer.slice(0, nlIdx).trim();
        client.end();
        try {
          resolve(JSON.parse(line));
        } catch (err) {
          reject(err);
        }
      }
    });

    client.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
  });
}

module.exports = {
  ThinktankMcpHost,
  RecordingMcpHost,
  createCodedError,
  extractLinkedIdsFromProjectBody,
  appendThinkToProjectBody,
  generateUniqueThinkId,
  startMcpBridgeServer,
  forwardJsonRpcOverPipe,
};
