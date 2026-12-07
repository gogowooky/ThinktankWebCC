/**
 * thinkFormat.ts
 * 各 ContentType（chat, bundle）に対応する、一元化されたパース・シリアライズモジュール。
 * links は linkFormat.ts、table は tableFormat.ts。
 */

import type { ChatMessage } from '../types';
import { parseManagedChatTitle } from './managedChat';
import { findFrontmatterRange, extractFrontmatterTitle } from './markdownSections';
import { projectTargetTag } from '../../shared/vaultFormat';

// ════════════════════════════════════════════════════════════════════════
// #region chat 形式 (ContentType = 'chat')
// ════════════════════════════════════════════════════════════════════════

/**
 * chat 本文を解析してメッセージオブジェクトの配列を返す
 */
export function parseChat(content: string): ChatMessage[] {
  const messages: ChatMessage[] = [];
  const lines = content.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('## ')) {
      const userText = line.slice(3).trim();
      if (userText) {
        messages.push({ id: `u-${i}`, role: 'user', content: userText, timestamp: '' });
      }
      i++;
      const aiLines: string[] = [];
      while (i < lines.length && !lines[i].startsWith('## ')) {
        aiLines.push(lines[i]);
        i++;
      }
      const aiText = aiLines.join('\n').trim();
      if (aiText) {
        messages.push({ id: `a-${i}`, role: 'assistant', content: aiText, timestamp: '' });
      }
    } else {
      i++;
    }
  }
  return messages;
}

/**
 * メッセージオブジェクト配列から chat 本文（テキスト）をシリアライズして生成する
 */
export function serializeChat(messages: ChatMessage[], title?: string): string {
  const body = messages
    .map(m => (m.role === 'user' ? `## ${m.content}` : m.content))
    .join('\n');
  
  if (title) {
    return `${title}\n${body}`;
  }
  return body;
}

// #endregion

// ════════════════════════════════════════════════════════════════════════
// #region AI相談: chatファイル選択ドロップボックス共通ロジック
// ════════════════════════════════════════════════════════════════════════

/** 各パネルのAI相談で扱う chat Think の識別プレフィックス（パネルごと・大文字小文字を区別しない） */
export const TODO_CHAT_PREFIX_THINKTANK = 'TODO:Thinktank｜';
export const TODO_CHAT_PREFIX_SEEDS  = 'TODO:Seeds｜';
export const TODO_CHAT_PREFIX_DEVELOP   = 'TODO:Working｜';
export const TODO_CHAT_PREFIX_HARVEST   = 'TODO:Harvest｜';

/** タイトルが指定プレフィックスで始まる Think かどうかを判定する（ContentType不問、大文字小文字を区別しない） */
export function isTodoThink(think: { Name: string }, prefix: string): boolean {
  return think.Name.toLowerCase().startsWith(prefix.toLowerCase());
}

/** chat Think が指定プレフィックスで始まる、AI相談の取り扱い対象かどうかを判定する */
export function isTodoChatThink(think: { ContentType: string; Name: string }, prefix: string): boolean {
  const info = parseManagedChatTitle(think.Name);
  const owner = prefix.split(':')[1]?.replace(/[｜|].*$/, '');
  return think.ContentType === 'chat' && !!info && info.panel.toLowerCase() === owner?.toLowerCase();
}

/** AI相談のDataGrid先頭に置く「新規チャット」行の仮想ID。実在するThinkのIDとは衝突しない特殊値 */
export const NEW_CHAT_SENTINEL_ID = '__new_chat__';

/** タイトルにできる内容が chat に何もない場合のフォールバック（プレフィックス + 保存日時） */
export function newChatTitle(prefix: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  return `${prefix}${date} ${time}`;
}

// #endregion

// links 形式（ContentType = 'links'）は linkFormat.ts

// ════════════════════════════════════════════════════════════════════════
// #region project 形式 (ContentType = 'project')
// ════════════════════════════════════════════════════════════════════════

export interface ProjectTargetItem {
  id: string;
  contentType?: string;
  title?: string;
}

export interface ProjectContent {
  title: string;
  /** 各見出しの値に書かれた Think 参照すべて（Projectの所属判定に使う） */
  ids: string[];
  /** # AIまとめ の [aiview:ID] */
  aiSummaryIds: string[];
  /** # AIView（旧 # AI議論）の [chat:ID] */
  aiDiscussionIds: string[];
  /** # 参照 の Think 参照。所属にはしないので ids には含めない（src/utils/projectReferences.ts） */
  referenceIds: string[];
}

