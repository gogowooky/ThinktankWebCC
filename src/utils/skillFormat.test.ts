import { describe, expect, it } from 'vitest';
import yaml from 'js-yaml';
import {
  NEW_SKILL_CONTENT, parseSkill, skillContentFromSkillMd, skillMarkdownOf, skillMdFromContent, skillNameSlug,
  skillRequiresProject,
} from './skillFormat';

const SKILL_MD = `---
name: mail-digest
description: project ごとに新着メールをまとめる。毎朝の確認に使う。
license: MIT
---

# 手順

1. 検索条件でメールを探す
`;

describe('parseSkill', () => {
  it('1行目をタイトル、frontmatter の name・description、残りを本文として読む', () => {
    const skill = parseSkill(`メールのまとめ\n${SKILL_MD}`);
    expect(skill.title).toBe('メールのまとめ');
    expect(skill.name).toBe('mail-digest');
    expect(skill.description).toBe('project ごとに新着メールをまとめる。毎朝の確認に使う。');
    expect(skill.body).toBe('\n# 手順\n\n1. 検索条件でメールを探す\n');
    expect(skill.frontmatterError).toBeUndefined();
  });

  it('frontmatter が無ければ本文だけ', () => {
    const skill = parseSkill('朝の準備\n# 手順\n予定を見る');
    expect(skill).toEqual({ title: '朝の準備', body: '# 手順\n予定を見る' });
  });

  it('閉じの --- が無ければ frontmatter とみなさない', () => {
    const skill = parseSkill('朝の準備\n---\nname: x\n本文');
    expect(skill.name).toBeUndefined();
    expect(skill.body).toBe('---\nname: x\n本文');
  });

  it('frontmatter の誤りを知らせる', () => {
    expect(parseSkill('t\n---\nname: [\n---\n本文').frontmatterError).toMatch(/frontmatter を読めません/);
    expect(parseSkill('t\n---\n- a\n---\n本文').frontmatterError).toMatch(/項目: 値/);
  });

  it('新規の雛形は name と description を持つ', () => {
    const skill = parseSkill(NEW_SKILL_CONTENT);
    expect(skill.title).toBe('新しいSkill');
    expect(skill.name).toBe('new-skill');
    expect(skill.description).toBeTruthy();
    expect(skill.requiresProject).toBeUndefined();
  });
});

describe('skillRequiresProject', () => {
  it('metadata.project が required なら project の下で動く Skill', () => {
    expect(skillRequiresProject('t\n---\nname: x\nmetadata:\n  project: required\n---\n本文')).toBe(true);
    expect(skillRequiresProject('t\n---\nmetadata:\n  project: Required\n---\n本文')).toBe(true);
  });

  it('書いていない・ほかの値・frontmatter が無い・読めないときは独立した Skill', () => {
    expect(skillRequiresProject(`メールのまとめ\n${SKILL_MD}`)).toBe(false);
    expect(skillRequiresProject('t\n---\nmetadata:\n  project: optional\n---\n本文')).toBe(false);
    expect(skillRequiresProject('t\n---\nproject: required\n---\n本文')).toBe(false);
    expect(skillRequiresProject('t\n# 手順')).toBe(false);
    expect(skillRequiresProject('t\n---\nname: [\n---\n本文')).toBe(false);
  });

  it('SKILL.md に書き出しても印は残る', () => {
    const content = 't\n---\nmetadata:\n  project: required\n---\n本文';
    expect(skillMdFromContent(content, 'id1')).toContain('metadata:\n  project: required');
  });
});

describe('SKILL.md との変換', () => {
  it('読み込みは name をタイトルにし、SKILL.md の部分を変えない', () => {
    const content = skillContentFromSkillMd(`\uFEFF${SKILL_MD}`, 'SKILL');
    expect(content.split('\n')[0]).toBe('mail-digest');
    expect(skillMarkdownOf(content)).toBe(SKILL_MD);
  });

  it('name が無ければファイル名をタイトルにする', () => {
    expect(skillContentFromSkillMd('# 手順\n', 'morning')).toBe('morning\n# 手順\n');
  });

  it('name・description が揃っていれば、書き出しは読み込んだものと同じ', () => {
    expect(skillMdFromContent(`メールのまとめ\n${SKILL_MD}`, 'id1')).toBe(SKILL_MD);
  });

  it('frontmatter が無ければ補って書き出す', () => {
    const md = skillMdFromContent('Morning Prep\n# 手順\n予定を見る', 'id1');
    expect(md).toBe('---\nname: morning-prep\ndescription: Morning Prep\n---\n# 手順\n予定を見る');
  });

  it('欠けた項目だけ補い、ほかの項目は残す。空の項目は重ねない', () => {
    const md = skillMdFromContent('朝の準備\n---\nname:\nlicense: MIT\n---\n本文', 'abc');
    const front = yaml.load(md.split('---')[1]) as Record<string, unknown>;
    expect(front).toEqual({ name: 'skill-abc', description: '朝の準備', license: 'MIT' });
    expect(md.endsWith('---\n本文')).toBe(true);
  });

  it('frontmatter が誤っていれば補わずにそのまま書き出す', () => {
    expect(skillMdFromContent('t\n---\nname: [\n---\n本文', 'id1')).toBe('---\nname: [\n---\n本文');
  });

  it('name に使える形を作る', () => {
    expect(skillNameSlug('Mail Digest!', 'x')).toBe('mail-digest');
    expect(skillNameSlug('メールのまとめ', 'x1')).toBe('skill-x1');
  });
});
