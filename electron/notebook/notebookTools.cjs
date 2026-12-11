'use strict';

/**
 * electron/notebook/notebookTools.cjs
 * MCP の Notebook の道具（thinktank_notebook_*）の本体。nlm を通して Gemini Notebook（NotebookLM）を操作する。
 *
 * ソースの追加の決まり（docs/261207/NoHarness開発方針.md D25）:
 * - 本文（text・thinkid）と Google ドライブの文書は制限しない。送り先は利用者自身の Notebook なので。
 * - Web の URL は、人が作った linkファイルの ID でだけ受け付ける。NotebookLM のサーバーがその URL を取りに行くので、
 *   AI が URL を選べると Vault の内容を URL に載せて第三者へ送れてしまう（thinktank_web_read_page と同じ理由）。
 * - YouTube の URL は送り先が YouTube に限られるので、そのまま受け付ける。
 * - PC のファイル（--file）は AI に選ばせない。長い本文をアプリが一時ファイルにして送るときだけ使う。
 * 削除・名前の変更・共有の道具は置かない。
 */

const shared = require('../shared-dist/index.js');
const { parseHttpUrl } = require('../webPage/pageFetch.cjs');
const { isAiTouchedLink } = require('../webPage/readWebPage.cjs');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DRIVE_ID_RE = /^[A-Za-z0-9_-]{10,200}$/;
const LANGUAGE_RE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be']);
const DRIVE_TYPES = new Set(['doc', 'slides', 'sheets', 'pdf']);

/** これより長い本文は、コマンドの引数の長さの上限（Windows は約3万2千字）を避けて一時ファイルで送る */
const TEXT_ARG_MAX_CHARS = 8_000;
const TEXT_MAX_CHARS = 200_000;
const LIST_MAX = 100;

const NOTEBOOK_WRITE_KINDS = new Set(['create', 'add_source', 'generate']);

/**
 * 生成の種類ごとの nlm のコマンド。instructions の渡し先と、format に使える値。
 * instructions: 'focus'（--focus）・'prompt'（report の Create Your Own）・'description'（data-table の必須の説明）・null（使わない）
 */
const GENERATE_KINDS = {
  report: { command: 'report', instructions: 'prompt', formats: ['Briefing Doc', 'Study Guide', 'Blog Post'] },
  mindmap: { command: 'mindmap', instructions: null, formats: [] },
  data_table: { command: 'data-table', instructions: 'description', formats: [] },
  slides: { command: 'slides', instructions: 'focus', formats: ['detailed_deck', 'presenter_slides'] },
  audio: { command: 'audio', instructions: 'focus', formats: ['deep_dive', 'brief', 'critique', 'debate'] },
  infographic: { command: 'infographic', instructions: 'focus', formats: [] },
  video: { command: 'video', instructions: 'focus', formats: ['explainer', 'brief', 'cinematic', 'short'] },
  quiz: { command: 'quiz', instructions: null, formats: [] },
  flashcards: { command: 'flashcards', instructions: null, formats: [] },
};

function codedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function notebookUrl(notebookId) {
  return `https://notebook.google.com/notebook/${notebookId}`;
}

function requireNotebookId(params) {
  const id = str(params.notebookId);
  if (!UUID_RE.test(id)) {
    throw codedError('INVALID_ARGUMENT', `notebookId は Notebook の ID（UUID の形）で指定してください: ${id || '（空）'}`);
  }
  return id;
}

/** 更新の通知などが混ざっても、最後の JSON（配列またはオブジェクト）を読む */
function parseJsonLoose(stdout) {
  const raw = String(stdout || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    for (const [open, close] of [['{', '}'], ['[', ']']]) {
      const start = raw.indexOf(open);
      const end = raw.lastIndexOf(close);
      if (start >= 0 && end > start) {
        try {
          return JSON.parse(raw.slice(start, end + 1));
        } catch {
          // 次の形を試す
        }
      }
    }
    return null;
  }
}

function describeFailure(label, res) {
  if (res.notFound) {
    return codedError('INTERNAL_ERROR', 'GeminiNotebook CLI（nlm）がこの PC に見つかりません。nlm をインストールしてログインしてください。');
  }
  if (res.timedOut) {
    return codedError(
      'INTERNAL_ERROR',
      `${label}が時間内に終わりませんでした。NotebookLM 側では済んでいる可能性があるので、thinktank_notebook_get や thinktank_notebook_list で確かめてから、やり直すかを決めてください。`,
    );
  }
  const detail = String(res.stderr || res.stdout || '').trim().slice(0, 400);
  const authHint = /expired|authenticat|login|cookie/i.test(detail)
    ? '（nlm のログインが切れている可能性があります。利用者に `nlm login` を頼んでください）'
    : '';
  return codedError('INTERNAL_ERROR', `${label}に失敗しました${authHint}: ${detail || `終了コード ${res.exitCode}`}`);
}

