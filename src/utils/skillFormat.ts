/**
 * skillFormat.ts
 * skillファイル（ContentType = 'skill'）の書式。仕様は docs/261207/skillファイル仕様.md。
 *
 *   1行目        タイトル（Think の名前）
 *   2行目から    SKILL.md そのまま（任意の frontmatter「---」〜「---」と、Markdown の手順）
 *
 * SKILL.md の読み込み・書き出しで本文を作り直さない（手で書いた内容をそのまま残す）。
 */

import yaml from 'js-yaml';

export interface SkillContent {
  title: string;
  /** frontmatter の name（無ければ undefined） */
  name?: string;
  /** frontmatter の description（無ければ undefined）。AI が使う場面を判断する説明 */
  description?: string;
  /**
   * project の下で動く Skill か（frontmatter の metadata.project が required）。既定は false（独立した Skill）。
   * NoHarness 開発方針 D25
   */
  requiresProject?: boolean;
  /** frontmatter を除いた手順の本文 */
  body: string;
  /** frontmatter の書き方が誤っているときの説明 */
  frontmatterError?: string;
}

export const NEW_SKILL_CONTENT = `新しいSkill
---
name: new-skill
description: どんなときに使い、何をするかを1〜2文で書く。
---

# 手順

1.
`;

interface SplitFrontmatter {
  yamlText: string | null;
  body: string;
}

/** 先頭の「---」〜「---」を frontmatter として分ける。閉じが無ければ frontmatter は無いとみなす */
function splitFrontmatter(text: string): SplitFrontmatter {
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return { yamlText: null, body: text };
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
  if (end < 0) return { yamlText: null, body: text };
  return { yamlText: lines.slice(1, end).join('\n'), body: lines.slice(end + 1).join('\n') };
}

/** project の下で動く Skill の印。frontmatter の metadata.project に書く */
export const SKILL_PROJECT_REQUIRED = 'required';

function requiresProjectOf(data: Record<string, unknown>): boolean {
  const metadata = data.metadata;
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return false;
  const value = (metadata as Record<string, unknown>).project;
  return typeof value === 'string' && value.trim().toLowerCase() === SKILL_PROJECT_REQUIRED;
}

function stringField(data: Record<string, unknown>, key: string): string | undefined {
  const value = data[key];
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/** project の下で動く Skill か（metadata.project: required）。frontmatter が無い・読めないときは独立した Skill */
export function skillRequiresProject(content: string): boolean {
  return parseSkill(content).requiresProject === true;
}

/** 2行目以降（SKILL.md の部分） */
export function skillMarkdownOf(content: string): string {
  const newline = content.search(/\r?\n/);
  return newline < 0 ? '' : content.slice(newline).replace(/^\r?\n/, '');
}

export function parseSkill(content: string): SkillContent {
  const title = content.split(/\r?\n/, 1)[0]?.trim() ?? '';
  const { yamlText, body } = splitFrontmatter(skillMarkdownOf(content));
  if (yamlText === null) return { title, body };
  try {
    const data = yaml.load(yamlText);
    if (data == null) return { title, body };
    if (typeof data !== 'object' || Array.isArray(data)) {
      return { title, body, frontmatterError: 'frontmatter は「項目: 値」の形で書いてください。' };
    }
    const record = data as Record<string, unknown>;
    return {
      title, name: stringField(record, 'name'), description: stringField(record, 'description'),
      ...(requiresProjectOf(record) ? { requiresProject: true } : {}), body,
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
    return { title, body, frontmatterError: `frontmatter を読めません: ${reason}` };
  }
}

/**
 * SKILL.md の内容から skillファイルの本文を作る。タイトルは frontmatter の name、無ければ fallbackTitle。
 * SKILL.md の部分は手を加えない。
 */
export function skillContentFromSkillMd(markdown: string, fallbackTitle: string): string {
  const text = markdown.replace(/^\uFEFF/, '');
  const { name } = parseSkill(`\n${text}`);
  const title = (name ?? fallbackTitle).replace(/\r?\n/g, ' ').trim() || 'Skill';
  return `${title}\n${text}`;
}

/** frontmatter の name に使える形（英小文字・数字・ハイフン）。作れなければ skill-<ID> */
export function skillNameSlug(title: string, thinkId: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  return slug || `skill-${thinkId}`;
}

function yamlScalar(value: string): string {
  return yaml.dump(value, { lineWidth: -1 }).trimEnd();
}

/**
 * skillファイルの本文から SKILL.md を作る。frontmatter の name・description が揃っていればそのまま返す。
 * 欠けていれば補った frontmatter を先頭に置く（name はタイトルから、description はタイトル）。
 * frontmatter の書き方が誤っているときは、壊さないよう補わずにそのまま返す。
 */
export function skillMdFromContent(content: string, thinkId: string): string {
  const markdown = skillMarkdownOf(content);
  const skill = parseSkill(content);
  if (skill.frontmatterError || (skill.name && skill.description)) return markdown;
  const { yamlText, body } = splitFrontmatter(markdown);
  // 空の name・description が書いてあれば、補う行と重ならないよう外す
  const replaced = new Set([skill.name ? '' : 'name', skill.description ? '' : 'description'].filter(Boolean));
  const kept = (yamlText ?? '').split(/\r?\n/)
    .filter(line => line.trim() && !replaced.has(line.match(/^([A-Za-z_][\w-]*)\s*:/)?.[1] ?? ''));
  const extra = kept.length > 0 ? `${kept.join('\n')}\n` : '';
  const name = skill.name ? '' : `name: ${yamlScalar(skillNameSlug(skill.title, thinkId))}\n`;
  const description = skill.description ? '' : `description: ${yamlScalar(skill.title || 'Skill')}\n`;
  return `---\n${name}${description}${extra}---\n${body.replace(/^(\r?\n)+/, '')}`;
}