export const PROJECT_AI_SUMMARY_HEADING = 'AIまとめ';
/** ほかの project に所属するファイルを、所属を移さずに使う一覧。所属は # 対象（src/utils/projectReferences.ts） */
export const PROJECT_REFERENCE_HEADING = '参照';
/** chat（会話の原本）を並べる見出し。2026-12-05 に # AI議論 から改名 */
export const PROJECT_AI_DISCUSSION_HEADING = 'AIView';
/** 旧名。既存の projectファイルに残るので同じ見出しとして読み、書き足すときに新名へ直す */
export const PROJECT_AI_DISCUSSION_LEGACY_HEADING = 'AI議論';
/** このprojectと配下に適用する働き方（親から子の順に連結して使う）。自由記述 */
export const PROJECT_RULES_HEADING = '規約';
/** project の条件（AI に渡す前提）。AI CLI・モデル・定刻は # setting に書く */
export const PROJECT_CONDITIONS_HEADING = '条件';
/** AI CLI・モデル・定刻の設定。2026-12-05 に # 条件 から分け（# 設定）、同日 # setting に改名 */
export const PROJECT_SETTINGS_HEADING = 'setting';
/** ハーネスの現在地を書く AIWork の項目。2026-12-05 に一度 # 現在の状況 に改名し、同日 # status に戻した */
export const HARNESS_STATUS_FIELD = 'status';
/** 担当の定義を並べる項目。2026-12-05 に # 役割 から改名 */
export const HARNESS_ROLE_FIELD = 'role';

/**
 * 改名した見出しの旧名（新名 → 旧名）。既存の projectファイルに残るので、
 * 新名の見出しが無ければ旧名の見出しを同じものとして読み、書き足すときに新名へ直す。
 */
export const PROJECT_LEGACY_HEADINGS: Readonly<Record<string, string>> = {
  [PROJECT_SETTINGS_HEADING]: '設定',
  [HARNESS_STATUS_FIELD]: '現在の状況',
  [HARNESS_ROLE_FIELD]: '役割',
};

/** タイトルの下の2行目。2026-12-05 に「=」1個から30個にした（Linkファイルと同じ）。1個の旧形式も読む */
export const PROJECT_TITLE_RULE = '='.repeat(30);

/** 2行目がタイトルの下線（「=」だけの行）か */
export function isProjectTitleRule(line: string | undefined): boolean {
  return /^=+$/.test(line?.trim() ?? '');
}

/** 新規 project 作成時に各欄へあらかじめ入れておく入力ガイド */
export const PROJECT_TITLE_PLACEHOLDER = '（ここにタイトルを書いてください）';
/** # 見通し の入力ガイド。候補に無い値なので「未設定」として読む */
export const PROJECT_OUTLOOK_PLACEHOLDER = '（ビジョン／エリア／テーマ／タスク／アクション／未設定 から1つを書いてください）';
export const PROJECT_TARGET_PLACEHOLDER = '（読み取るThinkファイルを指定してください）';
export const PROJECT_RULES_PLACEHOLDER = '（目的と完了条件を書いてください）';
export const PROJECT_CONDITIONS_PLACEHOLDER = '（このprojectの条件があれば書いてください）';
/** # 条件 と # setting を分ける前の入力ガイド。既存の projectファイルに残るので空として扱う */
export const PROJECT_CONDITIONS_LEGACY_PLACEHOLDER = '（使用するAIや条件があれば書いてください。例: AI: Claude）';
export const PROJECT_SETTINGS_PLACEHOLDER = '（AI CLI・モデル・定刻を書いてください。例: AI: claude ／ モデル: 名前 ／ 定刻: 毎日 08:00）';

/**
 * AIハーネスの項目。見出し名＝項目名で、値は AIWork（ContentType は aiview）の参照タグ。
 * docs/261122/AIハーネス実装計画.md §2
 */
export const HARNESS_FIELDS = [
  'log', HARNESS_STATUS_FIELD, 'decision', 'board', 'PROFILE', 'INDEX', 'projects', 'styles', 'knowledge', 'doctor', HARNESS_ROLE_FIELD,
] as const;
export type HarnessField = typeof HARNESS_FIELDS[number];
/** 複数の AIWork を並べられる項目。それ以外は1件だけ */
export const HARNESS_MULTI_FIELDS: ReadonlySet<HarnessField> = new Set<HarnessField>(['projects', 'styles', 'knowledge', HARNESS_ROLE_FIELD]);
/** AIWork の参照タグ名。旧名の aiview も同じものとして読む */
export const AIWORK_TAG = 'aiwork';
/**
 * Thinktank>プロジェクトの「root」で開く projectファイルのタイトル。
 * このタイトルの projectファイルは Thinktank パネルにだけ設定できる（Seeds には設定しない）
 */
