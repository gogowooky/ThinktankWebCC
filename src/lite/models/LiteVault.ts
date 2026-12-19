/**
 * LiteVault.ts
 * 簡易版の Think の一覧・読み込み・保存・削除。書式と版の扱いは本体と同じ部品（shared/）を使い、
 * 本体の electron/vault/records.cjs（ローカル運用）と同じ .md を書く。
 *
 * - 保存の直前にファイルを読み直し、読み込んだときの版（updated_at）と違えば保存せず知らせる
 * - 折り畳み状態は本体と同じく .support.json の metadata.editor に置く（どちらで畳んでも共有される）
 * - 保存した Think は簡易版の索引シャード（system/index/shard-<端末>.json）にも載せ、
 *   本体が「別の端末での更新」として一覧に取り込めるようにする
 */
import { nextVersionTimestamp, verifyNoConflict } from '../../../shared/conflict';
import { createIndexShard, type IndexShardV1 } from '../../../shared/searchIndex';
import {
  inferCreatedAtFromThinkId, parseMdRecord, parseSupportFile, serializeMdRecord, serializeSupportFile, toVaultThinkMeta,
  type ParsedMdRecord, type SupportFileV1, type VaultThinkMeta,
} from '../../../shared/vaultFormat';
import type { LiteHost, ThinkFileHead, VaultInfo } from '../host/hostTypes';

export interface LiteThinkMeta {
  id: string;
  title: string;
  category: string;
  /** frontmatter の keywords（全文検索の tag: と、語がタグにあるかの照合に使う） */
  keywords: string;
  createdAt: string;
  updatedAt: string;
  sizeBytes: number;
}

/** 本体の think.Metadata.editor と同じ形（closedHeadings はエディタの行番号をカンマでつないだもの） */
export interface LiteEditorState {
  caret?: { lineNumber: number; column: number };
  closedHeadings?: string;
}

export interface LiteThinkDoc {
  id: string;
  category: string;
  /** エディタに出す値（1行目がタイトル） */
  content: string;
  updatedAt: string;
  mtimeMs: number;
  record: ParsedMdRecord;
  support: SupportFileV1 | null;
  /** .support.json が読めない（壊れている・rawMetadata 付き）ときは上書きしない */
  supportLocked: boolean;
  editorState: LiteEditorState;
}

export type SaveOutcome =
  | { kind: 'saved'; doc: LiteThinkDoc }
  | { kind: 'unchanged' }
  | { kind: 'conflict'; reason: string };

