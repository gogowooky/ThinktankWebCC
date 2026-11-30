/**
 * scripts/buildInfo.mjs
 * 画面に表示する版とコミットの情報を、ビルドの時点の package.json と git から作る（vite.config.ts が define で埋め込む）。
 * 以前は copyright.txt にコミット番号などを手で書き、そのために「版の記録だけのコミット」が毎回必要だった。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/** ISO 8601 の日時を、日本時間の yyyy-MM-dd-HHmmss にする（以前の copyright.txt の commitDateTime と同じ書式） */
export function toJstStamp(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map(p => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}-${parts.hour}${parts.minute}${parts.second}`;
}

function git(rootDir, args) {
  return execFileSync('git', args, { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

/**
 * @param {string} rootDir リポジトリの直下
 * @returns {{ version: string, commitId: string, commitDateTime: string, commitYear: string, commitMessage: string, branchName: string }}
 */
export function readBuildInfo(rootDir) {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  try {
    const [hash, isoDate, subject] = git(rootDir, ['log', '-1', '--format=%h%n%aI%n%s']).split('\n');
    // コミットしていない変更を含むビルドは、コミット番号に + を付けて区別する
    const dirty = git(rootDir, ['status', '--porcelain', '--untracked-files=no']) !== '';
    const stamp = toJstStamp(isoDate);
    return {
      version,
      commitId: `${hash}${dirty ? '+' : ''}`,
      commitDateTime: stamp,
      commitYear: stamp.slice(0, 4),
      commitMessage: subject ?? '',
      branchName: git(rootDir, ['rev-parse', '--abbrev-ref', 'HEAD']),
    };
  } catch {
    // git の無い場所（zip で受け取った作業コピーなど）でもビルドできるようにする
    return { version, commitId: 'unknown', commitDateTime: '', commitYear: String(new Date().getFullYear()), commitMessage: '', branchName: '' };
  }
}
