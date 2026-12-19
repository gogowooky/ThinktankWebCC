import { describe, expect, it } from 'vitest';
import { extractAgyResponse, formatCliOutput } from './cliOutput';

const result = (r: object) => JSON.stringify({ event: 'result', result: r });

describe('extractAgyResponse', () => {
  it('診断行を無視して最終 result の response を返す', () => {
    const out = ['starting...', JSON.stringify({ event: 'progress' }), result({ status: 'SUCCESS', response: 'こんにちは' })].join('\n');
    expect(extractAgyResponse(out)).toEqual({ text: 'こんにちは' });
  });

  it('result が複数あれば最後のものを採る', () => {
    const out = [result({ status: 'SUCCESS', response: '1つ目' }), result({ status: 'SUCCESS', response: '2つ目' })].join('\n');
    expect(extractAgyResponse(out).text).toBe('2つ目');
  });

  it('result が無ければ失敗', () => {
    expect(extractAgyResponse('ただの文字列').error).toContain('最終結果を取得できません');
  });

  it('SUCCESS 以外は CLI の error を示す', () => {
    expect(extractAgyResponse(result({ status: 'FAILED', error: '認証が必要です' })).error).toBe('認証が必要です');
    expect(extractAgyResponse(result({ status: 'FAILED' })).error).toContain('FAILED');
  });

  it('応答が空のとき、拒否された操作があれば名前を示す', () => {
    const denied = result({ status: 'SUCCESS', response: ' ', denied_actions: [{ display_name: 'シェル' }, { action: 'write' }, { display_name: 'シェル' }] });
    expect(extractAgyResponse(denied).error).toContain('シェル・write');
    expect(extractAgyResponse(result({ status: 'SUCCESS', response: '' })).error).toContain('空でした');
  });
});

describe('formatCliOutput', () => {
  it('claude / codex は出力をそのまま返す', () => {
    expect(formatCliOutput('claude', 'OK\n', false)).toEqual({ text: 'OK\n' });
    expect(formatCliOutput('codex', 'x', true)).toEqual({ text: 'x' });
  });

  it('antigravity は実行中は出さず、終了後に response を取り出す', () => {
    const out = result({ status: 'SUCCESS', response: 'OK' });
    expect(formatCliOutput('antigravity', out, false)).toEqual({ text: '' });
    expect(formatCliOutput('antigravity', out, true)).toEqual({ text: 'OK' });
  });
});
