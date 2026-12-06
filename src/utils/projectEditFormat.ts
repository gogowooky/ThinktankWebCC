/**
 * projectEditFormat.ts
 * projectファイルの欄を書き換える（会話からの project の変更で使う）。thinkFormat.ts が大きいので分けている。
 * どれも本文の文字列を受け取り、書き換えた本文を返す（保存は呼び出し側）。
 */

import {
  PROJECT_CONDITIONS_HEADING, PROJECT_CONDITIONS_PLACEHOLDER, PROJECT_RULES_HEADING, PROJECT_SETTINGS_HEADING,
  PROJECT_SETTINGS_PLACEHOLDER, PROJECT_TARGET_PLACEHOLDER, appendProjectRule, projectSectionRange, projectThinkRef,
} from './thinkFormat';

const SCHEDULE_LINE_RE = /^\s*(?:定刻|スケジュール)\s*[:：]/;

function oneLine(text: string): string {
  return text.replace(/\s*\r?\n\s*/g, ' ').trim();
}

/** タイトル（1行目）を書き換える */
export function setProjectTitle(content: string, title: string): string {
  const lines = content.split(/\r?\n/);
  lines[0] = oneLine(title);
  return lines.join('\n');
}

/**
 * 見出しの値を置き換える。見出しが無ければ before に挙げた見出しの前（どれも無ければ末尾）に見出しごと加える
 */
function setSectionLines(content: string, heading: string, values: string[], before: string[]): string {
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, heading);
  if (range) return [...lines.slice(0, range.start), ...values, ...lines.slice(range.end)].join('\n');
  const at = before.map(name => lines.findIndex((l, idx) => idx > 0 && new RegExp(`^#\\s+${name}\\s*$`).test(l.trim())))
    .filter(idx => idx !== -1).sort((a, b) => a - b)[0] ?? lines.length;
  return [...lines.slice(0, at), `# ${heading}`, ...values, ...lines.slice(at)].join('\n');
}

/** # 規約 の「目的:」「完了条件:」「進め方:」の行を書き換える。無ければ # 規約 の末尾に加える */
export function setProjectRuleField(content: string, label: string, value: string): string {
  const line = `${label}: ${oneLine(value)}`;
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, PROJECT_RULES_HEADING);
  if (!range) return appendProjectRule(content, line);
  const re = new RegExp(`^\\s*${label}\\s*[:：]`);
  const idx = lines.findIndex((l, i) => i >= range.start && i < range.end && re.test(l));
  if (idx === -1) return [...lines.slice(0, range.end), line, ...lines.slice(range.end)].join('\n');
  lines[idx] = line;
  return lines.join('\n');
}

/** # 条件（守ること）を箇条書きで置き換える。空なら入力ガイドに戻す */
export function setProjectConditions(content: string, conditions: string[]): string {
  const values = conditions.length ? conditions.map(c => `- ${oneLine(c)}`) : [PROJECT_CONDITIONS_PLACEHOLDER];
  return setSectionLines(content, PROJECT_CONDITIONS_HEADING, values, [PROJECT_SETTINGS_HEADING, 'log', 'AIまとめ', 'AIView']);
}

/** # 対象 から Think の参照を外す（URL・パスなどの行と「*」は残す） */
export function removeProjectTargets(content: string, ids: string[]): string {
  const drop = new Set(ids);
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, '対象');
  if (!range) return content;
  const kept = lines.slice(range.start, range.end).filter(l => {
    const ref = projectThinkRef(l);
    return !ref || !drop.has(ref.id);
  });
  const values = kept.some(l => l.trim() !== '') ? kept : [PROJECT_TARGET_PLACEHOLDER];
  return [...lines.slice(0, range.start), ...values, ...lines.slice(range.end)].join('\n');
}

/** # setting の「定刻:」を書き換える。空文字なら定刻の行を消す（AI・モデルの行は残す） */
export function setProjectSchedule(content: string, schedule: string): string {
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, PROJECT_SETTINGS_HEADING);
  const current = range
    ? lines.slice(range.start, range.end).filter(l => l.trim() !== '' && l.trim() !== PROJECT_SETTINGS_PLACEHOLDER)
    : [];
  const others = current.filter(l => !SCHEDULE_LINE_RE.test(l));
  const next = schedule.trim() ? [...others, `定刻: ${oneLine(schedule)}`] : others;
  return setSectionLines(content, PROJECT_SETTINGS_HEADING, next.length ? next : [PROJECT_SETTINGS_PLACEHOLDER], ['log', 'AIまとめ', 'AIView']);
}
