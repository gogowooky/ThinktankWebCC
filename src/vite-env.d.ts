/// <reference types="vite/client" />

/** ビルドの時点の版とコミット（vite.config.ts が scripts/buildInfo.mjs で作って埋め込む） */
declare const __APP_BUILD_INFO__: {
  version: string
  commitId: string
  commitDateTime: string
  commitYear: string
  commitMessage: string
  branchName: string
}

interface Window {
  /** 未保存の変更があるか（Electron の close ハンドラーが executeJavaScript で参照） */
  __ttHasUnsavedChanges?: () => boolean
  /** 指定した thinkid が画面のエディタで編集中（未保存変更あり）か（MCP 上書き防止ガード用） */
  __ttIsThinkDirty?: (thinkId: string) => boolean
  /** 保留中の自動保存を全ペイン分フラッシュし、完了を待つ */
  __ttFlushAllSaves?: () => Promise<void>
  /** 開発者ツールから呼ぶモデルのリセット（App.tsx が登録する） */
  __runTests?: () => void
}
