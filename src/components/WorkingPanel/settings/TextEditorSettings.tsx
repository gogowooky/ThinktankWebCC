import { useState } from 'react';
import { UNAVAILABLE_ACTIONS } from '../../../views/unavailableActions';
import { ChevronDown, ChevronRight, File, FileText, FileClock, DatabaseBackup, Save, Mic, MicOff, Eraser, FilePen, FileX, FileInput } from 'lucide-react';
import { TTShortcutManager } from '../../../views/TTShortcutManager';
import { isUnset, parseAttrs, styleStatusId } from '../../../utils/defaultColor';
import type { WorkingSettingsContext } from './types';
import { SkillSettings } from './SkillSettings';
import { TEXT_EDITOR_BASE_COLORS, TEXT_EDITOR_EMPHASIS_ROWS, TEXT_EDITOR_TAG_COLORS, ColorStyleRow, EmphasisStyleRow, MarkStyleRows } from './ColorSettings';
const FULL_WIDTH_DIGITS = ['１', '２', '３', '４', '５', '６'];

const BINDING_ROWS: { label: string; memo: string; actionPrefix: string; }[] = [
  { label: 'キー設定', memo: 'ThinktankKeyBinding', actionPrefix: 'TextEditor.KeyBinding' },
  { label: '色設定', memo: 'ThinktankColorBinding', actionPrefix: 'TextEditor.ColorBinding' },
  { label: 'タグ設定', memo: 'ThinktankSearchTag', actionPrefix: 'TextEditor.SearchTag' },
];

type Props = Pick<WorkingSettingsContext,
  'panel'
  | 'onCreateMemo'
  | 'onReadMemo'
  | 'onSaveMemo'
  | 'onCreateSkill'
  | 'onReadSkill'
  | 'onSaveSkill'
  | 'firstTexteditorRef'
  | 'isDisplaySettingsOpen'
  | 'setIsDisplaySettingsOpen'
  | 'isEmphasisSettingsOpen'
  | 'setIsEmphasisSettingsOpen'
  | 'isColorSettingsOpen'
  | 'setIsColorSettingsOpen'
  | 'isCommentColorOpen'
  | 'setIsCommentColorOpen'
  | 'isBulletColorOpen'
  | 'setIsBulletColorOpen'
  | 'isSectionColorOpen'
  | 'setIsSectionColorOpen'
  | 'isHighlightColorOpen'
  | 'setIsHighlightColorOpen'
  | 'isMemoSettingsOpen'
  | 'setIsMemoSettingsOpen'
  | 'isEditSettingsOpen'
  | 'setIsEditSettingsOpen'
  | 'isKeySettingsOpen'
  | 'setIsKeySettingsOpen'
  | 'voiceSupported'
  | 'isVoiceListening'
  | 'voiceError'
  | 'handleVoiceMicOn'
  | 'handleVoiceMicOff'
  | 'handleVoiceEraser'
>;