export const ROOT_PROJECT_TITLE = 'Thinktank';

/** projectファイルが root（タイトル「Thinktank」）か */
export function isRootProjectTitle(title: string): boolean {
  return title.trim() === ROOT_PROJECT_TITLE;
}

/**
 * Think ID とみなす形式。yyyy-MM-dd-HHmmss、および末尾サフィックス（AI 生成の -memo /
 * 衝突回避の -a3f9 / 旧PC名付きの -LAPTOP-5FOVA1SU 等）を許容する。
 */
export const THINK_ID_RE = /^\d{4}-\d{2}-\d{2}-\d{6}(?:-[A-Za-z0-9]+)*$/;

const PROJECT_THINK_TAG_RE = /^(?:\*\s+)?\[(?:([A-Za-z0-9_-]+):)?([^\]:\s]+)\]/;

export function isProjectThinkLine(line: string): boolean {
  const s = line.trim();
  const tagMatch = s.match(PROJECT_THINK_TAG_RE);
  if (tagMatch && THINK_ID_RE.test(tagMatch[2])) return true;
  if (s.startsWith('* ')) {
    const id = s.slice(2).trim().replace(/^\[|\]$/g, '');
    if (THINK_ID_RE.test(id)) return true;
  }
  return false;
}

export function formatProjectTargetLine(item: ProjectTargetItem): string {
  const tag = projectTargetTag(item.contentType || 'memo');
  return item.title ? `[${tag}:${item.id}]: ${item.title}` : `[${tag}:${item.id}]`;
}

/** 行に書かれた Think 参照のタグ名とID。Think参照でなければ null */
export function projectThinkRef(line: string): { tag: string; id: string } | null {
  const s = line.trim();
  const tagMatch = s.match(PROJECT_THINK_TAG_RE);
  if (tagMatch) return THINK_ID_RE.test(tagMatch[2]) ? { tag: tagMatch[1] ?? '', id: tagMatch[2] } : null;
  if (s.startsWith('* ')) {
    const id = s.slice(2).trim().replace(/^\[|\]$/g, '');
    if (THINK_ID_RE.test(id)) return { tag: '', id };
  }
  return null;
}

/**
 * 見出し「# name」の直後から、次の見出し・空行・文書末のいずれか早い位置まで。
 * 空行は現在の項目値だけを終了し、その後の見出しは別項目として引き続き解析する。
 * 改名した見出しは、新名が無ければ旧名（PROJECT_LEGACY_HEADINGS）の見出しを使う。
 */
export function projectSectionRange(lines: string[], name: string): { start: number; end: number } | null {
  const legacy = PROJECT_LEGACY_HEADINGS[name];
  return headingRange(lines, name) ?? (legacy ? headingRange(lines, legacy) : null);
}