/** 本体の TTVaultStore.generateId と同じ yyyy-MM-dd-HHmmss（ローカル時刻） */
export function generateThinkId(existing: ReadonlySet<string>, date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const idOf = (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  let current = new Date(date);
  for (let i = 0; i < 60; i++) {
    const id = idOf(current);
    if (!existing.has(id)) return id;
    current = new Date(current.getTime() - 1000);
  }
  return `${idOf(date)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** 本体の toVaultThinkMeta と同じく、本文が空ならタイトルだけ、あれば「タイトル\n本文」 */
export function editorValueOf(record: ParsedMdRecord): string {
  return record.body ? `${record.title}\n${record.body}` : record.title;
}

function splitTitle(content: string): { title: string; body: string } {
  const nl = content.indexOf('\n');
  if (nl < 0) return { title: content.replace(/\r$/, ''), body: '' };
  return { title: content.slice(0, nl).replace(/\r$/, ''), body: content.slice(nl + 1) };
}

/** 一覧の見出し。frontmatter の無い .md は title が空なので、本文の1行目を出す */
export function displayTitle(meta: Pick<LiteThinkMeta, 'title'>, fallbackLine = ''): string {
  return meta.title || fallbackLine || '（無題）';
}

export function parseHeads(heads: readonly ThinkFileHead[]): LiteThinkMeta[] {
  const metas: LiteThinkMeta[] = [];
  for (const h of heads) {
    const record = parseMdRecord(h.head, h.id);
    if (record.isDeleted) continue;
    const firstBodyLine = record.body.split('\n')[0]?.replace(/\r$/, '') ?? '';
    metas.push({
      id: h.id,
      title: record.title || firstBodyLine,
      category: record.category,
      keywords: record.keywords ?? '',
      createdAt: record.createdAt,
      // 日時の無い .md（手で置いたもの）はファイルの更新時刻で並べる
      updatedAt: record.updatedAt || new Date(h.mtimeMs).toISOString(),
      sizeBytes: h.size,
    });
  }
  metas.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return metas;
}

function readEditorState(support: SupportFileV1 | null, record: ParsedMdRecord): LiteEditorState {
  const raw = support?.metadata?.editor ?? record.legacyEmbeddedMetadata.editor;
  if (typeof raw !== 'object' || raw === null) return {};
  const obj = raw as Record<string, unknown>;
  const state: LiteEditorState = {};
  if (typeof obj.closedHeadings === 'string') state.closedHeadings = obj.closedHeadings;
  const caret = obj.caret as { lineNumber?: unknown; column?: unknown } | undefined;
  if (caret && typeof caret.lineNumber === 'number' && typeof caret.column === 'number') {
    state.caret = { lineNumber: caret.lineNumber, column: caret.column };
  }
  return state;
}

function sameState(a: LiteEditorState, b: LiteEditorState): boolean {
  return (a.closedHeadings ?? '') === (b.closedHeadings ?? '')
    && a.caret?.lineNumber === b.caret?.lineNumber && a.caret?.column === b.caret?.column;
}

export class LiteVault {
  private shard: Map<string, VaultThinkMeta> | null = null;

  constructor(
    private readonly host: LiteHost,
    readonly info: VaultInfo,
    private readonly deviceId: string,
  ) {}

  /** Markdownバックアップは Firestore から上書きされるので、簡易版では閲覧だけにする */
  get readOnly(): boolean {
    return this.info.kind === 'backup';
  }

  async list(rebuild = false): Promise<LiteThinkMeta[]> {
    return parseHeads(await this.host.listThinks(rebuild));
  }

  async load(id: string): Promise<LiteThinkDoc | null> {
    const raw = await this.host.readThink(id);
    if (!raw) return null;
    const record = parseMdRecord(raw.md, id);
    let support: SupportFileV1 | null = null;
    let supportLocked = false;
    if (raw.support !== null) {
      try {
        support = parseSupportFile(raw.support, id);
        supportLocked = support.rawMetadata !== undefined;
      } catch {
        supportLocked = true;
      }
    }
    return {
      id,
      category: record.category,
      content: editorValueOf(record),
      updatedAt: record.updatedAt,
      mtimeMs: raw.mtimeMs,
      record,
      support,
      supportLocked,
      editorState: readEditorState(support, record),
    };
  }

  /**
   * 本文と折り畳み状態を保存する。force のときは他で更新された版を trash/ に残してから上書きする。
   */
  async save(doc: LiteThinkDoc, content: string, editorState: LiteEditorState, force = false): Promise<SaveOutcome> {
    if (this.readOnly) throw new Error('このフォルダは閲覧専用です（Markdownバックアップ）。');
    const contentChanged = content !== doc.content;
    const stateChanged = !doc.supportLocked && !sameState(editorState, doc.editorState);
    if (!contentChanged && !stateChanged) return { kind: 'unchanged' };

    const current = await this.host.readThink(doc.id);
    const currentRecord = current ? parseMdRecord(current.md, doc.id) : null;
    const versionCheck = verifyNoConflict({ exists: Boolean(current), updatedAt: currentRecord?.updatedAt ?? null }, doc.updatedAt);
    // 日時を持たない .md は版で比べられないので、ファイルの更新時刻で比べる
    const mtimeChanged = !doc.updatedAt && current !== null && current.mtimeMs !== doc.mtimeMs;
    if (!force && (!versionCheck.ok || mtimeChanged)) {
      return { kind: 'conflict', reason: versionCheck.reason === 'deleted_externally' ? '他で削除されています' : '他で更新されています' };
    }
    if (force && current) await this.host.stashThink(doc.id, 'overwritten');

    const base = force && currentRecord ? currentRecord : doc.record;
    const updatedAt = contentChanged ? nextVersionTimestamp(currentRecord?.updatedAt ?? base.updatedAt) : base.updatedAt;
    const { title, body } = contentChanged ? splitTitle(content) : { title: base.title, body: base.body };
    const record: ParsedMdRecord = {
      ...base,
      thinkid: doc.id,
      title,
      body,
      updatedAt,
      createdAt: base.createdAt || inferCreatedAtFromThinkId(doc.id, updatedAt),
    };
    const md = serializeMdRecord({ ...record, keywords: record.keywords, relatedIds: record.relatedIds });

    let support = doc.support;
    let supportText: string | null = null;
    if (!doc.supportLocked && (stateChanged || (contentChanged && support))) {
      const prevEditor = support?.metadata?.editor;
      const metadata = {
        ...(support?.metadata ?? {}),
        editor: { ...(typeof prevEditor === 'object' && prevEditor !== null ? prevEditor : {}), ...editorState },
      };
      support = { schemaVersion: 1, thinkid: doc.id, updatedAt, metadata };
      supportText = serializeSupportFile({ thinkid: doc.id, updatedAt, metadata });
    }

    const written = await this.host.writeThink(doc.id, contentChanged || force ? md : null, supportText);
    const saved: LiteThinkDoc = {
      ...doc,
      content: editorValueOf(record),
      updatedAt,
      mtimeMs: written.mtimeMs,
      record,
      support,
      editorState: { ...editorState },
    };
    if (contentChanged) await this.recordShard(toVaultThinkMeta(record, support));
    return { kind: 'saved', doc: saved };
  }

  /**
   * 新しい Think を作る。body は本文（タイトル行を除く）、metadata は .support.json の metadata
   * （本体の linkファイルは、一覧だけで重複を判定できるよう metadata.linkTarget にリンク先を控える）。
   */
  async create(existingIds: ReadonlySet<string>, title: string, category = 'memo',
    options: { body?: string; metadata?: Record<string, unknown> } = {}): Promise<string> {
    if (this.readOnly) throw new Error('このフォルダは閲覧専用です（Markdownバックアップ）。');
    const id = generateThinkId(existingIds);
    const now = new Date().toISOString();
    const md = serializeMdRecord({ thinkid: id, category, title, createdAt: now, updatedAt: now, body: options.body ?? '' });
    const support = options.metadata ? serializeSupportFile({ thinkid: id, updatedAt: now, metadata: options.metadata }) : null;
    await this.host.writeThink(id, md, support);
    await this.recordShard(toVaultThinkMeta(parseMdRecord(md, id), support ? parseSupportFile(support, id) : null));
    return id;
  }

  async trash(id: string): Promise<void> {
    if (this.readOnly) throw new Error('このフォルダは閲覧専用です（Markdownバックアップ）。');
    await this.host.trashThink(id);
    const shard = await this.loadShard();
    if (shard.delete(id)) await this.writeShard(shard);
  }

  private async loadShard(): Promise<Map<string, VaultThinkMeta>> {
    if (this.shard) return this.shard;
    const map = new Map<string, VaultThinkMeta>();
    const text = this.info.hasIndex ? await this.host.readIndexShard(this.deviceId).catch(() => null) : null;
    if (text) {
      try {
        const parsed = JSON.parse(text) as IndexShardV1;
        for (const entry of Object.values(parsed.entries ?? {})) {
          map.set(entry.thinkid, { ...entry, isDeleted: false });
        }
      } catch {
        // 壊れた索引は作り直す（本体も索引は読み捨て可能な控えとして扱う）
      }
    }
    this.shard = map;
    return map;
  }

  private async recordShard(meta: VaultThinkMeta): Promise<void> {
    if (!this.info.hasIndex || this.info.kind !== 'local') return;
    const shard = await this.loadShard();
    shard.set(meta.thinkid, meta);
    await this.writeShard(shard);
  }

  private async writeShard(shard: Map<string, VaultThinkMeta>): Promise<void> {
    if (!this.info.hasIndex || this.info.kind !== 'local') return;
    const text = JSON.stringify(createIndexShard(this.deviceId, [...shard.values()]), null, 2) + '\n';
    // 索引は本体の一覧を早めるための控えなので、書けなくても保存そのものは成功とする
    await this.host.writeIndexShard(this.deviceId, text).catch(() => {});
  }
}

/** 保存し直した Think の一覧の行（一覧を読み直さずに差し替える） */
export function metaOfDoc(doc: LiteThinkDoc): LiteThinkMeta {
  const firstBodyLine = doc.record.body.split('\n')[0]?.replace(/\r$/, '') ?? '';
  return {
    id: doc.id,
    title: doc.record.title || firstBodyLine,
    category: doc.record.category,
    keywords: doc.record.keywords ?? '',
    createdAt: doc.record.createdAt,
    updatedAt: doc.record.updatedAt || new Date(doc.mtimeMs).toISOString(),
    sizeBytes: new TextEncoder().encode(doc.content).byteLength,
  };
}

/** 索引シャードの名前に使う端末名（本体の deviceId と重ならないよう lite- を付ける） */
export function liteDeviceId(machineName: string): string {
  const safe = machineName.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'pc';
  return `lite-${safe}`;
}
