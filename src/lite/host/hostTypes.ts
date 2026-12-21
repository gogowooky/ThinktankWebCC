/**
 * hostTypes.ts
 * 簡易版（Thinktank Lite）の画面と、それを表示するホスト（lite/host/*.cs）との約束。
 * 依頼の名前と結果の形は lite/host/LiteBridge.cs・LiteHost.cs と揃える。
 * 画面からは ThinkID だけを渡し、パスはホストが開いているフォルダから組み立てる。
 */

export interface HostHello {
  version: string;
  machineName: string;
  /** 前回保存した画面の設定（settings.json の中身）。初回は null */
  settingsText: string | null;
  /** 本体（Thinktank.exe）が起動しているか。同じフォルダを開くと上書きし合うので注意を出す */
  isMainAppRunning: boolean;
  /** 画面に出す製品名（例: "Thinktank Tiny"）。ホストが名乗る。省略時は DEFAULT_PRODUCT_NAME */
  productName?: string;
}

/**
 * local: 本体のローカル運用の ThinkファイルFolder（thinks/ を持つ）
 * backup: 本体の Firestore 運用の Markdownバックアップ（Firestore から上書きされるので簡易版では閲覧のみ）
 * plain: それ以外の .md の入ったフォルダ
 */
export type VaultKind = 'local' | 'backup' | 'plain';

export interface VaultInfo {
  root: string;
  kind: VaultKind;
  thinksDir: string;
  /** 本体の索引（system/index）を置ける構成か */
  hasIndex: boolean;
}

export interface ThinkFileHead {
  id: string;
  /** frontmatter と本文の1行目まで（一覧に要るのはタイトル・種別・日時だけなので全文は送らない） */
  head: string;
  mtimeMs: number;
  size: number;
  hasSupport: boolean;
}

export interface ThinkFileRaw {
  md: string;
  support: string | null;
  mtimeMs: number;
}

/** ThinkID → 本文に見つかった語の添字 */
export type BodySearchHits = Record<string, number[]>;

/** AI CLI のログイン状態。確認コマンドが時間切れ・起動失敗のときは 'unknown'。 */
export type CliLoginState = 'unknown' | 'logged-in' | 'logged-out';

/**
 * ローカルの AI CLI の在/不在。PATH を見るだけで速い（CLI は起動しない）。
 * ログイン状態は確認コマンドを走らせるので遅く、cliLoginCheck で別に（非同期に）調べる。
 */
export interface CliStatus {
  /** aiCliDefs.ts の定義と突き合わせる識別子（例: 'claude'） */
  id: string;
  installed: boolean;
  /** tiny から実行（cliRun）できるか。状態表示だけの CLI（Gemini Notebook）は false */
  runnable: boolean;
}

export interface CliLogin {
  id: string;
  login: CliLoginState;
}

/** 実行中の CLI からホストが流すイベント。画面の操作とは非同期に届く */
export type CliJobEvent =
  | { event: 'cliOutput'; jobId: number; stream: 'stdout' | 'stderr'; text: string }
  | { event: 'cliDone'; jobId: number; exitCode: number | null; timedOut: boolean; canceled: boolean; error: string | null };

/** 一覧のキャッシュを作る間にホストが流す進み具合。scanning は件数が未確定（total=0） */
export interface ListProgress {
  phase: 'scanning' | 'reading' | 'saving';
  done: number;
  total: number;
}

/** ホストが製品名を名乗らないときの既定（画面は tiny の PowerShell ホストと、ブラウザの見本が使う） */
export const DEFAULT_PRODUCT_NAME = 'Thinktank Tiny';

export interface LiteHost {
  /** 実際のホスト（WebView2）か、ブラウザで確かめるための見本か */
  readonly kind: 'webview2' | 'mock';
  hello(): Promise<HostHello>;
  ready(): Promise<void>;
  setTitle(title: string): Promise<void>;
  saveSettings(text: string): Promise<void>;
  pickFolder(initial: string): Promise<string | null>;
  openVault(root: string, create?: boolean): Promise<VaultInfo>;
  /**
   * 一覧を裏で作って返す。rebuild はキャッシュを捨てて全ファイルを読み直す。
   * 作っている間の進み具合は onListProgress で届く
   */
  listThinks(rebuild?: boolean): Promise<ThinkFileHead[]>;
  onListProgress(handler: (progress: ListProgress) => void): () => void;
  readThink(id: string): Promise<ThinkFileRaw | null>;
  /**
   * 本文（frontmatter を除く）に語があるかをホストで調べる（全文を画面へ送らないため）。
   * 返すのは「どれかの語が本文にあった Think の ID → 本文にあった語の添字（terms の番号）」。
   */
  searchBodies(terms: readonly string[]): Promise<BodySearchHits>;
  /** ローカルの各 AI CLI の在/不在を調べる（CLI は起動しない） */
  cliStatus(): Promise<CliStatus[]>;
  /** その CLI のログイン状態を、確認コマンドを裏で走らせて調べる（数秒かかることがある）。force でホストの短期キャッシュを使わない */
  cliLoginCheck(id: string, force?: boolean): Promise<CliLogin>;
  /** プロンプトを標準入力で渡して CLI を裏で実行する。すぐ jobId を返し、出力と終了は onCliEvent で届く */
  cliRun(id: string, prompt: string): Promise<{ jobId: number }>;
  /** 実行中のジョブを止める（終了は cliDone で届く）。そのジョブが無ければ false */
  cliCancel(jobId: number): Promise<boolean>;
  /** cliRun のジョブのイベントを受け取る。戻り値で登録を外す */
  onCliEvent(handler: (event: CliJobEvent) => void): () => void;
  /** md / support が null のときはそのファイルに触れない */
  writeThink(id: string, md: string | null, support: string | null): Promise<{ mtimeMs: number }>;
  trashThink(id: string): Promise<void>;
  /** 上書きされる側の版を trash/ に写して残す */
  stashThink(id: string, reason: string): Promise<boolean>;
  readIndexShard(deviceId: string): Promise<string | null>;
  writeIndexShard(deviceId: string, text: string): Promise<void>;
  openExternal(target: string): Promise<void>;
  /** Explorer から落としたファイルのフルパス（ブラウザの File からは取れないのでホストに尋ねる） */
  droppedFiles(files: readonly File[]): Promise<string[]>;
  closeWindow(): Promise<void>;
  /** ウィンドウを閉じる前に呼ばれる。保存を済ませたら closeWindow を呼ぶ。戻り値で登録を外す */
  onBeforeClose(handler: () => void): () => void;
}