function headingRange(lines: string[], name: string): { start: number; end: number } | null {
  const heading = new RegExp(`^#\\s+${name}\\s*$`);
  const headingIdx = lines.findIndex((l, idx) => idx > 0 && heading.test(l.trim()));
  if (headingIdx === -1) return null;
  const nextHeadingIdx = lines.findIndex((l, idx) => idx > headingIdx && /^#+\s+/.test(l.trim()));
  const blankIdx = lines.findIndex((l, idx) => idx > headingIdx && l.trim() === '');
  const candidates = [nextHeadingIdx, blankIdx, lines.length].filter(idx => idx !== -1);
  return { start: headingIdx + 1, end: Math.min(...candidates) };
}

/** 文書内の各見出しに対する値範囲。見出し間の自由記載は含めない。 */
function projectValueRanges(lines: string[]): Array<{ start: number; end: number }> {
  const knownHeadings = new Set<string>([
    '見通し', '状態', '対象', PROJECT_CONDITIONS_HEADING, PROJECT_SETTINGS_HEADING,
    PROJECT_AI_SUMMARY_HEADING, PROJECT_AI_DISCUSSION_HEADING, PROJECT_AI_DISCUSSION_LEGACY_HEADING,
    PROJECT_RULES_HEADING, ...HARNESS_FIELDS, ...Object.values(PROJECT_LEGACY_HEADINGS),
  ]);
  const allHeadingIndexes = lines.flatMap((line, idx) => idx > 0 && /^#+\s+/.test(line.trim()) ? [idx] : []);
  const knownHeadingIndexes = allHeadingIndexes.filter(idx => knownHeadings.has(lines[idx].trim().replace(/^#+\s+/, '')));
  return knownHeadingIndexes.map(headingIdx => {
    const nextHeadingIdx = allHeadingIndexes.find(idx => idx > headingIdx) ?? lines.length;
    const blankIdx = lines.findIndex((line, idx) => idx > headingIdx && idx < nextHeadingIdx && line.trim() === '');
    return { start: headingIdx + 1, end: blankIdx === -1 ? nextHeadingIdx : blankIdx };
  });
}

// # AIまとめ は1行に [aiview:ID] を「,」区切り（CSV）で並べられる
function csvThinkRefs(line: string): Array<{ tag: string; id: string }> {
  return line.split(',').flatMap(cell => projectThinkRef(cell) ?? []);
}

const CSV_HEADINGS = new Set<string>([PROJECT_AI_SUMMARY_HEADING, ...HARNESS_FIELDS]);
/** parseProject で CSV として読む値の範囲（旧名の見出しも含む） */
const CSV_RANGE_HEADINGS = [...CSV_HEADINGS, ...[...CSV_HEADINGS].flatMap(name => PROJECT_LEGACY_HEADINGS[name] ?? [])];

function projectSectionIds(lines: string[], name: string): string[] {
  const range = projectSectionRange(lines, name);
  if (!range) return [];
  const refsOf = CSV_HEADINGS.has(name) ? csvThinkRefs : (l: string) => projectThinkRef(l) ?? [];
  return lines.slice(range.start, range.end).flatMap(l => refsOf(l)).map(ref => ref.id);
}

/** # 対象 の値に直接記載された Think ID。AIまとめ・AIView や自由記載は含めない。 */
export function projectTargetIds(content: string): string[] {
  const lines = content.split(/\r?\n/);
  return projectSectionIds(lines, '対象');
}

/** # AIView の値範囲。無ければ旧名 # AI議論 の値範囲 */
function discussionRange(lines: string[]): { start: number; end: number } | null {
  return projectSectionRange(lines, PROJECT_AI_DISCUSSION_HEADING)
    ?? projectSectionRange(lines, PROJECT_AI_DISCUSSION_LEGACY_HEADING);
}

function discussionIds(lines: string[]): string[] {
  const ids = [
    ...projectSectionIds(lines, PROJECT_AI_DISCUSSION_HEADING),
    ...projectSectionIds(lines, PROJECT_AI_DISCUSSION_LEGACY_HEADING),
  ];
  return [...new Set(ids)];
}

/**
 * project 本文を解析して構造化した ProjectContent を返す
 */
export function parseProject(content: string): ProjectContent {
  const lines = content.split(/\r?\n/);
  const rawTitle = lines[0] ?? '';
  const title = rawTitle.replace(/^>>?\s*/, '');
  const csvRanges = CSV_RANGE_HEADINGS.flatMap(name => headingRange(lines, name) ?? []);
  const inCsvSection = (idx: number) => csvRanges.some(range => idx >= range.start && idx < range.end);
  const valueRanges = projectValueRanges(lines);
  const hasAnyHeading = lines.some((line, idx) => idx > 0 && /^#+\s+/.test(line.trim()));
  const ids = (valueRanges.length > 0
    ? valueRanges.flatMap(range => lines.slice(range.start, range.end).map((line, offset) => ({ line, idx: range.start + offset })))
    : hasAnyHeading ? [] : lines.slice(1).map((line, offset) => ({ line, idx: offset + 1 })))
    .flatMap(({ line, idx }) => inCsvSection(idx) ? csvThinkRefs(line).map(ref => ref.id) : projectThinkRef(line)?.id ?? []);
  return {
    title,
    ids,
    aiSummaryIds: projectSectionIds(lines, PROJECT_AI_SUMMARY_HEADING),
    aiDiscussionIds: discussionIds(lines),
    referenceIds: projectSectionIds(lines, PROJECT_REFERENCE_HEADING),
  };
}

/** 見出し「# name」の直後から、空行または次の見出しまでの値。 */
export function readProjectSectionText(content: string, name: string): string {
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, name);
  if (!range) return '';
  return lines.slice(range.start, range.end).join('\n').trim();
}

function settingsText(text: string): string {
  return text === PROJECT_SETTINGS_PLACEHOLDER ? '' : text;
}

/** # 条件 の値（入力ガイドのままなら空） */
export function readProjectConditionsText(content: string): string {
  const text = readProjectSectionText(content, PROJECT_CONDITIONS_HEADING);
  return text === PROJECT_CONDITIONS_PLACEHOLDER || text === PROJECT_CONDITIONS_LEGACY_PLACEHOLDER ? '' : text;
}

/**
 * # setting の値（AI CLI・モデル・定刻）。旧名 # 設定 も読む。
 * どちらの見出しも無い projectファイル（分ける前に作ったもの）は、# 条件 に書かれた設定を読む。
 */
export function readProjectSettingsText(content: string): string {
  const lines = content.split(/\r?\n/);
  if (projectSectionRange(lines, PROJECT_SETTINGS_HEADING)) return settingsText(readProjectSectionText(content, PROJECT_SETTINGS_HEADING));
  return readProjectConditionsText(content);
}

/**
 * 要約の書き込み先となる AIViewファイルの ID。
 * # AIまとめ の先頭のCSV（見出し直後の1行目）の、先頭のタグの ID。無ければ null
 */
export function firstAiViewId(content: string): string | null {
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, PROJECT_AI_SUMMARY_HEADING);
  if (!range) return null;
  const first = lines.slice(range.start, range.end).find(l => l.trim() !== '');
  if (!first) return null;
  return projectThinkRef(first.split(',')[0])?.id ?? null;
}

/**
 * # AIまとめ の先頭のCSVの先頭に [aiwork:ID] を加える（次回からその AIWork へ書き込むため）。
 * # AIまとめ が無ければ # AIView の前（それも無ければ末尾）に見出しごと加える
 */
export function addAiViewIdToHead(content: string, id: string): string {
  const tag = `[${AIWORK_TAG}:${id}]`;
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, PROJECT_AI_SUMMARY_HEADING);
  if (!range) {
    const discussion = discussionRange(lines);
    const at = discussion ? discussion.start - 1 : lines.length;
    const head = lines.slice(0, at);
    while (head.length > 1 && head[head.length - 1].trim() === '') head.pop();
    return [...head, `# ${PROJECT_AI_SUMMARY_HEADING}`, tag, ...lines.slice(at)].join('\n');
  }
  const firstIdx = lines.findIndex((l, idx) => idx >= range.start && idx < range.end && l.trim() !== '');
  if (firstIdx === -1) {
    return [...lines.slice(0, range.start), tag, ...lines.slice(range.start)].join('\n');
  }
  const cells = lines[firstIdx].split(',').map(c => c.trim()).filter(c => c !== '');
  lines[firstIdx] = [tag, ...cells].join(',');
  return lines.join('\n');
}

/** ハーネスの項目に書かれた AIWork の ID（書かれた順）。見出しが無ければ空 */
export function projectHarnessIds(content: string, field: HarnessField): string[] {
  return projectSectionIds(content.split(/\r?\n/), field);
}

/** ハーネスのすべての項目の AIWork の ID */
export function allProjectHarnessIds(content: string): string[] {
  const lines = content.split(/\r?\n/);
  return HARNESS_FIELDS.flatMap(field => projectSectionIds(lines, field));
}

/** 1件の項目（log・status 等）の AIWork の ID。無ければ null */
export function firstHarnessId(content: string, field: HarnessField): string | null {
  return projectHarnessIds(content, field)[0] ?? null;
}

/**
 * ハーネスの項目に [aiwork:ID] を書く。
 * 1件の項目は値を置き換え、複数の項目（projects・styles・knowledge）は末尾に加える（既にあれば変えない）。
 * 見出しが無ければ # AIまとめ の前（無ければ # AIView の前、それも無ければ末尾）に見出しごと加える。
 */
export function setProjectHarnessId(content: string, field: HarnessField, id: string): string {
  const tag = `[${AIWORK_TAG}:${id}]`;
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, field);
  if (!range) {
    const anchor = projectSectionRange(lines, PROJECT_AI_SUMMARY_HEADING)
      ?? discussionRange(lines);
    const at = anchor ? anchor.start - 1 : lines.length;
    const head = lines.slice(0, at);
    while (head.length > 1 && head[head.length - 1].trim() === '') head.pop();
    return [...head, `# ${field}`, tag, ...lines.slice(at)].join('\n');
  }
  lines[range.start - 1] = `# ${field}`; // 旧名の見出しなら新名へ直す
  if (!HARNESS_MULTI_FIELDS.has(field)) {
    return [...lines.slice(0, range.start), tag, ...lines.slice(range.end)].join('\n');
  }
  if (projectSectionIds(lines, field).includes(id)) return lines.join('\n');
  return [...lines.slice(0, range.end), tag, ...lines.slice(range.end)].join('\n');
}

/** # 規約 の末尾に1行加える。見出しが無ければ # 条件 の後（無ければ # AIまとめ の前、それも無ければ末尾）に加える */
export function appendProjectRule(content: string, line: string): string {
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, PROJECT_RULES_HEADING);
  if (range) return [...lines.slice(0, range.end), line, ...lines.slice(range.end)].join('\n');
  const conditions = projectSectionRange(lines, PROJECT_CONDITIONS_HEADING);
  const summary = projectSectionRange(lines, PROJECT_AI_SUMMARY_HEADING);
  const at = conditions ? conditions.end : summary ? summary.start - 1 : lines.length;
  return [...lines.slice(0, at), `# ${PROJECT_RULES_HEADING}`, line, ...lines.slice(at)].join('\n');
}

/** AIハーネスを使う project か（# 規約 かハーネスの項目の見出しがある） */
export function isHarnessProject(content: string): boolean {
  const lines = content.split(/\r?\n/);
  return [PROJECT_RULES_HEADING, ...HARNESS_FIELDS].some(name => projectSectionRange(lines, name) !== null);
}

/**
 * # AIView に [chat:ID] を加える（既にあれば変えない）。見出しが無ければ末尾に加える。
 * 旧名 # AI議論 だけがあるときは、その見出しを # AIView に直してから加える。
 */
export function addProjectDiscussionId(content: string, chatId: string): string {
  const lines = content.split(/\r?\n/);
  if (discussionIds(lines).includes(chatId)) return content;
  const range = discussionRange(lines);
  if (!range) {
    const head = [...lines];
    while (head.length > 1 && head[head.length - 1].trim() === '') head.pop();
    return [...head, `# ${PROJECT_AI_DISCUSSION_HEADING}`, `[chat:${chatId}]`].join('\n');
  }
  lines[range.start - 1] = `# ${PROJECT_AI_DISCUSSION_HEADING}`;
  return [...lines.slice(0, range.end), `[chat:${chatId}]`, ...lines.slice(range.end)].join('\n');
}

/** @deprecated Use parseProject */
export const parseBundle = parseProject;

/**
 * Thinkファイルの metadata に記録する、自分を組み込んだ親 projectファイルの ID のキー（値は string）。
 * projectファイルの本文で参照されたときに付け、参照が外れたら消す。
 */
export const PARENT_PROJECT_ID_KEY = 'parentProjectid';

/** project の # 見通し に書ける値（このProjectが扱う粒度）。見出しの次の行に値だけを書く */
export const PROJECT_OUTLOOKS = ['ビジョン', 'エリア', 'テーマ', 'タスク', 'アクション', '未設定'] as const;
export type ProjectOutlook = typeof PROJECT_OUTLOOKS[number];

/** project の # 状態 に書ける値。見出しの次の行に値だけを書く（「状態値：」は付けない） */
export const PROJECT_STATES = ['未着手', '進行中', '待機', '保留', '完了', '中止', '不明', 'ツール'] as const;
export type ProjectState = typeof PROJECT_STATES[number];

function projectSectionValue<T extends string>(lines: string[], name: string, candidates: readonly T[]): T | null {
  const range = projectSectionRange(lines, name);
  if (!range) return null;
  const first = lines.slice(range.start, range.end).map(l => l.trim()).find(l => l !== '');
  // 2026-10-30 までの「状態値：進行中」形式のファイルも同じ値として絞り込めるようにする
  const value = first?.replace(/^状態値[：:]\s*/, '');
  return candidates.find(c => c === value) ?? null;
}

/**
 * # 状態 の値を書き換える。見出しが無ければ # 見通し の後（無ければ「=」の行の後、それも無ければタイトルの後）に加える
 */
export function setProjectState(content: string, state: ProjectState): string {
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, '状態');
  if (range) return [...lines.slice(0, range.start), state, ...lines.slice(range.end)].join('\n');
  const outlook = projectSectionRange(lines, '見通し');
  const at = outlook ? outlook.end : isProjectTitleRule(lines[1]) ? 2 : 1;
  return [...lines.slice(0, at), '# 状態', state, ...lines.slice(at)].join('\n');
}

