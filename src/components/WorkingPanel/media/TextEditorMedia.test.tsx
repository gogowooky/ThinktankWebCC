// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const editorCapture = vi.hoisted(() => ({ props: null as Record<string, any> | null }));

vi.mock('@monaco-editor/react', () => ({
  default: (props: Record<string, any>) => {
    editorCapture.props = props;
    return <div data-testid="monaco" />;
  },
}));
vi.mock('./monacoSetup', () => ({}));

import { TTThink } from '../../../models/TTThink';
import { TextEditorMedia, hasUserEdits } from './TextEditorMedia';

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  editorCapture.props = null;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it('opens aiview text in Monaco without allowing edits or save callbacks', async () => {
  const think = new TTThink();
  think.ID = '2026-10-30-120000-aiview';
  think.ContentType = 'aiview';
  think.setContentSilent('AIまとめ\n# 結論');
  const onSave = vi.fn(async () => {});
  const onDirtyChange = vi.fn();
  const onTitleChange = vi.fn();

  await act(async () => root.render(
    <TextEditorMedia
      think={think}
      vault={{} as never}
      onSave={onSave}
      onDirtyChange={onDirtyChange}
      onTitleChange={onTitleChange}
    />,
  ));

  expect(editorCapture.props?.options).toMatchObject({ readOnly: true, domReadOnly: true });
  await act(async () => editorCapture.props?.onChange('書き換え'));
  expect(onDirtyChange).toHaveBeenLastCalledWith(false);
  expect(onSave).not.toHaveBeenCalled();
  expect(onTitleChange).not.toHaveBeenCalled();
});

it('自動保存は利用者が編集したときだけ。ほかの処理が本文を変えても、未編集のエディタの古い内容で上書きしない', () => {
  const loaded = '計画\n=\n# 状態\n進行中';
  const changedByHarness = '計画\n=\n# 状態\n完了';
  // 編集していない（読み込んだまま）→ 本文が外で変わっていても保存しない
  expect(hasUserEdits(loaded, loaded, changedByHarness)).toBe(false);
  // 利用者が編集した → 保存する
  expect(hasUserEdits(loaded + '\n追記', loaded, changedByHarness)).toBe(true);
  // 編集後の内容が本文と同じ → 保存不要
  expect(hasUserEdits(changedByHarness, loaded, changedByHarness)).toBe(false);
});
