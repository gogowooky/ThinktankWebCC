/**
 * ThinktankPSCC: `TextEditor.EditDate.*` pure date parsing, formatting, Japanese era conversion,
 * and caret-offset detection (ported from canonical `src/utils/japaneseDate.ts`,
 * `src/utils/dateUtils.ts`, and `src/views/actions/textEditorDateActions.ts`).
 */

export type DateBaseFormat = 'DateTag' | 'Date' | 'JDate' | 'GDate';
export type DateWeekTimeSuffix = '' | 'W' | 'T' | 'WT';
export type DateStepUnit = 'year' | 'month' | 'week' | 'day';

const ERA_BOUNDARIES = [
  { boundary: 20190501, era: '令和', startYear: 2019 },
  { boundary: 19890108, era: '平成', startYear: 1989 },
  { boundary: 19261225, era: '昭和', startYear: 1926 },
  { boundary: 19120730, era: '大正', startYear: 1912 },
  { boundary: -Infinity, era: '明治', startYear: 1868 },
] as const;

export const DATE_BASE_FORMATS: readonly DateBaseFormat[] = ['DateTag', 'Date', 'JDate', 'GDate'];

export function getJapaneseEra(date: Date): { era: string; year: number } {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const dateVal = y * 10000 + m * 100 + d;
  const matched = ERA_BOUNDARIES.find((e) => dateVal >= e.boundary) ?? ERA_BOUNDARIES[ERA_BOUNDARIES.length - 1];
  return { era: matched.era, year: y - matched.startYear + 1 };
}

export function formatEditDate(date: Date, baseFormat: DateBaseFormat, suffix: DateWeekTimeSuffix): string {
  const formatKey = baseFormat === 'DateTag' ? 'DateTag' : `${baseFormat}${suffix}`;
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  const MM = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const HH = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ddd = ['日', '月', '火', '水', '木', '金', '土'][date.getDay()];

  if (formatKey.startsWith('GDate')) {
    const eraInfo = getJapaneseEra(date);
    const ggyy = eraInfo.era + pad(eraInfo.year);
    switch (formatKey) {
      case 'GDate':
        return `${ggyy}年${MM}月${dd}日`;
      case 'GDateW':
        return `${ggyy}年${MM}月${dd}日 (${ddd})`;
      case 'GDateT':
        return `${ggyy}年${MM}月${dd}日 ${HH}時${mm}分`;
      case 'GDateWT':
        return `${ggyy}年${MM}月${dd}日 (${ddd}) ${HH}時${mm}分`;
      default:
        return `${ggyy}年${MM}月${dd}日`;
    }
  }

  switch (formatKey) {
    case 'DateTag':
      return `[${yyyy}-${MM}-${dd}]`;
    case 'Date':
      return `${yyyy}/${MM}/${dd}`;
    case 'DateW':
      return `${yyyy}/${MM}/${dd} (${ddd})`;
    case 'DateT':
      return `${yyyy}/${MM}/${dd} ${HH}:${mm}`;
    case 'DateWT':
      return `${yyyy}/${MM}/${dd} (${ddd}) ${HH}:${mm}`;
    case 'JDate':
      return `${yyyy}年${MM}月${dd}日`;
    case 'JDateW':
      return `${yyyy}年${MM}月${dd}日 (${ddd})`;
    case 'JDateT':
      return `${yyyy}年${MM}月${dd}日 ${HH}:${mm}`;
    case 'JDateWT':
      return `${yyyy}年${MM}月${dd}日 (${ddd}) ${HH}:${mm}`;
    default:
      return `${yyyy}/${MM}/${dd}`;
  }
}

export function parseEditDateString(str: string, key: DateBaseFormat): Date | null {
  if (key === 'DateTag') {
    const clean = str.replace(/[[\]]/g, '');
    const parts = clean.split('-');
    if (parts.length === 3) {
      return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    }
    return null;
  }
  if (key === 'Date') {
    const clean = str.replace(/\s\([日月火水木金土]\)/, '');
    const parts = clean.split(/\s+/);
    const dateParts = parts[0].split('/');
    if (dateParts.length !== 3) return null;
    let hour = 0;
    let minute = 0;
    if (parts[1] && parts[1].includes(':')) {
      const timeParts = parts[1].split(':');
      hour = Number(timeParts[0]);
      minute = Number(timeParts[1]);
    }
    return new Date(Number(dateParts[0]), Number(dateParts[1]) - 1, Number(dateParts[2]), hour, minute);
  }
  if (key === 'JDate') {
    const clean = str.replace(/\s\([日月火水木金土]\)/, '');
    const parts = clean.split(/\s+/);
    const dateMatch = parts[0].match(/(\d+)年(\d+)月(\d+)日/);
    if (!dateMatch) return null;
    let hour = 0;
    let minute = 0;
    if (parts[1] && parts[1].includes(':')) {
      const timeParts = parts[1].split(':');
      hour = Number(timeParts[0]);
      minute = Number(timeParts[1]);
    }
    return new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]), hour, minute);
  }
  if (key === 'GDate') {
    const clean = str.replace(/\s\([日月火水木金土]\)/, '');
    const parts = clean.split(/\s+/);
    const dateMatch = parts[0].match(/^(明治|大正|昭和|平成|令和)(元|\d+)年(\d+)月(\d+)日/);
    if (!dateMatch) return null;
    const era = dateMatch[1];
    const eraYear = dateMatch[2] === '元' ? 1 : Number(dateMatch[2]);
    const month = Number(dateMatch[3]);
    const day = Number(dateMatch[4]);
    let year = 0;
    if (era === '令和') year = 2019 + eraYear - 1;
    else if (era === '平成') year = 1989 + eraYear - 1;
    else if (era === '昭和') year = 1926 + eraYear - 1;
    else if (era === '大正') year = 1912 + eraYear - 1;
    else if (era === '明治') year = 1868 + eraYear - 1;

    let hour = 0;
    let minute = 0;
    if (parts[1]) {
      const timeMatch = parts[1].match(/(\d+)時(\d+)分/);
      if (timeMatch) {
        hour = Number(timeMatch[1]);
        minute = Number(timeMatch[2]);
      }
    }
    return new Date(year, month - 1, day, hour, minute);
  }
  return null;
}