/**
 * project の # 見通し と # 状態 の値。
 * 見出しが無い・候補外の値は、見通しは「未設定」、状態は「不明」として扱う（一覧の絞り込みから漏らさないため）
 */
export function readProjectStatus(content: string): { outlook: ProjectOutlook; state: ProjectState } {
  const lines = content.split(/\r?\n/);
  return {
    outlook: projectSectionValue(lines, '見通し', PROJECT_OUTLOOKS) ?? '未設定',
    state:   projectSectionValue(lines, '状態', PROJECT_STATES) ?? '不明',
  };
}

/**
 * project 新規作成オプション
 */
export interface ProjectCreateOptions {
  title: string;
  ids?: string[];
  items?: ProjectTargetItem[];
  outlook?: ProjectOutlook;
  status?: ProjectState;
  rules?: string;
  conditions?: string;
  settings?: string;
  aiSummaryIds?: string[];
  aiDiscussionIds?: string[];
}

/**
 * オプションから project 本文（Markdownテキスト）をシリアライズして生成する
 */
export function serializeProject(options: ProjectCreateOptions): string {
  const { title, ids = [], items } = options;
  const targetLines = items
    ? items.map(formatProjectTargetLine)
    : ids.map(id => formatProjectTargetLine({ id }));

  const lines: string[] = [
    title.trim() || PROJECT_TITLE_PLACEHOLDER,
    PROJECT_TITLE_RULE,
    '# 見通し',
    options.outlook ?? PROJECT_OUTLOOK_PLACEHOLDER,
    '# 状態',
    options.status ?? '未着手',
    '# 対象',
    ...(targetLines.length > 0 ? targetLines : [PROJECT_TARGET_PLACEHOLDER]),
    `# ${PROJECT_RULES_HEADING}`,
    options.rules ?? PROJECT_RULES_PLACEHOLDER,
    `# ${PROJECT_CONDITIONS_HEADING}`,
    options.conditions ?? PROJECT_CONDITIONS_PLACEHOLDER,
    `# ${PROJECT_SETTINGS_HEADING}`,
    options.settings ?? PROJECT_SETTINGS_PLACEHOLDER,
    ...(options.aiSummaryIds?.length ? [`# ${PROJECT_AI_SUMMARY_HEADING}`, ...options.aiSummaryIds.map(id => `[${AIWORK_TAG}:${id}]`)] : []),
    `# ${PROJECT_AI_DISCUSSION_HEADING}`,
    ...(options.aiDiscussionIds ?? []).map(id => `[chat:${id}]`),
  ];
  return lines.join('\n');
}

