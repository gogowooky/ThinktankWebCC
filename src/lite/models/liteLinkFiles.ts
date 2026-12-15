/**
 * liteLinkFiles.ts
 * linkファイル（links 種別の Think）を探す・作る。本体の TTVault.GetOrCreateLinksThink と同じく、
 * 同じリンク先（shared/linkTarget.ts の linkTargetKey で比べる）の linkファイルがあればそれを使い、無ければ作る。
 * 本体と違い、リンク先のタイトルを GAS に問い合わせない（簡易版は外部と連携しない）。
 */
import { linkTargetKey, linkTargetOfLinkContent } from '../../../shared/linkTarget';
import {
  baseNameOf, captionOfLinkFile, createLinkFile, formatLinkTag, formatLinkTagWithCaption, isLocalPathTarget,
  linkTagOfFile, linkTagOfTarget, parseLinkFile, serializeLinkFile, type LinkFile, type LinkSource,
} from '../../utils/linkFormat';
import type { LiteHost } from '../host/hostTypes';
import type { LiteThinkMeta, LiteVault } from './LiteVault';

export interface LinkThinkResult {
  id: string;
  file: LinkFile | null;
  created: boolean;
}

/**
 * 本文に照合の語を含む linkファイルだけを読んで比べる（全部の linkファイルを読まないため）。
 * パスは区切りや大文字小文字が違っても同じ先とみなすので、語はファイル名の部分にする。
 */
function searchTermOf(target: string): string {
  const t = target.trim();
  return isLocalPathTarget(t) ? baseNameOf(t.replace(/^"|"$/g, '').replace(/[\\/]+$/, '')) : t;
}

export async function findLinkThink(
  host: LiteHost, vault: LiteVault, metas: readonly LiteThinkMeta[], target: string,
): Promise<{ id: string; content: string } | null> {
  const key = linkTargetKey(target);
  if (!key) return null;
  const linkIds = new Set(metas.filter((m) => m.category === 'links').map((m) => m.id));
  if (linkIds.size === 0) return null;
  const term = searchTermOf(target);
  const candidates = term
    ? Object.keys(await host.searchBodies([term])).filter((id) => linkIds.has(id))
    : [...linkIds];
  for (const id of candidates) {
    const doc = await vault.load(id);
    if (doc && linkTargetKey(linkTargetOfLinkContent(doc.content)) === key) return { id, content: doc.content };
  }
  return null;
}

export async function getOrCreateLinkThink(
  host: LiteHost, vault: LiteVault, metas: readonly LiteThinkMeta[], source: LinkSource, pcName: string,
): Promise<LinkThinkResult> {
  const existing = await findLinkThink(host, vault, metas, source.target);
  if (existing) return { id: existing.id, file: parseLinkFile(existing.content), created: false };
  const file = createLinkFile(source, pcName);
  const content = serializeLinkFile(file);
  const nl = content.indexOf('\n');
  const id = await vault.create(new Set(metas.map((m) => m.id)), content.slice(0, nl), 'links', {
    body: content.slice(nl + 1),
    metadata: { linkTarget: source.target },
  });
  return { id, file, created: true };
}

/** 本体の cursorContentHelpers.linkTagForSource と同じ形の参照タグ（Caption 付き） */
export function linkTagOfResult(result: LinkThinkResult, source: LinkSource): string {
  return result.file
    ? formatLinkTagWithCaption(linkTagOfFile(result.file), result.id, captionOfLinkFile(result.file))
    : formatLinkTag(linkTagOfTarget(source.target, source.isDirectory), result.id);
}
