/**
 * subPanelFocusActions.ts
 * サブパネルへのフォーカス、サブパネル内の部品間・設定セクション間のフォーカス移動のアクション。
 *
 *   FocusedPanel.SubPanel:Focus                … 今のサブパネルの主な部品へフォーカスする
 *   FocusedPanel.SubPanel.Component:Next/Prev  … サブパネル内の部品を順にたどる（循環）
 *   FocusedPanel.Config.Section:Next/Prev      … 設定画面のセクション見出しを移動する（循環）
 *   FocusedPanel.Config.Section:Toggle         … 今のセクションを開閉する
 *     セクションの無い画面では Allow を立て、同じキーの次の割り当て（Working* のペイン移動など）に譲る。
 *
 * 対象パネルはキーボードフォーカスのあるパネル（Thinktank.KeyFocused.Panel）、無ければ FocusedColumn。
 * 部品は React のローカル state 駆動でモデル層のカーソルを持たないため、実 DOM の要素を
 * document.activeElement をカーソルとして扱う（Think一覧のアイコン列の操作と同じ考え方）。
 *
 * registerFocusedPanelActions（views/TTFocusedPanelActions.ts）から登録順どおりに呼ばれる。
 */

import type { TTApplication } from '../TTApplication';
import type { TTActionItem } from '../TTAction';
import { TTActions } from '../TTActions';
import { readKeyFocus } from '../../utils/keyFocus';
import { SECTION_HEADER } from '../../hooks/usePanelSectionsSetAll';

/** 各パネルのサブパネルの中身を描く要素（WorkingSetting は Pane 側を含めない） */
const PANEL_AREAS: Record<string, string> = {
  Thinktank: '.thinktank-area',
  Seeds: '.seeds-area',
  WorkingSetting: '.working-setting-area',
  Harvest: '.harvest-area',
  ToolBar: '.ApplicationStatusBarArea',
};

/** サブパネルの部品。上から順ではなく、画面（DOM）の並び順にたどる */
const COMPONENT_SELECTOR = [
  '.menu-ribbon',
  '.unified-filter-text-input',
  '.tt-search-bar__types',
  '.seeds-search-bar__types',
  '.thoughts-list',
  '.monaco-editor',
  '.chat-composer__input',
].join(', ');

/** 部品が見つからないとき（設定画面など）にたどる入力系の要素 */
const CONTROL_SELECTOR = [
  'input:not([type="hidden"]):not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  'button:not(:disabled)',
  'a[href]',
].join(', ');

/** セクション見出し（各設定画面の ▼／▶ の見出しと <details> の summary） */
const SECTION_SELECTOR = `${SECTION_HEADER}, details > summary`;

/** SubPanel:Focus で最初に探す部品（サブパネル名ごと） */
const PRIMARY_TARGETS: Record<string, string[]> = {
  Filer: ['.thoughts-list', '.unified-filter-text-input'],
  Project: ['.monaco-editor', '.abstract-view'],
  AIView: ['.monaco-editor', '.ai-view'],
  AIChat: ['.chat-composer__input', '.ai-chat__consult', '.ai-chat'],
};

const isConfigSubPanel = (subPanel: string): boolean => /config$/i.test(subPanel);

/** 要素を、フォーカスを受け取る実体に置き換える（エディタは入力欄、ボタン群は先頭の押せるボタン） */
function focusTargetOf(el: HTMLElement): HTMLElement {
  if (el.matches('.monaco-editor')) {
    return el.querySelector<HTMLElement>('textarea.inputarea, textarea') ?? el;
  }
  if (el.matches('.menu-ribbon, .tt-search-bar__types, .seeds-search-bar__types')) {
    return el.querySelector<HTMLElement>('button:not(:disabled)') ?? el;
  }
  return el;
}

