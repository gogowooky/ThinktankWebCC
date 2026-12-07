/**
 * aiWorkVersions.ts
 * AIWork の版。中身は src/services/thinkVersions.ts へ移した（AIWork 以外の Think にも使うため）。
 * 呼び出し側を変えないよう、元の名前で公開し続ける。
 */

export {
  snapshotContent,
  snapshotBeforeWrite,
  thinkVersionsAvailable as aiWorkVersionsAvailable,
  listThinkVersions as listAiWorkVersions,
  restoreThinkVersion as restoreAiWorkVersion,
} from '../thinkVersions';
