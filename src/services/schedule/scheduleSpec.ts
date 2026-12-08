/**
 * scheduleSpec.ts
 * 「定刻: 毎日 08:00」のような定刻の書き方を読み、今日のうちに時刻を迎えた未実行のスロットを求める。
 * ハーネスの定刻起動（harness/harnessSchedule.ts）と Skill の定刻実行（skill/skillSchedule.ts）が共通で使う。
 */

import { formatLocalDate } from '../../utils/aiViewFormat';

export interface ParsedSchedule {
  /** 元の指定文字列（例: "毎日 08:00"） */
  raw: string;
  hour: number;
  minute: number;
  /** undefined = 曜日指定なし（毎日 または 毎月）。配列のときは 0=日..6=土 */
  daysOfWeek?: number[];
  /** 毎月指定時の日（1..31） */
  dayOfMonth?: number;
}

export interface ScheduleParseResult {
  schedules: ParsedSchedule[];
  /** 「定刻:」行だが解釈できなかったもの（harnessDoctor の WARN 用） */
  invalidLines: string[];
}

/** 「定刻:」（旧「スケジュール:」）の行。値は1つ目のグループ */
export const SCHEDULE_LINE_RE = /^\s*(?:定刻|スケジュール)\s*[:：]\s*(.+?)\s*$/;
const TIME_RE = /^(\d{1,2})\s*[:：]\s*(\d{2})$/;
const WEEKDAY_MAP: Record<string, number> = {
  日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6,
};

function parseTime(text: string): { hour: number; minute: number } | null {
  const m = TIME_RE.exec(text.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  return { hour, minute };
}

function parseWeekdays(text: string): number[] | null {
  const cleaned = text.replace(/曜日?|[\s、,・/／]+/g, '');
  if (!cleaned) return null;
  const days = new Set<number>();
  for (const ch of cleaned) {
    const day = WEEKDAY_MAP[ch];
    if (day === undefined) return null;
    days.add(day);
  }
  return days.size > 0 ? [...days].sort((a, b) => a - b) : null;
}

/** 定刻の指定1つ（「毎日 08:00」「平日 9:30」「毎週月水 08:00」「毎月1日 08:00」「08:00」）を読む */
export function parseScheduleSpec(raw: string): ParsedSchedule | null {
  const s = raw.trim().replace(/\s+/g, ' ');
  if (!s) return null;

  // 1. 時刻のみ（例: 08:00 / 8:00）→ 毎日扱い
  const timeOnly = parseTime(s);
  if (timeOnly) return { raw: s, ...timeOnly };

  // 2. 末尾の時刻を取り出す
  const lastSpace = s.lastIndexOf(' ');
  const splitMatch = lastSpace !== -1
    ? [s.slice(0, lastSpace).trim(), s.slice(lastSpace + 1).trim()]
    : /^(毎日|平日|土日|週末|毎週.+?|毎月\d{1,2}日?)(\d{1,2}[:：]\d{2})$/.exec(s)?.slice(1);
  if (!splitMatch) return null;

  const [spec, timePart] = splitMatch;
  const time = parseTime(timePart);
  if (!time) return null;

  if (spec === '毎日') return { raw: s, ...time };
  if (spec === '平日') return { raw: s, ...time, daysOfWeek: [1, 2, 3, 4, 5] };
  if (spec === '土日' || spec === '週末') return { raw: s, ...time, daysOfWeek: [0, 6] };

  const weeklyMatch = /^毎週\s*(.+)$/.exec(spec);
  if (weeklyMatch) {
    const daysOfWeek = parseWeekdays(weeklyMatch[1]);
    return daysOfWeek ? { raw: s, ...time, daysOfWeek } : null;
  }

  const monthlyMatch = /^毎月\s*(\d{1,2})日?$/.exec(spec);
  if (monthlyMatch) {
    const dayOfMonth = Number(monthlyMatch[1]);
    if (dayOfMonth >= 1 && dayOfMonth <= 31) return { raw: s, ...time, dayOfMonth };
    return null;
  }

  // 「月水金 08:00」のように「毎週」を省略した曜日指定も許容する
  const bareWeekdays = parseWeekdays(spec);
  if (bareWeekdays) return { raw: s, ...time, daysOfWeek: bareWeekdays };

  return null;
}

/** project の「# setting」本文から定刻指定をすべて読み取る（Skill を指定した行は除く） */
export function parseScheduleConditions(conditionsText: string): ScheduleParseResult {
  const schedules: ParsedSchedule[] = [];
  const invalidLines: string[] = [];
  for (const line of conditionsText.split(/\r?\n/)) {
    const m = SCHEDULE_LINE_RE.exec(line);
    if (!m) continue;
    // [skill:ID] のある行は Skill の定刻（skill/skillSchedule.ts）。ハーネスの起動には使わない
    if (/\[skill:/.test(m[1])) continue;
    const parsed = parseScheduleSpec(m[1]);
    if (parsed) schedules.push(parsed);
    else invalidLines.push(line.trim());
  }
  return { schedules, invalidLines };
}

/** スロット文字列 YYYY-MM-DD HH:mm */
export function formatScheduleSlot(date: Date, hour: number, minute: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${formatLocalDate(date)} ${pad(hour)}:${pad(minute)}`;
}

function matchesDate(schedule: ParsedSchedule, date: Date): boolean {
  if (schedule.daysOfWeek && !schedule.daysOfWeek.includes(date.getDay())) return false;
  if (schedule.dayOfMonth !== undefined && schedule.dayOfMonth !== date.getDate()) return false;
  return true;
}

/**
 * 今日（now の日付）の定刻のうち、すでに時刻を迎えていて、まだ未実行の最新スロットを返す。
 * 1日に複数時刻が過ぎていた場合も、最新のスロット1件だけを返す（連発を防ぐため）。
 */
export function findDueScheduleSlot(
  schedules: ParsedSchedule[],
  now: Date,
  lastRunSlot?: string | null,
): { slot: string; schedule: ParsedSchedule } | null {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let latest: { slot: string; schedule: ParsedSchedule } | null = null;

  for (const schedule of schedules) {
    if (!matchesDate(schedule, now)) continue;
    const targetMinutes = schedule.hour * 60 + schedule.minute;
    if (targetMinutes > nowMinutes) continue;
    const slot = formatScheduleSlot(now, schedule.hour, schedule.minute);
    if (!latest || slot > latest.slot) latest = { slot, schedule };
  }

  if (!latest) return null;
  if (lastRunSlot && latest.slot <= lastRunSlot) return null;
  return latest;
}