/** フォーカスを移す。フォーカスできない要素（見出しの div 等）には tabindex=-1 を付ける */
function focusElement(el: HTMLElement): void {
  const target = focusTargetOf(el);
  const focusable = target.matches(CONTROL_SELECTOR) || target.matches('summary') || target.hasAttribute('tabindex');
  if (!focusable) target.setAttribute('tabindex', '-1');
  target.focus();
  target.scrollIntoView?.({ block: 'nearest' });
}

/** 他の部品の中にある部品を除く（入れ子の部品は外側だけを1つの部品とする） */
function outermost(elements: HTMLElement[]): HTMLElement[] {
  return elements.filter(el => !elements.some(other => other !== el && other.contains(el)));
}

/** active が list のどの要素の中にあるか。無ければ、active より前にある最後の要素の位置（-1 は先頭より前） */
function positionOf(list: HTMLElement[], active: Element | null): { index: number; inside: boolean } {
  if (!active) return { index: -1, inside: false };
  const inside = list.findIndex(el => el === active || el.contains(active));
  if (inside >= 0) return { index: inside, inside: true };
  let before = -1;
  list.forEach((el, i) => {
    if (el.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING) before = i;
  });
  return { index: before, inside: false };
}

/** list の中で dir 方向の次の位置（循環）。どれの中にも無いときは active の前後から数える */
function stepIndex(list: HTMLElement[], active: Element | null, dir: 1 | -1): number {
  const { index, inside } = positionOf(list, active);
  if (dir > 0) return (index + 1) % list.length;
  if (inside) return (index - 1 + list.length) % list.length;
  // 要素の間にいるときの「前」は、直前の要素そのもの
  return index >= 0 ? index : list.length - 1;
}

export interface SubPanelTarget {
  panel: string;
  subPanel: string;
  area: HTMLElement | null;
}

/** キーボードフォーカスのあるパネル（無ければ FocusedColumn）と、そのサブパネルの中身の要素 */
export function resolveSubPanelTarget(app: TTApplication, column?: string): SubPanelTarget {
  const live = readKeyFocus();
  const panel = column ?? (live.Panel !== 'None' ? live.Panel : app.FocusedColumn);
  if (panel === 'Working') {
    const pane = document.activeElement?.closest<HTMLElement>('[data-key-panel="Working"]') ?? null;
    return { panel, subPanel: pane?.dataset.keySubpanel ?? 'None', area: pane };
  }
  const root = document.querySelector<HTMLElement>(`[data-key-panel="${panel}"]`);
  const subPanel = root?.dataset.keySubpanel ?? 'None';
  const selector = PANEL_AREAS[panel];
  const area = selector && subPanel !== 'None' ? document.querySelector<HTMLElement>(selector) : null;
  return { panel, subPanel, area };
}

function components(area: HTMLElement, subPanel: string): HTMLElement[] {
  const found = isConfigSubPanel(subPanel)
    ? []
    : outermost(Array.from(area.querySelectorAll<HTMLElement>(COMPONENT_SELECTOR)));
  return found.length > 0 ? found : Array.from(area.querySelectorAll<HTMLElement>(CONTROL_SELECTOR));
}

function sections(area: HTMLElement): HTMLElement[] {
  return Array.from(area.querySelectorAll<HTMLElement>(SECTION_SELECTOR));
}

/** サブパネルの主な部品（設定画面は最初のセクション見出し） */
function primaryTarget(area: HTMLElement, subPanel: string): HTMLElement | null {
  if (isConfigSubPanel(subPanel)) return sections(area)[0] ?? area.querySelector<HTMLElement>(CONTROL_SELECTOR);
  for (const selector of PRIMARY_TARGETS[subPanel] ?? []) {
    const el = area.querySelector<HTMLElement>(selector);
    if (el) return el;
  }
  return components(area, subPanel)[0] ?? null;
}

/** 別のアクションに任せ、その結果の表示文字列を返す */
function executeResult(actionId: string): string {
  const res = TTActions.Execute(actionId);
  return res instanceof Promise ? actionId : res.Result;
}

