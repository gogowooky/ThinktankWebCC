/**
 * App.tsx
 * StorageManager 経由で実データをロードする。
 * TTModels コンストラクタが Vault.LoadCache() を非同期起動 →
 * データ到着時に NotifyUpdated → useAppUpdate で各パネルが再レンダリングされる。
 */

import { useEffect } from 'react'
import { AppLayout } from './components/Layout/AppLayout'
import { TTModels } from './models/TTModels'
import { TTApplication } from './views/TTApplication'
import { TTUIStateManager, type ConfigKey } from './views/TTUIStateManager'
import { getModelNames, mergeDiscoveredModels, NO_MODEL } from './services/aiChatModelStatus'
import { TTShortcutManager } from './views/TTShortcutManager'
import { registerFocusedPanelActions } from './views/TTFocusedPanelActions'
import { getFocusName } from './utils/getFocusName'
import { observeKeyFocus } from './utils/keyFocus'
import { isIPhone } from './utils/deviceInfo'
import { flushAllPanes } from './utils/unsavedGuard'
import { StorageConflictError } from './services/storage/IStorageBackend'
import { onSaveStatusChange } from './services/storage/saveStatus'
import { perfMark } from './utils/perfLog'
import { preloadTextEditor } from './components/WorkingPanel/media/LazyTextEditorMedia'
import { startHarnessWatcher } from './services/harness/harnessWatcher'
import { startHarnessScheduler } from './services/harness/harnessSchedule'
import { resolveHarnessCliFromProvider } from './services/harness/harnessRun'
import { startSkillScheduler } from './services/skill/skillSchedule'