export function shiftEditDate(base: Date, unit: DateStepUnit, delta: number): Date {
  const d = new Date(base.getTime());
  if (unit === 'year') d.setFullYear(d.getFullYear() + delta);
  else if (unit === 'month') d.setMonth(d.getMonth() + delta);
  else if (unit === 'week') d.setDate(d.getDate() + delta * 7);
  else d.setDate(d.getDate() + delta);
  return d;
}

export interface OffsetDateMatch {
  readonly key: DateBaseFormat;
  readonly value: string;
  readonly startOffset: number;
  readonly endOffset: number;
  readonly date: Date;
  readonly hasWeek: boolean;
  readonly hasTime: boolean;
}

const DATE_REGEXES: readonly { readonly key: DateBaseFormat; readonly regex: RegExp }[] = [
  { key: 'DateTag', regex: /\[\d{4}-\d{2}-\d{2}\]/g },
  { key: 'Date', regex: /\d{4}\/\d{1,2}\/\d{1,2}(?:\s\([日月火水木金土]\))?(?:\s\d{2}:\d{2})?/g },
  { key: 'JDate', regex: /\d{4}年\d{1,2}月\d{1,2}日(?:\s\([日月火水木金土]\))?(?:\s\d{2}:\d{2})?/g },
  {
    key: 'GDate',
    regex:
      /(?:明治|大正|昭和|平成|令和)(?:\d{1,2}|元)年\d{1,2}月\d{1,2}日(?:\s\([日月火水木金土]\))?(?:\s\d{2}時\d{2}分)?/g,
  },
];

/** Detect an editable date expression spanning `caretOffset` on the current line. */
export function findDateAtOffset(body: string, caretOffset: number): OffsetDateMatch | null {
  const clamped = Math.max(0, Math.min(body.length, caretOffset));
  const lineStart = body.lastIndexOf('\n', Math.max(0, clamped - 1)) + 1;
  const nlIdx = body.indexOf('\n', clamped);
  const lineEnd = nlIdx === -1 ? body.length : nlIdx;
  const lineContent = body.slice(lineStart, lineEnd);
  const caretInLine = clamped - lineStart;

  for (const item of DATE_REGEXES) {
    item.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = item.regex.exec(lineContent)) !== null) {
      const value = m[0];
      const startInLine = m.index;
      const endInLine = startInLine + value.length;
      if (caretInLine >= startInLine && caretInLine <= endInLine) {
        const parsed = parseEditDateString(value, item.key);
        if (parsed && !Number.isNaN(parsed.getTime())) {
          return {
            key: item.key,
            value,
            startOffset: lineStart + startInLine,
            endOffset: lineStart + endInLine,
            date: parsed,
            hasWeek: value.includes('('),
            hasTime: value.includes(':') || value.includes('時'),
          };
        }
      }
    }
  }
  return null;
}

export function cycleDateBaseFormat(current: DateBaseFormat, dir: 'next' | 'prev'): DateBaseFormat {
  const idx = DATE_BASE_FORMATS.indexOf(current);
  const nextIdx =
    dir === 'prev'
      ? (idx - 1 + DATE_BASE_FORMATS.length) % DATE_BASE_FORMATS.length
      : (idx + 1) % DATE_BASE_FORMATS.length;
  return DATE_BASE_FORMATS[nextIdx];
}

export function toggleDateWeekday(
  baseFormat: DateBaseFormat,
  suffix: DateWeekTimeSuffix,
): { baseFormat: DateBaseFormat; suffix: DateWeekTimeSuffix } {
  if (baseFormat === 'DateTag') {
    return { baseFormat: 'Date', suffix: 'W' };
  }
  if (suffix.includes('W')) {
    return { baseFormat, suffix: suffix.replace('W', '') as DateWeekTimeSuffix };
  }
  return { baseFormat, suffix: suffix.includes('T') ? 'WT' : 'W' };
}

export function toggleDateTime(
  baseFormat: DateBaseFormat,
  suffix: DateWeekTimeSuffix,
): { baseFormat: DateBaseFormat; suffix: DateWeekTimeSuffix } {
  if (baseFormat === 'DateTag') {
    return { baseFormat: 'Date', suffix: 'T' };
  }
  if (suffix.includes('T')) {
    return { baseFormat, suffix: suffix.replace('T', '') as DateWeekTimeSuffix };
  }
  return { baseFormat, suffix: suffix.includes('W') ? 'WT' : 'T' };
}