/**
 * 既存の project 本文の「# 対象」セクション内の Think 参照行を更新する。
 * 他のセクション（# 状態、# 現状把握用プロンプト等）や # 対象 内の非Think行（URL/パス/検索タグ等）は保持する。
 * 旧形式（# 対象 セクションが無い本文）の場合は新フォーマットで再生成する。
 */
/** # 対象 の1行目にこの記号だけを書くと、Vault の全ファイルを対象とする */
export const PROJECT_ALL_TARGETS_MARK = '*';

/** # 対象 の見出し直後の1行目が「*」なら、そのprojectは全ファイルを対象とする */
export function targetsAllThinks(content: string): boolean {
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, '対象');
  if (!range) return false;
  const first = lines.slice(range.start, range.end).find(l => l.trim() !== '');
  return first?.trim() === PROJECT_ALL_TARGETS_MARK;
}

/**
 * # 対象 の末尾に Think 参照を加える（既にあるものは加えない。入力ガイドの行は消す）。
 * # 対象 が無ければ updateProjectTargets と同じ位置に見出しごと作る。ハーネスの成果物を残すのに使う。
 */
export function addProjectTargets(content: string, items: ProjectTargetItem[]): string {
  const lines = content.split(/\r?\n/);
  const existing = new Set(projectSectionIds(lines, '対象'));
  const fresh = items.filter((item, idx) => !existing.has(item.id) && items.findIndex(i => i.id === item.id) === idx);
  if (fresh.length === 0) return content;
  const range = projectSectionRange(lines, '対象');
  if (!range) return updateProjectTargets(content, fresh);
  const kept = lines.slice(range.start, range.end).filter(l => l.trim() !== PROJECT_TARGET_PLACEHOLDER);
  return [...lines.slice(0, range.start), ...kept, ...fresh.map(formatProjectTargetLine), ...lines.slice(range.end)].join('\n');
}