export default function App() {
  useEffect(() => {
    perfMark('first-commit')
    preloadTextEditor()
    const app = TTApplication.Instance
    const vault = app.Models.Vault

    // ① UI状態マネージャー初期化（localStorage から即時復元）
    TTUIStateManager.instance.init(app)
    TTShortcutManager.instance.init(app)
    registerFocusedPanelActions(app)

    // UI状態/ショートカットのシステム Think はローカルファイルからの読み込みのみのため、
    // Vault ロード完了を待たず並行して初期化する
    void Promise.all([
      TTUIStateManager.instance.ensureThinkExists(vault),
      TTShortcutManager.instance.ensureThinkExists(vault),
    ]).then(() => {
      // iPhone 表示時は、保存済み UI 状態に関わらず Edit モード・WordWrap を強制する
      // （狭幅画面ではサイドパネルが実質使えず、折り返し無しだと横スクロールが多発するため）
      if (isIPhone()) {
        const ui = TTUIStateManager.instance
        if (ui.getProperty('Application.PanelDisplay.Mode') !== 'Edit') {
          ui.applyProperty('Application.PanelDisplay.Mode', 'Edit')
        }
        if (ui.getProperty('TextEditor.WordWrap.IsVisible') !== 'true') {
          ui.applyProperty('TextEditor.WordWrap.IsVisible', 'true')
        }
      }

      // 初回のみ（OpenAI/Gemini/Claude のいずれかが未設定のときだけ）バックグラウンドで最新モデルを自動入力する
      const listModels = window.electronAPI?.ai?.listModels
      const autoFillTargets = (['OpenAI', 'Gemini', 'Claude'] as const).filter(p => getModelNames(p) === NO_MODEL)
      if (listModels && autoFillTargets.length > 0) {
        void listModels().then(found => {
          const entries: [ConfigKey, string][] = []
          for (const p of autoFillTargets) {
            if (getModelNames(p) !== NO_MODEL) continue
            const merged = mergeDiscoveredModels(NO_MODEL, found[p] ?? [])
            if (merged !== NO_MODEL) entries.push([`AIChat.ModelNames.${p}`, merged])
          }
          if (entries.length > 0) TTUIStateManager.instance.applyProperties(entries, false)
        }).catch(() => {})
      }
    })

    // ② Vault保存/削除失敗（TTThink.SaveContent, TTVault.Create*/DeleteThinks等）は
    // 呼び出し元で個別に catch されていない箇所があるため、未処理の Promise rejection を
    // ここで一括捕捉し、ステータスバーの同期エラー表示（既存の SyncState='error' 導線）で
    // ユーザーに知らせる。以前はここで何も起きず、保存失敗が完全に無音だった。
    // 楽観ロックの衝突は専用の確認ダイアログで扱う。
    // 同じ衝突で連続表示しないよう、対応中の thinkId を覚えておく。
    let conflictPromptOpen = false
    const handleConflict = (err: StorageConflictError) => {
      if (conflictPromptOpen) return
      conflictPromptOpen = true
      const think = app.Models.Vault.GetThink(err.thinkId)
      const name  = think?.Name || err.thinkId
      const ok = window.confirm(
        `「${name}」はサーバー側でも更新されています。\n\n` +
        `［OK］ 自分の変更で上書きする\n` +
        `［キャンセル］ ページを再読み込みしてサーバー版を取得する（このメモの未保存の変更は失われます）`,
      )
      if (ok) {
        void think?.SaveContent(true).finally(() => { conflictPromptOpen = false })
      } else {
        window.location.reload()
      }
    }

    const handleUnhandledRejection = (e: PromiseRejectionEvent) => {
      if (e.reason instanceof StorageConflictError) {
        e.preventDefault()
        handleConflict(e.reason)
        return
      }
      console.error('[App] Unhandled promise rejection:', e.reason)
      app.Status.SetSyncState('error')
    }
    window.addEventListener('unhandledrejection', handleUnhandledRejection)

    // 自動保存の失敗（タイムアウト含む）は呼び出し元でログに出るだけなので、ここで表示する。
    // TTThink の自動再保存で全件回復したら表示を戻す。
    const disposeSaveStatus = onSaveStatusChange(failingCount => {
      if (failingCount > 0) app.Status.SetSyncState('error')
      else if (app.Status.SyncState === 'error') app.Status.SetSyncState('synced')
    })

    // ②' 未保存データ損失の防止
    //   - 開いているペインに未保存の変更（area.IsDirty）があればウィンドウ終了を確認で止める
    //   - タブ非表示・終了直前には保留中の自動保存（3秒デバウンス待ち）を先行実行する
    //   - Electron のパッケージ版は electron/main.cjs の close ハンドラーが下の window 関数を使う
    const hasUnsavedChanges = () => app.WorkingPanel.Areas.some(a => a.IsDirty)
    window.__ttHasUnsavedChanges = hasUnsavedChanges
    window.__ttIsThinkDirty = (thinkId: string) =>
      app.WorkingPanel.Areas.some(a => a.IsDirty && a.ResourceID === thinkId) ||
      Boolean(vault.GetThink(thinkId)?.IsDirty)
    window.__ttFlushAllSaves = () => flushAllPanes()

    const unsubscribeMcpMutated = window.electronAPI?.vault?.onMcpMutated?.(payload => {
      void (async () => {
        if (payload.record) {
          await vault.ApplyMcpRecordSync(payload.record)
        }
        if (payload.projectRecord) {
          await vault.ApplyMcpRecordSync(payload.projectRecord)
        }
      })()
    })

    // AIハーネス: 状態を「進行中」にして保存した project の監視と、# setting の定刻起動。AI CLI を動かせる PC版だけ
    const resolveHarnessStartOptions = (projectId: string) => {
      const isThinktank = app.ThinktankPanel.ProjectID === projectId;
      const providerName = isThinktank ? app.ThinktankPanel.AIChatProviderName : app.SeedsPanel.AIChatProviderName;
      try {
        return {
          ...resolveHarnessCliFromProvider(providerName),
          panelRole: (isThinktank ? 'Thinktank' : 'Seeds') as 'Thinktank' | 'Seeds',
        };
      } catch {
        return { panelRole: (isThinktank ? 'Thinktank' : 'Seeds') as 'Thinktank' | 'Seeds' };
      }
    }
    const stopHarnessWatcher = window.electronAPI?.ai?.conversation ? startHarnessWatcher(vault, {
      resolveStartOptions: resolveHarnessStartOptions,
    }) : undefined
    const stopHarnessScheduler = window.electronAPI?.ai?.conversation ? startHarnessScheduler(vault, {
      resolveStartOptions: resolveHarnessStartOptions,
    }) : undefined
    // Skill の定刻実行: # setting の「定刻: 毎日 08:00 [skill:ID]」。ハーネスを通らない。AI の選び方はハーネスと同じ
    const stopSkillScheduler = window.electronAPI?.ai?.conversation ? startSkillScheduler(vault, {
      resolveRunOptions: resolveHarnessStartOptions,
    }) : undefined

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      void flushAllPanes()
      if (hasUnsavedChanges()) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    const handlePageHide = () => { void flushAllPanes() }
    const handleFlushOnHide = () => {
      if (document.visibilityState === 'hidden') void flushAllPanes()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    window.addEventListener('pagehide', handlePageHide)
    document.addEventListener('visibilitychange', handleFlushOnHide)

    // ③ グローバルキーボード / マウス / ホイールショートカットリスナー登録
    const handleKeyDown   = (e: KeyboardEvent) => TTShortcutManager.instance.handleKeyDown(e)
    const handleClick     = (e: MouseEvent)    => TTShortcutManager.instance.handleMouseEvent('click',       e)
    const handleDblClick  = (e: MouseEvent)    => TTShortcutManager.instance.handleMouseEvent('dblclick',    e)
    const handleCtxMenu   = (e: MouseEvent)    => TTShortcutManager.instance.handleMouseEvent('contextmenu', e)
    const handleWheel     = (e: WheelEvent)    => TTShortcutManager.instance.handleWheelEvent(e)
    let _focusRaf = 0
    const stopKeyFocus = observeKeyFocus((keys, focus) => {
      TTShortcutManager.instance.onKeyFocusChange(focus)
      TTUIStateManager.instance.notifyConstPropertiesChanged(keys)
    })
    const handleFocusIn   = () => {
      cancelAnimationFrame(_focusRaf)
      _focusRaf = requestAnimationFrame(() => {
        const name = getFocusName(document.activeElement)
        TTShortcutManager.instance.onFocusChange(name)
        const colName = name.split('.')[0]
        document.body.dataset.focusColumn = colName

        const isSimple = localStorage.getItem('tt-layout-mode') === 'simple'
        const validColumns = isSimple
          ? ['Thinktank', 'WorkingSetting', 'Working']
          : ['Thinktank', 'Seeds', 'WorkingSetting', 'Working', 'Harvest']

        if (validColumns.includes(colName)) {
          if (app.FocusedColumn !== colName) {
            app.FocusedColumn = colName
            TTUIStateManager.instance.notifyPropertyChanged('Application.FocusedPanel.Name')
          }
        }

        TTUIStateManager.instance.notifyConstPropertyChanged('Application.FocusedArea.Name')
      })
    }
    const handleWindowBlur = () => {
      delete document.body.dataset.focusColumn
      TTUIStateManager.instance.notifyConstPropertyChanged('Application.FocusedArea.Name')
    }

    // capture: true でキャプチャフェーズ登録 → テキストボックス・Monaco 含む
    // あらゆる要素より先に実行されるため ExMode ショートカット等が必ず発動する
    document.addEventListener('keydown',     handleKeyDown,  { capture: true })
    document.addEventListener('click',       handleClick)
    document.addEventListener('dblclick',    handleDblClick)
    document.addEventListener('contextmenu', handleCtxMenu)
    document.addEventListener('wheel',       handleWheel,    { passive: false })
    document.addEventListener('focusin',     handleFocusIn)
    window.addEventListener('blur',          handleWindowBlur)

    // デバッグ用リセット関数
    window.__runTests = () => {
      TTModels.resetInstance()
      TTApplication.resetInstance()
      console.log('[Thinktank] reset. Reload to re-init.')
    }

    return () => {
      document.removeEventListener('keydown',     handleKeyDown,  { capture: true })
      document.removeEventListener('click',       handleClick)
      document.removeEventListener('dblclick',    handleDblClick)
      document.removeEventListener('contextmenu', handleCtxMenu)
      document.removeEventListener('wheel',       handleWheel)
      document.removeEventListener('focusin',     handleFocusIn)
      window.removeEventListener('blur',          handleWindowBlur)
      window.removeEventListener('unhandledrejection', handleUnhandledRejection)
      disposeSaveStatus()
      stopKeyFocus()
      window.removeEventListener('beforeunload', handleBeforeUnload)
      window.removeEventListener('pagehide', handlePageHide)
      document.removeEventListener('visibilitychange', handleFlushOnHide)
      unsubscribeMcpMutated?.()
      stopHarnessWatcher?.()
      stopHarnessScheduler?.()
      stopSkillScheduler?.()
      delete window.__ttHasUnsavedChanges
      delete window.__ttIsThinkDirty
      delete window.__ttFlushAllSaves
      cancelAnimationFrame(_focusRaf)
    }
  }, [])

  return <AppLayout />
}
