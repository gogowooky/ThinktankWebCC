/**
 * SkillSettings.tsx
 * Working>Skill設定 の「Skill」項。skillファイル（AI に渡す手順書。docs/261207/skillファイル仕様.md）を
 * 新しく作る・SKILL.md を読み込む・SKILL.md に書き出す。
 */
import { useState } from 'react';
import { ChevronDown, ChevronRight, FileDown, FileInput, ScrollText } from 'lucide-react';
import type { WorkingSettingsContext } from './types';

type Props = Pick<WorkingSettingsContext, 'onCreateSkill' | 'onReadSkill' | 'onSaveSkill'>;

const ROW_STYLE = { display: 'flex', alignItems: 'center', marginBottom: '4px' } as const;
const LABEL_STYLE = { width: '28px', flexShrink: 0 } as const;

export function SkillSettings({ onCreateSkill, onReadSkill, onSaveSkill }: Props) {
  const [open, setOpen] = useState(true);
  return (
    <div className="working-setting-area__section">
      <div className="working-setting-area__section-header" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="working-setting-area__section-label" style={{ marginBottom: 0 }}>Skill</span>
      </div>
      {open && (
        <div className="working-setting-area__section-content">
          <div style={ROW_STYLE}>
            <span className="working-setting-area__color-label" style={LABEL_STYLE}>新規</span>
            <div className="working-setting-area__icon-row" style={{ flex: 1 }}>
              <button type="button" className="working-setting-area__icon-btn" onClick={onCreateSkill}
                aria-label="新規Skillファイルを作成" data-tip="新規Skillファイルを作成" data-tip-side="top-start">
                <ScrollText size={16} className="ws-icon" />
              </button>
              <button type="button" className="working-setting-area__icon-btn" onClick={onReadSkill}
                aria-label="SKILL.mdを読み込む" data-tip="SKILL.mdを読み込む（同じフォルダのほかのファイルは読み込まない）" data-tip-side="top-start">
                <FileInput size={16} className="ws-icon" />
              </button>
            </div>
          </div>
          <div style={ROW_STYLE}>
            <span className="working-setting-area__color-label" style={LABEL_STYLE}>保存</span>
            <div className="working-setting-area__icon-row" style={{ flex: 1 }}>
              <button type="button" className="working-setting-area__icon-btn" onClick={onSaveSkill}
                aria-label="表示中のSkillをSKILL.mdで保存" data-tip="表示中のSkillをSKILL.mdで保存" data-tip-side="top-start">
                <FileDown size={16} className="ws-icon" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