export function updateProjectTargets(content: string, items: ProjectTargetItem[]): string {
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, '対象');
  if (!range) {
    const insertBefore = new Set<string>([
      PROJECT_REFERENCE_HEADING, PROJECT_CONDITIONS_HEADING, PROJECT_SETTINGS_HEADING, PROJECT_RULES_HEADING, ...HARNESS_FIELDS,
      ...Object.values(PROJECT_LEGACY_HEADINGS), PROJECT_AI_SUMMARY_HEADING, PROJECT_AI_DISCUSSION_HEADING, PROJECT_AI_DISCUSSION_LEGACY_HEADING,
    ]);
    const at = lines.findIndex((line, idx) => idx > 0 && [...insertBefore].some(name => new RegExp(`^#\\s+${name}\\s*$`).test(line.trim())));
    const insertion = at === -1 ? lines.length : at;
    return [
      ...lines.slice(0, insertion), '# 対象', ...items.map(formatProjectTargetLine), ...lines.slice(insertion),
    ].join('\n');
  }

  // 呼び出し元は本文全体の参照（ids）から items を作るため、AIまとめ・AIView の参照が
  // 混ざってくる。そのままだと # 対象 へ重複して書き足されるので除く。
  const parsed = parseProject(content);
  const aiIds = new Set([...parsed.aiSummaryIds, ...parsed.aiDiscussionIds, ...allProjectHarnessIds(content)]);
  const sectionLines = lines.slice(range.start, range.end);
  // [gdrive:ID] のように手で（または本文から）付けた詳しいLinkタグは書き換えで失わない
  const existingTags = new Map(sectionLines.flatMap(l => {
    const ref = projectThinkRef(l);
    return ref ? [[ref.id, ref.tag] as const] : [];
  }));
  const formatLine = (item: ProjectTargetItem): string => {
    const existing = existingTags.get(item.id);
    const keepTag = item.contentType === 'links' && existing;
    const line = formatProjectTargetLine(item);
    return keepTag ? line.replace(/^\[[^:\]]*:/, `[${existing}:`) : line;
  };
  const nonThinkLines = sectionLines.filter(
    l => l.trim() !== '' && !isProjectThinkLine(l) && l.trim() !== PROJECT_TARGET_PLACEHOLDER,
  );
  // 全ファイル対象の「*」は1行目にあることが意味を持つので、書き直しても先頭に残す
  const allMark = targetsAllThinks(content) ? [PROJECT_ALL_TARGETS_MARK] : [];
  const restLines = allMark.length ? nonThinkLines.filter(l => l.trim() !== PROJECT_ALL_TARGETS_MARK) : nonThinkLines;
  const newTargetLines = [...allMark, ...items.filter(i => !aiIds.has(i.id)).map(formatLine), ...restLines];

  return [
    ...lines.slice(0, range.start),
    ...newTargetLines,
    ...lines.slice(range.end),
  ].join('\n');
}

