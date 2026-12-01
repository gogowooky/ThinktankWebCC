import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
// @ts-expect-error scripts/ は .mjs で型を持たない
import { createZip, crc32 } from './zipWriter.mjs';
// @ts-expect-error 同上
import { EXPECTED_BUILD_FILES, buildManifest, findStaleBuildOutputs, listPayloadFiles, toWindowsText } from './payload.mjs';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

/** 中央ディレクトリから読み戻す（作った zip が標準の形式どおりかを確かめる） */
function readZip(zip: Buffer) {
  const endAt = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = zip.readUInt16LE(endAt + 10);
  let at = zip.readUInt32LE(endAt + 16);
  const out = new Map<string, { data: Buffer; flags: number }>();
  for (let i = 0; i < count; i++) {
    expect(zip.readUInt32LE(at)).toBe(0x02014b50);
    const flags = zip.readUInt16LE(at + 8);
    const method = zip.readUInt16LE(at + 10);
    const crc = zip.readUInt32LE(at + 16);
    const compressed = zip.readUInt32LE(at + 20);
    const nameLen = zip.readUInt16LE(at + 28);
    const localAt = zip.readUInt32LE(at + 42);
    const name = zip.subarray(at + 46, at + 46 + nameLen).toString('utf8');
    const localNameLen = zip.readUInt16LE(localAt + 26);
    const body = zip.subarray(localAt + 30 + localNameLen, localAt + 30 + localNameLen + compressed);
    const data = method === 8 ? inflateRawSync(body) : Buffer.from(body);
    expect(crc32(data)).toBe(crc);
    out.set(name, { data, flags });
    at += 46 + nameLen;
  }
  return out;
}

function makeRepo() {
  const root = mkdtempSync(join(tmpdir(), 'tt-patch-'));
  const write = (rel: string, text = rel) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  };
  write('package.json', JSON.stringify({ name: 'thinktank', version: '9.9.9', dependencies: { 'js-yaml': '^4.3.2' }, devDependencies: { electron: '^42.0.0' } }));
  write('index.html');
  write('src/main.tsx');
  write('shared/a.ts');
  write('electron/main.cjs');
  write('electron/main.test.ts');
  write('electron/google-oauth-desktop.json');
  write('electron/shared-dist/a.cjs');
  write('dist/index.html');
  write('dist/assets/index-abc123.js');
  write('.thinktank/thinktank.md');
  write('docs/readme.md');
  return { root, write };
}

describe('zipWriter', () => {
  it('入れた内容と日本語の名前をそのまま読み戻せる', () => {
    const big = Buffer.from('あいう'.repeat(1000));
    const zip = createZip([
      { name: 'top/日本語.txt', data: Buffer.from('中身') },
      { name: 'top/big.txt', data: big },
      { name: 'top/empty', data: Buffer.alloc(0) },
    ]);
    const entries = readZip(zip);
    expect(entries.get('top/日本語.txt')?.data.toString()).toBe('中身');
    expect(entries.get('top/日本語.txt')?.flags).toBe(0x0800);
    expect(entries.get('top/big.txt')?.data.equals(big)).toBe(true);
    expect(entries.get('top/empty')?.data.length).toBe(0);
  });

  it('外へ出る名前は受け付けない', () => {
    expect(() => createZip([{ name: '../x', data: Buffer.alloc(0) }])).toThrow();
    expect(() => createZip([{ name: 'a\\b', data: Buffer.alloc(0) }])).toThrow();
  });
});

describe('payload', () => {
  it('package.json の build.files が想定どおり（変わったら PAYLOAD_ITEMS を見直す）', () => {
    const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
    expect(pkg.build.files).toEqual(EXPECTED_BUILD_FILES);
    expect(pkg.build.asar).toBe(false);
  });

  it('テストと利用者の PC にだけ置くファイルを除き、electron-builder と同じものを入れる', () => {
    const { root } = makeRepo();
    expect(listPayloadFiles(root)).toEqual([
      '.thinktank/thinktank.md',
      'dist/assets/index-abc123.js',
      'dist/index.html',
      'electron/main.cjs',
      'electron/shared-dist/a.cjs',
      'package.json',
    ]);
  });

  it('元のファイルがビルド結果より新しければ知らせる', () => {
    const { root } = makeRepo();
    const old = new Date(Date.now() - 60_000);
    for (const rel of ['index.html', 'package.json', 'src/main.tsx', 'shared/a.ts']) utimesSync(join(root, rel), old, old);
    expect(findStaleBuildOutputs(root)).toEqual([]);

    const later = new Date(Date.now() + 60_000);
    utimesSync(join(root, 'shared/a.ts'), later, later);
    expect(findStaleBuildOutputs(root)).toHaveLength(2);
  });

  it('manifest に適用前の確認に使う版・Electron・dependencies を入れる', () => {
    const { root } = makeRepo();
    const manifest = buildManifest(root, { commitId: 'abc1234', commitDateTime: '', commitMessage: 'm' }, 6);
    expect(manifest).toMatchObject({
      format: 1, app: 'thinktank', version: '9.9.9', electronRange: '^42.0.0',
      dependencies: { 'js-yaml': '^4.3.2' }, payload: ['electron', 'dist', '.thinktank', 'package.json'],
      keep: ['electron/google-oauth-desktop.json'], fileCount: 6,
    });
  });

  it('Windows 用の文字は CRLF にし、PowerShell 用には BOM を付ける', () => {
    expect([...toWindowsText('a\nb\r\n', { bom: true })]).toEqual([0xef, 0xbb, 0xbf, 0x61, 0x0d, 0x0a, 0x62, 0x0d, 0x0a]);
    expect(toWindowsText('a\n', { bom: false }).toString()).toBe('a\r\n');
  });

  it('cmd は ASCII だけで書く（cmd.exe はコードページ次第で日本語を読み違える）', () => {
    for (const name of ['apply-patch.cmd', 'rollback-patch.cmd']) {
      expect(readFileSync(join(repoRoot, 'scripts/patch', name), 'utf8')).toMatch(/^[\x09\x0a\x0d\x20-\x7e]*$/);
    }
  });
});