export function TextEditorSettings({
  panel,
  onCreateMemo,
  onReadMemo,
  onSaveMemo,
  onCreateSkill,
  onReadSkill,
  onSaveSkill,
  firstTexteditorRef,
  isDisplaySettingsOpen,
  setIsDisplaySettingsOpen,
  isEmphasisSettingsOpen,
  setIsEmphasisSettingsOpen,
  isColorSettingsOpen,
  setIsColorSettingsOpen,
  isCommentColorOpen,
  setIsCommentColorOpen,
  isBulletColorOpen,
  setIsBulletColorOpen,
  isSectionColorOpen,
  setIsSectionColorOpen,
  isHighlightColorOpen,
  setIsHighlightColorOpen,
  isMemoSettingsOpen,
  setIsMemoSettingsOpen,
  isEditSettingsOpen,
  setIsEditSettingsOpen,
  isKeySettingsOpen,
  setIsKeySettingsOpen,
  voiceSupported,
  isVoiceListening,
  voiceError,
  handleVoiceMicOn,
  handleVoiceMicOff,
  handleVoiceEraser,
}: Props) {
  const [isIndentColorOpen, setIsIndentColorOpen] = useState(false);
  return (<>
    {/* メモ操作 */}
    <div className="working-setting-area__section">
      <div
        className="working-setting-area__section-header"
        onClick={() => setIsMemoSettingsOpen(!isMemoSettingsOpen)}
      >
        {isMemoSettingsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>メモ</span>
      </div>

      {isMemoSettingsOpen && (
        <div className="working-setting-area__section-content">
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: '4px' }}>
            <span className="working-setting-area__color-label" style={{ width: '28px', flexShrink: 0 }}>新規</span>
            <div className="working-setting-area__icon-row" style={{ flex: 1 }}>
              <button
                ref={firstTexteditorRef}
                className="working-setting-area__icon-btn"
                onClick={onCreateMemo}
                data-tip="新規メモファイルを作成"
                data-tip-side="top-start"
              >
                <File size={16} className="ws-icon" />
              </button>
              <button className="working-setting-area__icon-btn"
                onClick={onReadMemo}
                data-tip="テキスト・HTMLファイルを読み込む"
                aria-label="テキスト・HTMLファイルを読み込む"
                data-tip-side="top-start"
              >
                <FileText size={16} className="ws-icon" />
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: '4px' }}>
            <span className="working-setting-area__color-label" style={{ width: '28px', flexShrink: 0 }}>保存</span>
            <div className="working-setting-area__icon-row" style={{ flex: 1 }}>
              <button
                className="working-setting-area__icon-btn"
                onClick={onSaveMemo}
                data-tip="表示中のメモ・HTML資料をファイルで保存"
                data-tip-side="top-start"
              >
                <Save size={16} className="ws-icon" />
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <span className="working-setting-area__color-label" style={{ width: '28px', flexShrink: 0 }}>巻戻</span>
            <div className="working-setting-area__icon-row" style={{ flex: 1 }}>
              <button
                className="working-setting-area__icon-btn"
                disabled
                title={UNAVAILABLE_ACTIONS.rollbackThink.UnavailableReason}
                data-tip={UNAVAILABLE_ACTIONS.rollbackThink.UnavailableReason}
                data-tip-side="top-start"
              >
                <FileClock size={16} className="ws-icon" />
              </button>
              <button
                className="working-setting-area__icon-btn"
                disabled
                title={UNAVAILABLE_ACTIONS.rollbackAll.UnavailableReason}
                data-tip={UNAVAILABLE_ACTIONS.rollbackAll.UnavailableReason}
                data-tip-side="top-start"
              >
                <DatabaseBackup size={16} className="ws-icon" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    <div className="working-setting-area__divider" />
    <SkillSettings onCreateSkill={onCreateSkill} onReadSkill={onReadSkill} onSaveSkill={onSaveSkill} />
    <div className="working-setting-area__divider" />

    {/* 編集 */}
    <div className="working-setting-area__section">
      <div
        className="working-setting-area__section-header"
        onClick={() => setIsEditSettingsOpen(!isEditSettingsOpen)}
      >
        {isEditSettingsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>編集</span>
      </div>

      {isEditSettingsOpen && (
        <div className="working-setting-area__section-content">
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <span className="working-setting-area__color-label" style={{ width: '56px', flexShrink: 0 }}>音声入力</span>
            <div className="working-setting-area__icon-row" style={{ flex: 1 }}>
              <button
                className={`working-setting-area__icon-btn${isVoiceListening ? ' working-setting-area__icon-btn--active' : ''}`}
                onClick={handleVoiceMicOn}
                disabled={!voiceSupported}
                data-tip={voiceSupported ? '音声入力をONにする' : 'このブラウザは音声入力に対応していません'}
                data-tip-side="top-start"
              >
                <Mic size={16} className="ws-icon" />
              </button>
              <button
                className="working-setting-area__icon-btn"
                onClick={handleVoiceMicOff}
                disabled={!voiceSupported}
                data-tip="音声入力をOFFにする"
                data-tip-side="top-start"
              >
                <MicOff size={16} className="ws-icon" />
              </button>
              <button
                className="working-setting-area__icon-btn"
                onClick={handleVoiceEraser}
                disabled={!voiceSupported}
                data-tip="音声入力したテキストを取り消す"
                data-tip-side="top-start"
              >
                <Eraser size={16} className="ws-icon" />
              </button>
            </div>
          </div>
          {voiceError && (
            <div style={{
              fontSize: 'calc(10px * var(--tt-font-scale, 1))',
              color: 'var(--text-error)',
              marginTop: '4px',
              lineHeight: 1.4,
            }}>
              {voiceError}
            </div>
          )}
        </div>
      )}
    </div>
    <div className="working-setting-area__divider" />

    {/* 設定 */}
    <div className="working-setting-area__section">
      <div
        className="working-setting-area__section-header"
        onClick={() => setIsKeySettingsOpen(!isKeySettingsOpen)}
      >
        {isKeySettingsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>設定</span>
      </div>

      {isKeySettingsOpen && (
        <div className="working-setting-area__section-content">
          {BINDING_ROWS.map(({ label, memo, actionPrefix }) => (
            <div key={actionPrefix} style={{ display: 'flex', alignItems: 'center' }}>
              <span className="working-setting-area__color-label" style={{ width: '56px', flexShrink: 0 }}>{label}</span>
              <div className="working-setting-area__icon-row" style={{ flex: 1 }}>
                <button
                  className="working-setting-area__icon-btn"
                  onClick={() => TTShortcutManager.instance.executeActionDirect(`${actionPrefix}.Load`)}
                  data-tip={`${memo}から読み取る`}
                  data-tip-side="top-start"
                >
                  <FilePen size={16} className="ws-icon" />
                </button>
                <button
                  className="working-setting-area__icon-btn"
                  onClick={() => TTShortcutManager.instance.executeActionDirect(`${actionPrefix}.Reset`)}
                  data-tip={`${label}をdefaultに戻す`}
                  data-tip-side="top-start"
                >
                  <FileX size={16} className="ws-icon" />
                </button>
                <button
                  className="working-setting-area__icon-btn"
                  onClick={() => TTShortcutManager.instance.executeActionDirect(`${actionPrefix}.Save`)}
                  data-tip={`${memo}に書き戻す`}
                  data-tip-side="top-start"
                >
                  <FileInput size={16} className="ws-icon" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
    <div className="working-setting-area__divider" />

    <div className="working-setting-area__section">
      <div
        className="working-setting-area__section-header"
        onClick={() => setIsDisplaySettingsOpen(!isDisplaySettingsOpen)}
      >
        {isDisplaySettingsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>表示設定</span>
      </div>

      {isDisplaySettingsOpen && (
        <div className="working-setting-area__section-content">
          <label className="working-setting-area__checkbox-label">
            <input
              type="checkbox"
              checked={panel.TextEditor.LineNumbers.IsVisible}
              onChange={e => panel.SetTextEditorLineNumbersVisible(e.target.checked)}
            />
            <span className="working-setting-area__checkbox-text">行番号</span>
          </label>

          <label className="working-setting-area__checkbox-label">
            <input
              type="checkbox"
              checked={panel.TextEditor.WordWrap.IsVisible}
              onChange={e => panel.SetTextEditorWordWrapVisible(e.target.checked)}
            />
            <span className="working-setting-area__checkbox-text">Wordwrap</span>
          </label>

          <label className="working-setting-area__checkbox-label">
            <input
              type="checkbox"
              checked={panel.TextEditor.Minimap.IsVisible}
              onChange={e => panel.SetTextEditorMinimapVisible(e.target.checked)}
            />
            <span className="working-setting-area__checkbox-text">ミニマップ</span>
          </label>

          <label className="working-setting-area__checkbox-label">
            <input
              type="checkbox"
              checked={panel.TextEditor.FullWidthSpace.IsVisible}
              onChange={e => panel.SetTextEditorFullWidthSpaceVisible(e.target.checked)}
            />
            <span className="working-setting-area__checkbox-text">全角スペース</span>
          </label>

          <label className="working-setting-area__checkbox-label">
            <input
              type="checkbox"
              checked={panel.TextEditor.UnicodeHighlight.IsVisible}
              onChange={e => panel.SetTextEditorUnicodeHighlightVisible(e.target.checked)}
            />
            <span className="working-setting-area__checkbox-text">特殊文字警告</span>
          </label>

          <label className="working-setting-area__checkbox-label">
            <input
              type="checkbox"
              checked={panel.TextEditor.BracketPairColorization.IsVisible}
              onChange={e => panel.SetTextEditorBracketPairColorizationVisible(e.target.checked)}
            />
            <span className="working-setting-area__checkbox-text">括弧対応</span>
          </label>
        </div>
      )}
    </div>
    <div className="working-setting-area__divider" />

    {/* 強調（**太字** __下線__ ~~打消~~ *斜体* の文字Attribute。docs/DefaultColor.md の TextEditor.Bold 等）*/}
    <div className="working-setting-area__section">
      <div
        className="working-setting-area__section-header"
        onClick={() => setIsEmphasisSettingsOpen(!isEmphasisSettingsOpen)}
      >
        {isEmphasisSettingsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>強調</span>
      </div>
      {isEmphasisSettingsOpen && (
        <div className="working-setting-area__section-content">
          {TEXT_EDITOR_EMPHASIS_ROWS.map(({ statusId, label, marker }) => (
            <EmphasisStyleRow key={statusId} panel={panel} statusId={statusId} label={label} marker={marker} />
          ))}
        </div>
      )}
    </div>
    <div className="working-setting-area__divider" />

    <div className="working-setting-area__section">
      <div
        className="working-setting-area__section-header"
        onClick={() => setIsColorSettingsOpen(!isColorSettingsOpen)}
      >
        {isColorSettingsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>文字色</span>
      </div>

      {isColorSettingsOpen && (
        <div className="working-setting-area__section-content">
          {/* エディタの基本色。docs/DefaultColor.md の各StatusIDを直接編集する（Attrs は扱わない）*/}
          {TEXT_EDITOR_BASE_COLORS.map((row, rowIndex) => (
            <div key={rowIndex} className="working-setting-area__color-row">
              {row.map(({ statusId, label, pickers }, cellIndex) => {
                const style = panel.GetColorStatus(statusId);
                return (
                  <div key={statusId} className="working-setting-area__color-cell">
                    <span className={`working-setting-area__color-label${cellIndex === 0 ? ' working-setting-area__swatch-label' : ''}`}>{label}</span>
                    {pickers.map(({ prop, tip, fallback }) => (
                      <input
                        key={prop}
                        type="color"
                        className="working-setting-area__color-picker"
                        value={isUnset(style[prop]) ? fallback : style[prop].slice(0, 7)}
                        onChange={e => panel.SetColorStatus(statusId, prop, e.target.value)}
                        data-tip={tip}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          ))}

          {/* TextEditor.CurrentEditor.DoOnCursorPos が認識する Url / File / Tag */}
          {TEXT_EDITOR_TAG_COLORS.map(({ statusId, label }) => (
            <ColorStyleRow key={statusId} panel={panel} statusId={statusId} label={label} />
          ))}
        </div>
      )}
    </div>
    <div className="working-setting-area__divider" />

    {/* コメント色（TextEditor.Comment.Marks の各記号 → Comment.StyleN）*/}
    <div className="working-setting-area__section">
      <div
        className="working-setting-area__section-header"
        onClick={() => setIsCommentColorOpen(!isCommentColorOpen)}
      >
        {isCommentColorOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>コメント色</span>
      </div>
      {isCommentColorOpen && (
        <div className="working-setting-area__section-content">
          <MarkStyleRows panel={panel} kind="Comment" />
        </div>
      )}
    </div>
    <div className="working-setting-area__divider" />

    {/* 項目色（TextEditor.Bullet.Marks の各記号 → Bullet.StyleN）*/}
    <div className="working-setting-area__section">
      <div
        className="working-setting-area__section-header"
        onClick={() => setIsBulletColorOpen(!isBulletColorOpen)}
      >
        {isBulletColorOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>項目色</span>
      </div>
      {isBulletColorOpen && (
        <div className="working-setting-area__section-content">
          <MarkStyleRows panel={panel} kind="Bullet" />
        </div>
      )}
    </div>
    <div className="working-setting-area__divider" />

    {/* セクション（見出し）色設定 */}
    <div className="working-setting-area__section">
      <div
        className="working-setting-area__section-header"
        onClick={() => setIsSectionColorOpen(!isSectionColorOpen)}
      >
        {isSectionColorOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>セクション色</span>
      </div>

      {isSectionColorOpen && (
        <div className="working-setting-area__section-content">
          {FULL_WIDTH_DIGITS.map((fw, index) => (
            <ColorStyleRow
              key={fw}
              panel={panel}
              statusId={styleStatusId('Heading', index + 1)}
              label={`セクション${fw}`}
              swatchLabel={false}
            />
          ))}
        </div>
      )}
    </div>
    <div className="working-setting-area__divider" />

    {/* 字下げ色設定（行頭の TAB の数 → Indent.StyleN）*/}
    <div className="working-setting-area__section">
      <div
        className="working-setting-area__section-header"
        onClick={() => setIsIndentColorOpen(!isIndentColorOpen)}
      >
        {isIndentColorOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>字下げ色</span>
      </div>

      {isIndentColorOpen && (
        <div className="working-setting-area__section-content">
          {FULL_WIDTH_DIGITS.map((fw, index) => (
            <ColorStyleRow
              key={fw}
              panel={panel}
              statusId={styleStatusId('Indent', index + 1)}
              label={index === FULL_WIDTH_DIGITS.length - 1 ? `TAB${fw}以上` : `TAB${fw}`}
              swatchLabel={false}
            />
          ))}
        </div>
      )}
    </div>
    <div className="working-setting-area__divider" />

    {/* ハイライトグループ色設定 */}
    <div className="working-setting-area__section">
      <div
        className="working-setting-area__section-header"
        onClick={() => setIsHighlightColorOpen(!isHighlightColorOpen)}
      >
        {isHighlightColorOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>ハイライト色</span>
      </div>

      {isHighlightColorOpen && (
        <div className="working-setting-area__section-content">
          {[1, 2, 3, 4, 5, 6].map(group => {
            const statusId = styleStatusId('Highlighter', group);
            const style = panel.GetColorStatus(statusId);
            const fw = FULL_WIDTH_DIGITS[group - 1];
            const attrs = parseAttrs(style.Attrs);
            const hasBg = !isUnset(style.BgColor);
            const hasFg = !isUnset(style.Color);
            return (
              <div key={group} className="working-setting-area__color-row" style={{ gap: '4px' }}>
                <span className="working-setting-area__color-label" style={{ minWidth: '50px' }}>グループ{fw}</span>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}>
                  <label className="working-setting-area__small-checkbox">
                    <input
                      type="checkbox"
                      checked={hasBg}
                      onChange={e => panel.SetColorStatus(statusId, 'BgColor', e.target.checked ? '#ffffff' : 'undefined')}
                    />
                    BG
                  </label>
                  {hasBg && (
                    <input
                      type="color"
                      className="working-setting-area__color-picker"
                      value={style.BgColor.slice(0, 7)}
                      onChange={e => panel.SetColorStatus(statusId, 'BgColor', e.target.value)}
                      data-tip={`グループ${fw}の背景色`}
                    />
                  )}

                  <label className="working-setting-area__small-checkbox">
                    <input
                      type="checkbox"
                      checked={hasFg}
                      onChange={e => panel.SetColorStatus(statusId, 'Color', e.target.checked ? '#000000' : 'undefined')}
                    />
                    FG
                  </label>
                  {hasFg && (
                    <input
                      type="color"
                      className="working-setting-area__color-picker"
                      value={style.Color.slice(0, 7)}
                      onChange={e => panel.SetColorStatus(statusId, 'Color', e.target.value)}
                      data-tip={`グループ${fw}の文字色`}
                    />
                  )}

                  <label className="working-setting-area__small-checkbox">
                    <input
                      type="checkbox"
                      checked={attrs.has('bold')}
                      onChange={e => panel.ToggleColorStatusAttr(statusId, 'bold', e.target.checked)}
                    />
                    B
                  </label>
                  <label className="working-setting-area__small-checkbox">
                    <input
                      type="checkbox"
                      checked={attrs.has('underline')}
                      onChange={e => panel.ToggleColorStatusAttr(statusId, 'underline', e.target.checked)}
                    />
                    U
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  </>);
}