// #endregion

// ════════════════════════════════════════════════════════════════════════
// #region 共通: title\nbody 形式の分割
// ════════════════════════════════════════════════════════════════════════

/** 先頭行をtitle、残りをbodyとして分割する（全ContentType共通のThink格納形式） */
export function splitContent(fullContent: string): { title: string; body: string } {
  const nl = fullContent.indexOf('\n');
  if (nl === -1) return { title: fullContent, body: '' };
  return { title: fullContent.slice(0, nl), body: fullContent.slice(nl + 1) };
}

/**
 * タイトル行を取得する。
 * 先頭にYAML frontmatterがあれば、その "title:" キーの値を優先し、無ければ
 * frontmatter直後の行（content部分の先頭行）を使う。frontmatterが無ければ
 * 従来通りContent全体の先頭行を使う（TTThink.Name・TextEditorのPaneタイトルの抽出元）。
 */
export function extractTitleLine(content: string): string {
  const frontmatterTitle = extractFrontmatterTitle(content);
  if (frontmatterTitle !== null) return frontmatterTitle;
  const frontmatter = findFrontmatterRange(content);
  if (frontmatter) {
    // CRLF（"\r\n"）保存時に各行末へ残る "\r" を title に混入させないよう、
    // "\n" 単独ではなく CRLF/LF 双方を1つの区切りとして分割する。
    const lines = content.split(/\r\n|\n/);
    return lines[frontmatter.end] ?? '';
  }
  return splitContent(content).title;
}

// #endregion