async function runJson(runNlm, label, args, opts) {
  const res = await runNlm(args, opts);
  if (res.notFound || res.timedOut || res.exitCode !== 0) throw describeFailure(label, res);
  const value = parseJsonLoose(res.stdout);
  if (value && typeof value === 'object' && !Array.isArray(value) && value.error) {
    throw codedError('INTERNAL_ERROR', `${label}に失敗しました: ${String(value.error).slice(0, 400)}`);
  }
  return { value, stdout: res.stdout };
}

function pickId(value, keys) {
  if (!value || typeof value !== 'object') return '';
  for (const key of keys) {
    const v = value[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  for (const nested of ['notebook', 'source', 'artifact', 'result', 'data']) {
    const inner = value[nested];
    if (inner && typeof inner === 'object') {
      const found = pickId(inner, keys);
      if (found) return found;
    }
  }
  return '';
}

function linkFileBody(title, url) {
  return [
    '='.repeat(30),
    '# Caption',
    title,
    '# Link',
    url,
    '# Affiliation',
    new URL(url).host,
    '# Abstract',
    'Gemini Notebook（Thinktank の AI が作成）',
  ].join('\n');
}

function safeFileName(title) {
  const base = String(title || 'source').replace(/[\\/:*?"<>|\r\n\t]+/g, ' ').trim().slice(0, 80);
  return `${base || 'source'}.md`;
}

async function listNotebooks({ runNlm }) {
  const { value } = await runJson(runNlm, 'Notebook の一覧の取得', ['notebook', 'list', '--json']);
  const items = Array.isArray(value) ? value : (value && Array.isArray(value.notebooks) ? value.notebooks : []);
  const notebooks = items.slice(0, LIST_MAX).map((n) => ({
    notebookId: n.id || n.notebook_id,
    title: n.title,
    sourceCount: n.source_count,
    updatedAt: n.updated_at,
  }));
  return { ok: true, count: notebooks.length, truncated: items.length > LIST_MAX, notebooks };
}

async function getNotebook({ runNlm }, params) {
  const notebookId = requireNotebookId(params);
  const [info, sources, artifacts] = await Promise.all([
    runJson(runNlm, 'Notebook の取得', ['notebook', 'get', '--json', '--', notebookId]),
    runJson(runNlm, 'ソースの一覧の取得', ['source', 'list', '--json', '--', notebookId]),
    runJson(runNlm, '生成物の一覧の取得', ['studio', 'status', '--json', '--', notebookId]),
  ]);
  const sourceItems = Array.isArray(sources.value) ? sources.value : [];
  const artifactItems = Array.isArray(artifacts.value) ? artifacts.value : [];
  return {
    ok: true,
    notebookId,
    title: info.value && typeof info.value === 'object' ? info.value.title : undefined,
    url: (info.value && info.value.url) || notebookUrl(notebookId),
    sources: sourceItems.map((s) => ({ sourceId: s.id, title: s.title, type: s.type, url: s.url ?? undefined, status: s.status })),
    artifacts: artifactItems.map((a) => ({
      artifactId: a.artifact_id || a.id,
      type: a.type,
      status: a.status,
      ...(a.title ? { title: a.title } : {}),
    })),
  };
}

async function createNotebook({ runNlm, createThink }, params) {
  const title = str(params.title).replace(/[\r\n]+/g, ' ');
  if (!title) throw codedError('INVALID_ARGUMENT', 'Notebook の作成には title が必須です。');
  const { value, stdout } = await runJson(runNlm, 'Notebook の作成', ['notebook', 'create', '--json', '--', title]);
  const notebookId = pickId(value, ['id', 'notebook_id', 'notebookId']);
  if (!UUID_RE.test(notebookId)) {
    throw codedError(
      'INTERNAL_ERROR',
      `Notebook は作られた可能性がありますが、ID を読み取れませんでした。thinktank_notebook_list で確かめてください: ${String(stdout).trim().slice(0, 300)}`,
    );
  }
  const url = (value && typeof value.url === 'string' && value.url) || notebookUrl(notebookId);
  // project から Notebook をたどれるよう、Notebook の linkファイル（[gnb:ID]）を作る。作った Think は project の # 対象 に加わる（D15）
  const projectId = str(params.projectId);
  const link = await createThink({
    title,
    body: linkFileBody(title, url),
    category: 'links',
    ...(projectId ? { projectId } : {}),
  });
  return { ok: true, notebookId, title, url, linkThinkId: link.thinkid };
}

/** 渡されたソースの指定を、nlm source add の引数にする。指定はちょうど1つ */
async function buildSourceArgs({ getRecord }, params) {
  const given = ['text', 'thinkid', 'linkId', 'youtubeUrl', 'driveId'].filter((key) => str(params[key]));
  if (given.length !== 1) {
    throw codedError('INVALID_ARGUMENT', 'ソースは text・thinkid・linkId・youtubeUrl・driveId のうち、ちょうど1つを指定してください。');
  }
  const kind = given[0];

  if (kind === 'text' || kind === 'thinkid') {
    let text;
    let title;
    let thinkid;
    if (kind === 'text') {
      text = String(params.text);
      title = str(params.title).replace(/[\r\n]+/g, ' ') || 'Thinktank からのメモ';
    } else {
      thinkid = str(params.thinkid);
      if (!shared.isSafeThinkId(thinkid)) throw codedError('INVALID_ID', `不正な thinkid です: ${thinkid}`);
      const rec = await getRecord(thinkid);
      if (!rec || rec.meta.isDeleted) throw codedError('NOT_FOUND', `Think が見つかりません: ${thinkid}`);
      text = rec.body;
      title = str(params.title).replace(/[\r\n]+/g, ' ') || String(rec.meta.title || thinkid);
    }
    if (!text.trim()) throw codedError('INVALID_ARGUMENT', '送る本文が空です。');
    if (text.length > TEXT_MAX_CHARS) {
      throw codedError('INVALID_ARGUMENT', `本文が長すぎます（${text.length}字。${TEXT_MAX_CHARS}字まで）。`);
    }
    if (text.length > TEXT_ARG_MAX_CHARS) {
      return { kind, thinkid, title, args: [`--title=${title}`], tempFile: { name: safeFileName(title), content: text } };
    }
    return { kind, thinkid, title, args: [`--text=${text}`, `--title=${title}`] };
  }

  if (kind === 'linkId') {
    const linkId = str(params.linkId);
    if (!shared.isSafeThinkId(linkId)) throw codedError('INVALID_ID', `不正な linkId です: ${linkId}`);
    const link = await getRecord(linkId);
    if (!link || link.meta.isDeleted) throw codedError('NOT_FOUND', `linkファイルが見つかりません: ${linkId}`);
    if (shared.normalizeCategory(String(link.meta.category || '')) !== 'links') {
      throw codedError('INVALID_ARGUMENT', `${linkId} は linkファイルではありません（種別: ${link.meta.category}）。`);
    }
    if (isAiTouchedLink(linkId)) {
      throw codedError('PERMISSION_DENIED', `linkファイル ${linkId} は AI が作った・リンク先を変えたものなので、Notebook のソースにできません。使えるのは人が作った linkファイルだけです。`);
    }
    const target = shared.linkTargetOfLinkContent(`${link.meta.title}\n${link.body}`);
    if (!parseHttpUrl(target)) {
      throw codedError('INVALID_ARGUMENT', `linkファイル ${linkId} のリンク先が http(s) の URL ではありません: ${target || '（空）'}`);
    }
    return { kind, linkId, title: link.meta.title, args: [`--url=${target}`] };
  }

  if (kind === 'youtubeUrl') {
    const url = parseHttpUrl(params.youtubeUrl);
    if (!url || url.protocol !== 'https:' || !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) {
      throw codedError('INVALID_ARGUMENT', 'youtubeUrl には YouTube の https の URL を指定してください（ほかのサイトの URL は linkファイルの ID で linkId に）。');
    }
    return { kind, args: [`--youtube=${url.href}`] };
  }

  const driveId = str(params.driveId);
  if (!DRIVE_ID_RE.test(driveId)) throw codedError('INVALID_ARGUMENT', `不正な driveId です: ${driveId}`);
  const driveType = str(params.driveType);
  if (driveType && !DRIVE_TYPES.has(driveType)) {
    throw codedError('INVALID_ARGUMENT', `driveType は ${[...DRIVE_TYPES].join('・')} のどれかです: ${driveType}`);
  }
  return { kind, args: [`--drive=${driveId}`, ...(driveType ? [`--type=${driveType}`] : [])] };
}

async function addSource(deps, params) {
  const notebookId = requireNotebookId(params);
  const source = await buildSourceArgs(deps, params);
  const { value } = await runJson(
    deps.runNlm,
    'ソースの追加',
    ['source', 'add', ...source.args, '--json', '--', notebookId],
    source.tempFile ? { tempFile: source.tempFile } : undefined,
  );
  return {
    ok: true,
    notebookId,
    sourceKind: source.kind,
    sourceId: pickId(value, ['source_id', 'sourceId', 'id']) || undefined,
    ...(source.title ? { title: source.title } : {}),
    ...(source.thinkid ? { thinkid: source.thinkid } : {}),
    ...(source.linkId ? { linkId: source.linkId } : {}),
    note: '取り込みは NotebookLM で続きます。生成に使う前に thinktank_notebook_get でソースの status を確かめてください。',
  };
}

async function generate({ runNlm }, params) {
  const notebookId = requireNotebookId(params);
  const kindName = str(params.kind);
  const spec = Object.prototype.hasOwnProperty.call(GENERATE_KINDS, kindName) ? GENERATE_KINDS[kindName] : null;
  if (!spec) throw codedError('INVALID_ARGUMENT', `kind は ${Object.keys(GENERATE_KINDS).join('・')} のどれかです: ${kindName || '（空）'}`);

  const instructions = str(params.instructions);
  const format = str(params.format);
  const language = str(params.language);
  const options = ['--confirm', '--json'];
  const positional = [notebookId];

  if (format) {
    if (!spec.formats.includes(format)) {
      throw codedError('INVALID_ARGUMENT', spec.formats.length
        ? `${kindName} の format は ${spec.formats.join('・')} のどれかです: ${format}`
        : `${kindName} には format を指定できません。`);
    }
    if (!(spec.instructions === 'prompt' && instructions)) options.push(`--format=${format}`);
  }
  if (spec.instructions === 'description') {
    if (!instructions) throw codedError('INVALID_ARGUMENT', 'data_table には instructions（どんな表を作るかの説明）が必須です。');
    positional.push(instructions);
  } else if (spec.instructions === 'prompt' && instructions) {
    options.push('--format=Create Your Own', `--prompt=${instructions}`);
  } else if (spec.instructions === 'focus' && instructions) {
    options.push(`--focus=${instructions}`);
  }
  if (language) {
    if (!LANGUAGE_RE.test(language)) throw codedError('INVALID_ARGUMENT', `language は ja・en-US のような言語コードです: ${language}`);
    options.push(`--language=${language}`);
  }
  if (params.sourceIds !== undefined) {
    const ids = Array.isArray(params.sourceIds) ? params.sourceIds.map(str).filter(Boolean) : [];
    if (ids.length === 0 || ids.some((id) => !UUID_RE.test(id))) {
      throw codedError('INVALID_ARGUMENT', 'sourceIds はソースの ID（UUID の形）の配列で指定してください。');
    }
    options.push(`--source-ids=${ids.join(',')}`);
  }

  const { value } = await runJson(runNlm, '生成の依頼', [spec.command, 'create', ...options, '--', ...positional]);
  return {
    ok: true,
    notebookId,
    kind: kindName,
    artifactId: pickId(value, ['artifact_id', 'artifactId', 'id']) || undefined,
    ...(spec.instructions === null && instructions ? { ignoredInstructions: true } : {}),
    note: '生成は NotebookLM で続き、数分かかることがあります。できたかは thinktank_notebook_get の artifacts の status で確かめてください。生成物は NotebookLM の中にでき、Thinktank には保存されません。',
  };
}

/**
 * @param {{
 *   runNlm: ReturnType<import('./nlmRunner.cjs').createNlmRunner> | null,
 *   getRecord: (thinkid: string) => Promise<{ meta: object, body: string } | null>,
 *   createThink: (params: object) => Promise<{ thinkid: string }>,
 * }} deps
 * @param {'list' | 'get' | 'create' | 'add_source' | 'generate'} kind
 * @param {Record<string, unknown>} params
 */
async function callNotebookTool(deps, kind, params = {}) {
  if (!deps.runNlm) {
    throw codedError('INTERNAL_ERROR', 'この実行環境では Gemini Notebook を操作できません（Thinktank の PC版が開いているときだけ使えます）。');
  }
  switch (kind) {
    case 'list': return listNotebooks(deps);
    case 'get': return getNotebook(deps, params);
    case 'create': return createNotebook(deps, params);
    case 'add_source': return addSource(deps, params);
    case 'generate': return generate(deps, params);
    default: throw codedError('INVALID_ARGUMENT', `未知の Notebook の操作です: ${kind}`);
  }
}

module.exports = {
  callNotebookTool,
  parseJsonLoose,
  NOTEBOOK_WRITE_KINDS,
  GENERATE_KINDS,
  TEXT_ARG_MAX_CHARS,
  TEXT_MAX_CHARS,
};
