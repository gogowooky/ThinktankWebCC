/**
 * WorkingArea.tsx
 * 個別 WorkingArea コンポーネント（Ribbon + メディアコンテンツ）。
 *
 * - vault.GetThink(area.ResourceID) で対象 Think を取得
 * - area.MediaType に応じて適切なメディアコンポーネントを描画
 * - TextEditorMedia の dirty 状態を WorkingMenuRibbon の ● 表示に連携
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import type { TTWorkingArea } from '../../views/TTWorkingArea';
import type { TTVault } from '../../models/TTVault';
import { isReadOnlyContentType, type MediaType } from '../../types';
import type { AiModelSelection } from '../../services/aiModels';
import { useAppUpdate } from '../../hooks/useAppUpdate';
import { useHighlight } from '../../contexts/HighlightContext';
import { WorkingMenuRibbon, extractLinkDrop, shouldAllowLocalDrop, type LinkDrop } from './WorkingMenuRibbon';
import { TextEditorMedia } from './media/LazyTextEditorMedia';
import { useEditorSettings } from './media/useEditorSettings';
import { getPcName } from '../../utils/pcName';
import { readColHeader, tableContentWithBodyHeader } from '../../utils/tableFormat';
import { reportSaveError } from '../../utils/saveError';
import { StorageManager } from '../../services/storage/StorageManager';
import { thinkVersionsAvailable } from '../../services/thinkVersions';
import { ThinkVersionsDialog } from '../AiPanels/AiWorkVersionsDialog';
import { SkillRunButton } from './SkillRunButton';
import { TTApplication } from '../../views/TTApplication';
import type { TextEditorMediaRef } from './media/TextEditorMedia';
import { MarkdownMedia }   from './media/MarkdownMedia';
import type { MarkdownMediaRef }   from './media/MarkdownMedia';
import { DataGridMedia }   from './media/DataGridMedia';
import type { DataGridMediaRef }   from './media/DataGridMedia';
import { CardMedia }       from './media/CardMedia';
import type { CardMediaRef }       from './media/CardMedia';
import { GraphMedia }      from './media/GraphMedia';
import type { GraphMediaRef }      from './media/GraphMedia';
import { ChatMedia }       from './media/ChatMedia';
import type { ChatMediaRef }       from './media/ChatMedia';

import { HtmlMedia, type HtmlMediaRef } from './media/HtmlMedia';
import { LinkTargetMedia, type LinkTargetMediaRef } from './media/LinkTargetMedia';

type AnyMediaRef = HtmlMediaRef | LinkTargetMediaRef |TextEditorMediaRef | MarkdownMediaRef | DataGridMediaRef | CardMediaRef | GraphMediaRef | ChatMediaRef;
import { TTUIStateManager } from '../../views/TTUIStateManager';
import { TTShortcutManager } from '../../views/TTShortcutManager';
import { TTActions } from '../../views/TTActions';
import './WorkingArea.css';

interface Props {
  area:              TTWorkingArea;
  vault:             TTVault;
  /** Workingで新規作成したThinkを追加する Seeds の設定Project */
  seedsProjectId?:   string;
  isFocused:         boolean;
  isDragging:        boolean;
  isDropTarget:      boolean;
  isExternalDrag:    boolean;
  onFocus:           () => void;
  onDragStart:       (e: React.MouseEvent, areaId: string) => void;
  onDragEnter:       (areaId: string) => void;
  onDragLeave:       () => void;
  onMediaTypeChange: (areaId: string, type: MediaType, rawYaml?: boolean) => void;
  onClose:           (areaId: string) => void;
}

