/**
 * liteEditorStyles.ts
 * エディタの色・表示属性。値は本体と同じ docs/DefaultColor.md の既定（本体の useEditorSettings を
 * パネルの設定なしで呼んだときと同じ）から作り、CSS の注入も本体の TextEditorMedia と同じクラス名で行う。
 * 簡易版には色の設定画面が無い。Vault に「ThinktankColorBinding」メモがあれば、本体の ColorBinding.Load と同じく
 * その色を使う（store。liteColorBinding.ts）。
 */
import type { MediaProps } from '../../../components/WorkingPanel/media/types';
import { injectHighlightStyles } from '../../../components/WorkingPanel/media/texteditor/editorDecorations';
import {
  DEFAULT_MARKS, FOLDING_HEADER_STATUS_ID, colorStyleToCss, foldingHeaderStyleCss, injectInlineStyleCss, isUnset,
  linkStyleCss, pickColorStyle, pickIndexedStyles, pickInlineStyles, pickLinkStyles, pickMarkStyles, styleClass,
  type ColorStyle, type MarkKind, type MarkStyle,
} from '../../../utils/defaultColor';

export type LiteEditorSettings = NonNullable<MediaProps['editorSettings']> & { fontSize: number };

/** store は色のストア（StatusID → 色）。undefined なら docs/DefaultColor.md の既定 */
export function buildLiteEditorSettings(store?: Record<string, ColorStyle>): LiteEditorSettings {
  const textStyle = pickColorStyle('TextEditor.Text', store);
  const selectionStyle = pickColorStyle('TextEditor.Selection.Theme', store);
  const occurrenceStyle = pickColorStyle('TextEditor.Occurrence.Theme', store);
  const colorOr = (value: string, fallback: string) => (isUnset(value) ? fallback : value);
  return {
    lineNumbers: false,
    fontSize: 14,
    wordWrap: true,
    minimap: false,
    showFullWidthSpace: false,
    unicodeHighlight: false,
    bracketPairColorization: true,
    highlightWord: '',
    highlightStyles: pickIndexedStyles('Highlighter', store),
    background: colorOr(textStyle.BgColor, '#f5f5f5'),
    foreground: colorOr(textStyle.Color, '#1e1e1e'),
    selectionBackground: colorOr(selectionStyle.Color, '#cba8ff'),
    occurrenceBackground: colorOr(occurrenceStyle.Color, '#ccffdd'),
    headingStyles: pickIndexedStyles('Heading', store),
    commentStyles: pickMarkStyles('Comment', DEFAULT_MARKS.Comment, store),
    bulletStyles: pickMarkStyles('Bullet', DEFAULT_MARKS.Bullet, store),
    indentStyles: pickIndexedStyles('Indent', store),
    linkStyles: pickLinkStyles(store),
    inlineStyles: pickInlineStyles(store),
    foldingHeaderStyle: pickColorStyle(FOLDING_HEADER_STATUS_ID, store),
  };
}

function styleElement(id: string): HTMLStyleElement {
  let el = document.getElementById(id) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = id;
    document.head.appendChild(el);
  }
  return el;
}

function markStyleCss(kind: MarkKind, styles: readonly MarkStyle[]): string {
  return styles.map((s, index) => {
    const decls = colorStyleToCss(s.style);
    if (!decls) return '';
    const cls = styleClass(kind, index + 1);
    return `.${cls}, .${cls} * { ${decls} }`;
  }).filter(Boolean).join('\n');
}

/** 本体の TextEditorMedia と同じ id の <style> に書くので、同じクラス名の装飾がそのまま効く */
export function injectLiteEditorStyles(settings: LiteEditorSettings): void {
  styleElement('text-editor-custom-styles').textContent = settings.headingStyles.map((style, index) => {
    const decls = colorStyleToCss(style);
    return decls ? `.${styleClass('Heading', index + 1)} { ${decls} }` : '';
  }).filter(Boolean).join('\n');
  styleElement('text-editor-comment-styles').textContent = markStyleCss('Comment', settings.commentStyles ?? []);
  styleElement('text-editor-bullet-styles').textContent = markStyleCss('Bullet', settings.bulletStyles ?? []);
  styleElement('text-editor-indent-styles').textContent = (settings.indentStyles ?? []).map((style, index) => {
    const decls = colorStyleToCss(style);
    if (!decls) return '';
    const cls = styleClass('Indent', index + 1);
    return `.${cls}, .${cls} * { ${decls} }`;
  }).filter(Boolean).join('\n');
  styleElement('text-editor-link-styles').textContent = linkStyleCss(settings.linkStyles);
  styleElement('text-editor-folding-header-styles').textContent = foldingHeaderStyleCss(settings.foldingHeaderStyle);
  injectHighlightStyles(settings);
  injectInlineStyleCss(settings.inlineStyles);
}