/** 今のサブパネルの主な部品へフォーカスする。結果の表示文字列を返す */
export function focusSubPanel(app: TTApplication, column?: string): string {
  const { panel, subPanel, area } = resolveSubPanelTarget(app, column);
  if (panel === 'Working') return executeResult('WorkingPanel.FocusedPane.PaneNumber:ReFocus');
  if (panel === 'ToolBar') return executeResult('ToolBar.CurrentMode.Text:Focus');
  if (!area) return subPanel === 'None' ? '[パネルが閉じている]' : '[サブパネルなし]';
  const target = primaryTarget(area, subPanel);
  if (!target) return '[フォーカス先なし]';
  focusElement(target);
  return `${panel}.${subPanel}`;
}

/**
 * モード（サブパネル）を切り替えた後、描画を待ってフォーカスを新しいサブパネルへ移す。
 * 各パネルが自分で入力欄へフォーカスを移した場合（Think一覧・設定）はそのままにする。
 */
export function focusSubPanelAfterModeChange(app: TTApplication, column: string): void {
  if (!PANEL_AREAS[column] || column === 'ToolBar') return;
  setTimeout(() => {
    const { area } = resolveSubPanelTarget(app, column);
    if (!area || area.contains(document.activeElement)) return;
    focusSubPanel(app, column);
  }, 120);
}

export function registerSubPanelFocusActions(app: TTApplication): void {
  TTActions.Register({
    ActionID: 'FocusedPanel.SubPanel:Focus',
    Description: 'フォーカスパネルのサブパネルの主な部品にフォーカスする',
    Completion: (item: TTActionItem) => {
      item.Result = focusSubPanel(app);
    },
  });

  for (const [suffix, dir] of [['Next', 1], ['Prev', -1]] as const) {
    TTActions.Register({
      ActionID: `FocusedPanel.SubPanel.Component:${suffix}`,
      Description: `フォーカスパネルのサブパネル内の${dir > 0 ? '次' : '前'}の部品にフォーカスする`,
      Completion: (item: TTActionItem) => {
        const { panel, subPanel, area } = resolveSubPanelTarget(app);
        if (!area) { item.Result = panel === 'Working' ? '[ペイン未フォーカス]' : '[サブパネルなし]'; return; }
        const list = components(area, subPanel);
        if (list.length === 0) { item.Result = '[部品なし]'; return; }
        const next = stepIndex(list, document.activeElement, dir);
        focusElement(list[next]);
        item.Result = `${panel}.${subPanel}（${next + 1}/${list.length}）`;
      },
    });

    TTActions.Register({
      ActionID: `FocusedPanel.Config.Section:${suffix}`,
      Description: `フォーカスパネルの設定画面で${dir > 0 ? '次' : '前'}のセクションの見出しにフォーカスする`,
      Completion: (item: TTActionItem) => {
        const { area } = resolveSubPanelTarget(app);
        const list = area ? sections(area) : [];
        // セクションの無い画面では同じキーの次の割り当て（Working* のペイン移動など）に譲る
        if (list.length === 0) { item.Result = '[セクションなし]'; item.Allow = true; return; }
        const next = stepIndex(list, document.activeElement, dir);
        focusElement(list[next]);
        item.Result = `${list[next].textContent?.trim() || 'セクション'}（${next + 1}/${list.length}）`;
      },
    });
  }

  TTActions.Register({
    ActionID: 'FocusedPanel.Config.Section:Toggle',
    Description: 'フォーカスパネルの設定画面で今のセクションを開閉する',
    Completion: (item: TTActionItem) => {
      const { area } = resolveSubPanelTarget(app);
      const list = area ? sections(area) : [];
      // 見出しにフォーカスがあればその見出し、セクションの中にいれば直前の見出し
      const { index } = positionOf(list, document.activeElement);
      if (index < 0) { item.Result = '[セクションなし]'; item.Allow = true; return; }
      const header = list[index];
      header.click();
      focusElement(header);
      item.Result = header.textContent?.trim() || 'セクション';
    },
  });
}