export function WorkingArea({
  area, vault, seedsProjectId, isFocused, isDragging, isDropTarget, isExternalDrag,
  onFocus, onDragStart, onDragEnter, onDragLeave, onMediaTypeChange, onClose,
}: Props) {
  const [isDirty,         setIsDirty]         = useState(false);
  const [showVersions,    setShowVersions]    = useState(false);
  const [loadedResourceId, setLoadedResourceId] = useState<string | null>(null);
  const autoSaveRef = useRef<(() => void | Promise<unknown>) | null>(null);
  const mediaRef = useRef<AnyMediaRef | null>(null);
  const contentReady = loadedResourceId === area.ResourceID;

  const panel = area._parent as import('../../views/TTWorkingPanel').TTWorkingPanel;

  useEffect(() => {
    area.IsDirty = isDirty;
  }, [area, isDirty]);

  useEffect(() => {
    setIsDirty(false);

    // 読み込み中に別Thinkが開かれた場合、遅れて完了したロードで
    // 「読み込み済み」にしてしまわないよう、この実行が担当するIDを固定する
    const targetId = area.ResourceID;
    let cancelled = false;

    const loadAndRestore = async () => {
      const t = vault.GetThink(targetId);
      if (!t) {
        if (!vault.IsLoaded) {
          const updateKey = `WorkingArea-load-${area.ID}`;
          vault.AddOnUpdate(updateKey, () => {
            if (vault.IsLoaded) {
              vault.RemoveOnUpdate(updateKey);
              void loadAndRestore();
            }
          });
        } else if (!cancelled) {
          setLoadedResourceId(targetId);
        }
        return;
      }

      if (t.IsMetaOnly) {
        await t.LoadContent();
      }
      if (cancelled) return;
      setLoadedResourceId(targetId);

      // ハイライト文字の復元
      if (t.Metadata?.highlightWord !== undefined) {
        panel.SetHighlightWord(t.Metadata.highlightWord);
      }
    };

    void loadAndRestore();

    return () => {
      cancelled = true;
      vault.RemoveOnUpdate(`WorkingArea-load-${area.ID}`);
    };
  }, [area.ResourceID, vault, panel]);

  // ハイライト文字が変更されたら、フォーカスされているペインの think.Metadata に同期する
  useEffect(() => {
    if (isFocused && area.ResourceID) {
      const t = vault.GetThink(area.ResourceID);
      if (t && !isReadOnlyContentType(t.ContentType)) {
        if (!t.Metadata || typeof t.Metadata !== 'object') t.Metadata = {};
        if (t.Metadata.highlightWord !== panel.HighlightWord) {
          t.Metadata.highlightWord = panel.HighlightWord;
        }
      }
    }
  }, [panel.HighlightWord, isFocused, area.ResourceID, vault]);

  // Ctrl+S での強制保存を WorkingArea 全体でハンドリング
  useEffect(() => {
    const handleGlobalSave = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        const currentThink = vault.GetThink(area.ResourceID);
        if (currentThink) {
          e.preventDefault();
          if (isReadOnlyContentType(currentThink.ContentType)) return;
          // 本文・メタデータを保存（楽観ロックの照合を通す。衝突は reportSaveError が再送出）
          currentThink.SaveContent().then(() => {
            setIsDirty(false);
          }).catch(err => {
            reportSaveError('[WorkingArea] Global Ctrl+S save failed:', err);
          });
        }
      }
    };
    window.addEventListener('keydown', handleGlobalSave);
    return () => window.removeEventListener('keydown', handleGlobalSave);
  }, [vault, area.ResourceID]);

  // タイトルへの URL/path D&D → links Think を表示（同じリンク先のものがあればそれを使う）
  const handleUrlDrop = useCallback(async (link: LinkDrop) => {
    try {
      const { think } = await vault.GetOrCreateLinksThink(
        { target: link.url, title: link.title, pageTitle: link.pageTitle, isDirectory: link.isDirectory },
        await getPcName(), seedsProjectId);
      area.OpenThink(think.ID, 'texteditor', think.Name);
    } catch (err) {
      // ドロップ元のイベントはもう終わっているため、ここで拾わないと失敗が無言で消える
      console.error('[WorkingArea] linkファイルの作成に失敗しました:', link.url, err);
    }
  }, [vault, area, seedsProjectId]);

  // コンテンツ領域への URL/path D&D（links ペインのみ）。linkファイルは1件1ファイルなので
  // 追記せず、タイトルへのドロップと同じく新しい linkファイルに差し替える。
  const [isContentLinkDrop, setIsContentLinkDrop] = useState(false);

  // キャプチャフェーズで処理: links ペイン上の URL/path ドロップを Monaco より先に捕捉する
  const handleContentDragOver = useCallback((e: React.DragEvent) => {
    if (area.MediaType === 'texteditor') return;
    const current = vault.GetThink(area.ResourceID);
    if (current?.ContentType !== 'links') return;
    const types = e.dataTransfer.types;
    if (!types.includes('text/uri-list') && !types.includes('Files') && !types.includes('text/plain')) return;
    e.preventDefault();
    e.stopPropagation(); // Monaco に渡さない
    e.dataTransfer.dropEffect = 'copy';
    setIsContentLinkDrop(true);
  }, [vault, area.ResourceID, area.MediaType]);

  const handleContentDragLeave = useCallback((e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsContentLinkDrop(false);
  }, []);

  const handleContentDrop = useCallback(async (e: React.DragEvent) => {
    if (area.MediaType === 'texteditor') return;
    const current = vault.GetThink(area.ResourceID);
    if (current?.ContentType !== 'links') return;
    const link = extractLinkDrop(e);
    if (!link || !shouldAllowLocalDrop(e)) return;
    e.preventDefault();
    e.stopPropagation(); // TextEditorMedia / Monaco に渡さない
    setIsContentLinkDrop(false);
    await handleUrlDrop(link);
  }, [vault, area.ResourceID, area.MediaType, handleUrlDrop]);

  // タイトルへのThinkドロップ: Alt修飾の有無で Load（Pane差し替え）/ Insert（タグ挿入）を
  // 振り分ける。疑似キー ThinkFileDrag の解決・実行は TTShortcutManager + TTActions
  // （WorkingPanel.DroppedFile.ID:Load / WorkingPanel.DroppedFile.ID:Insert、docs/DefaultShortcut.md参照）
  // に委ねる。Insert時はこのペインのエディタを対象にするため、実行前に activeEditor を
  // このペインのエディタへ同期する（editorがないメディア種別ではInsertは無効）。
  const handleThinkFileDrop = useCallback((thinkId: string, e: React.DragEvent) => {
    const actionId = TTShortcutManager.instance.resolveDragAction('ThinkFileDrag', e.nativeEvent);
    if (!actionId) return;
    if (actionId === 'WorkingPanel.DroppedFile.ID:Insert') {
      if (isReadOnlyContentType(vault.GetThink(area.ResourceID)?.ContentType)) return;
      const ref = mediaRef.current;
      const editor = ref && 'getEditor' in ref ? ref.getEditor() : null;
      if (!editor) return;
      TTShortcutManager.instance.setActiveEditor(editor);
      TTShortcutManager.instance.setPendingThinkDrop({ thinkId, kind: 'insert' });
      void TTActions.Execute('WorkingPanel.DroppedFile.ID:Insert');
      return;
    }
    TTShortcutManager.instance.setPendingThinkDrop({ thinkId, kind: 'load-replace', areaId: area.ID });
    void TTActions.Execute('WorkingPanel.DroppedFile.ID:Load');
  }, [area.ID, area.ResourceID, vault]);

  // 保存ハンドラー（TextEditorMedia から Ctrl+S・自動保存で呼ばれる）
  // 保存先は content の出所（thinkId）に固定する。area.ResourceID を参照すると、
  // 遅延保存がペインの表示切替をまたいだときに別ファイルを上書きしてしまう。
  const handleSave = useCallback((content: string, thinkId?: string) => {
    const targetId = thinkId ?? area.ResourceID;
    const think = vault.GetThink(targetId);
    if (!think) return Promise.resolve();
    if (isReadOnlyContentType(think.ContentType)) return Promise.resolve();
    think.Content = content;

    const isCurrentResource = targetId === area.ResourceID;
    // タイトル行が変わっていればペインタイトルも更新（表示中のThinkのみ）
    if (isCurrentResource && area.Title !== think.Name) {
      area.Title = think.Name;
      panel.NotifyUpdated();
    }
    return think.SaveContent().then(() => {
      if (isCurrentResource) setIsDirty(false);
      // システム Think の保存を各マネージャーに通知（マネージャーは列ヘッダーを本文の > 行から読む）
      const managerContent = tableContentWithBodyHeader(content, readColHeader(think.Metadata));
      TTUIStateManager.instance.onThinkSaved(think.ID, managerContent);
      TTShortcutManager.instance.onThinkSaved(think.ID, managerContent);
    }).catch(e => {
      console.error('[WorkingArea] SaveContent failed:', e);
      throw e;
    });
  }, [vault, area.ResourceID, area, panel]);

  // リアルタイムタイトル同期（thought / table の第一行編集時）
  const handleTitleChange = useCallback((title: string) => {
    const think = vault.GetThink(area.ResourceID);
    if (!think || isReadOnlyContentType(think.ContentType)) return;
    think.Name  = title;
    area.Title  = title;
    panel.NotifyUpdated();
  }, [vault, area, panel]);


  useEffect(() => {
    if (!isFocused) return;
    const timer = setTimeout(() => mediaRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [isFocused]);

  // メディアタイプ切り替え時に対応する入力要素へフォーカス
  useEffect(() => {
    const timer = setTimeout(() => mediaRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [area.MediaType]);

  // think データ取得
  const think = vault.GetThink(area.ResourceID) ?? null;
  useAppUpdate(panel);

  // SeedsPanel.Bundle.ID が設定されていて、かつそのBundleに記載されていないThinkを表示中か
  const { seedsBundleIds, seedsIncludedIds } = useHighlight();
  const isOutsideBundle = seedsBundleIds.length > 0
    && !!area.ResourceID
    && !seedsIncludedIds.includes(area.ResourceID);

  const editorSettings = useEditorSettings(panel);

  // projectファイルは TextEditor でだけ表示する。保存済みレイアウトや他の操作で別の表示形式になっていたら戻す
  const isProject = think?.ContentType === 'project';
  useEffect(() => {
    if (isProject && area.MediaType !== 'texteditor' && area.MediaType !== 'panes') {
      onMediaTypeChange(area.ID, 'texteditor');
    }
  }, [isProject, area.MediaType, area.ID, onMediaTypeChange]);

  // AI Chat のモデルは panel 単位で1つ。Pane の Chat と WorkingSetting の 会話履歴 が同じ値を見る
  const aiChatModel = { provider: panel.AIChatProvider, model: panel.AIChatModel };
  const handleAiChatModelChange = (selection: AiModelSelection) => panel.SetAIChatModel(selection);

  const mediaProps = { areaId: area.ID, think, vault, onSave: handleSave, onDirtyChange: setIsDirty, onTitleChange: handleTitleChange, editorSettings, autoSaveRef, aiChatModel, onAiChatModelChange: handleAiChatModelChange };

  // MediaType → コンポーネント切り替え
  const renderMedia = () => {
    switch (area.MediaType) {
      case 'panes':      return <TextEditorMedia ref={mediaRef as React.Ref<TextEditorMediaRef>} {...mediaProps} />;
      // YAML表示の切替でエディタを作り直し、表示内容（YAML有無）と保存の扱いを入れ替える
      case 'texteditor': return <TextEditorMedia key={area.RawYaml ? 'raw-yaml' : 'text'} ref={mediaRef as React.Ref<TextEditorMediaRef>} {...mediaProps} rawYaml={area.RawYaml} />;
      case 'html': return think?.ContentType === 'links'
        ? <LinkTargetMedia ref={mediaRef as React.Ref<LinkTargetMediaRef>} {...mediaProps} />
        : <HtmlMedia ref={mediaRef as React.Ref<HtmlMediaRef>} {...mediaProps} />;
      case 'markdown':   return <MarkdownMedia   ref={mediaRef as React.Ref<MarkdownMediaRef>}   {...mediaProps} />;
      case 'datagrid':   return <DataGridMedia   ref={mediaRef as React.Ref<DataGridMediaRef>}   {...mediaProps} />;
      case 'card':       return <CardMedia       ref={mediaRef as React.Ref<CardMediaRef>}       {...mediaProps} />;
      case 'graph':      return <GraphMedia      ref={mediaRef as React.Ref<GraphMediaRef>}      {...mediaProps} />;
      case 'chat':       return <ChatMedia       ref={mediaRef as React.Ref<ChatMediaRef>}       {...mediaProps} />;
    }
  };

  const handleDragStart    = useCallback((e: React.MouseEvent) => onDragStart(e, area.ID),      [onDragStart, area.ID]);
  const handleMediaChange  = useCallback((type: MediaType, rawYaml?: boolean) => {
    // TextEditor から離れるとき（YAML表示の切替を含む）、未保存の内容を自動保存する（isDirty 不問、内部で差分チェック）
    if (area.MediaType === 'texteditor' || area.MediaType === 'panes') {
      void autoSaveRef.current?.();
    }
    onMediaTypeChange(area.ID, type, rawYaml);
  }, [area.MediaType, area.ID, onMediaTypeChange]);
  const handleClose        = useCallback(()                     => onClose(area.ID),              [onClose, area.ID]);
  const handleDragEnter    = useCallback(()                     => onDragEnter(area.ID),           [onDragEnter, area.ID]);

  const className = [
    'working-area',
    isFocused    && 'working-area--focused',
    isDragging   && 'working-area--dragging',
    isDropTarget && 'working-area--drop-target',
  ].filter(Boolean).join(' ');

  return (
    <div
      className={className}
      data-area-id={area.ID}
      data-key-panel="Working"
      data-key-subpanel={area.Title}
      tabIndex={-1}
      onMouseDown={onFocus}
      onMouseEnter={handleDragEnter}
      onMouseLeave={onDragLeave}
    >
      <WorkingMenuRibbon
        area={area}
        contentType={think?.ContentType}
        onSaveSnapshot={contentReady && think && thinkVersionsAvailable()
          ? () => StorageManager.instance.createSnapshot(think.ID) : undefined}
        onShowVersions={contentReady && think && thinkVersionsAvailable()
          ? () => setShowVersions(true) : undefined}
        isFocused={isFocused}
        isDirty={isDirty}
        isOutsideBundle={isOutsideBundle}
        onDragStart={handleDragStart}
        onMediaTypeChange={handleMediaChange}
        onClose={handleClose}
        onResourceDrop={handleThinkFileDrop}
        onUrlDrop={handleUrlDrop}
        skillRunButton={contentReady && think?.ContentType === 'skill'
          ? <SkillRunButton skill={think} vault={vault} projectId={seedsProjectId} isDirty={isDirty}
            onOpenChat={chatId => { TTApplication.Instance.WorkingPanel.AddToRight(chatId, 'chat', vault.GetThink(chatId)?.Name ?? ''); }} />
          : undefined}
      />

      {/* メディアコンテンツ */}
      <div
        className="working-area__content"
        data-media-type={area.MediaType}
        onDragOverCapture={handleContentDragOver}
        onDragLeaveCapture={handleContentDragLeave}
        onDropCapture={handleContentDrop}
      >
        {contentReady
          ? renderMedia()
          : <div className="working-area__loading">読み込み中…</div>
        }
        {/* Monaco の dragover 横取りを防ぐシールド */}
        {isExternalDrag && (
          <div style={{
            position: 'absolute', inset: 0,
            zIndex: 10, pointerEvents: 'auto',
          }} />
        )}
        {/* links ペインへのリンクドロップオーバーレイ */}
        {isContentLinkDrop && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 20, pointerEvents: 'none',
            background: 'rgba(80, 200, 120, 0.15)',
            border: '2px dashed rgba(80, 200, 120, 0.7)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <span style={{ color: 'rgba(80,200,120,0.9)', fontSize: 'calc(12px * var(--tt-font-scale, 1))', fontWeight: 600 }}>新しいlinkファイルを作成</span>
          </div>
        )}
      </div>

      {showVersions && think && (
        <ThinkVersionsDialog think={think} vault={vault} onClose={() => setShowVersions(false)} />
      )}
    </div>
  );
}
