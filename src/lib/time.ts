/** Lagos wall-clock time, held as whole minutes. Nigeria keeps one clock all year (UTC+1). */
export type Minute = number;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DAY = 1440;

/** Reads yyyy-mm-dd and hh:mm. Returns null for anything that is not a real date and time. */
export function parse(date: string, time: string): Minute | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!d || !t) return null;
  const ms = Date.UTC(+d[1]!, +d[2]! - 1, +d[3]!, +t[1]!, +t[2]!);
  return isoDate(ms / 60000) === date ? ms / 60000 : null;
}

export function at(date: string, time: string): Minute {
  const value = parse(date, time);
  if (value === null) throw new Error(`Bad date or time: ${date} ${time}`);
  return value;
}

export const lagosNow = (ms: number = Date.now()): Minute => Math.floor(ms / 60000) + 60;

const asDate = (m: Minute) => new Date(m * 60000);
export const isoDate = (m: Minute) => asDate(m).toISOString().slice(0, 10);
export const hhmm = (m: Minute) => asDate(m).toISOString().slice(11, 16);
export const compact = (m: Minute) => isoDate(m).replace(/-/g, '');
export const minuteOfDay = (m: Minute) => ((m % DAY) + DAY) % DAY;
export const sameDay = (a: Minute, b: Minute) => Math.floor(a / DAY) === Math.floor(b / DAY);

/** Mon 21 Sep */
export function shortDay(m: Minute): string {
  const d = asDate(m);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
/** Mon 21 Sep 2026 */
export const longDay = (m: Minute) => `${shortDay(m)} ${asDate(m).getUTCFullYear()}`;
/** Mon 21 Sep 06:45 */
export const dayTime = (m: Minute) => `${shortDay(m)} ${hhmm(m)}`;
/** The time alone, or with its day when that differs from the day of `ref`. */
export const timeFrom = (m: Minute, ref: Minute) => (sameDay(m, ref) ? hhmm(m) : dayTime(m));

const FULL_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const FULL_MONTHS = [
  ...['January', 'February', 'March', 'April', 'May', 'June'],
  ...['July', 'August', 'September', 'October', 'November', 'December'],
];
/** 21 September 2026 */
export function letterDay(m: Minute): string {
  const d = asDate(m);
  return `${d.getUTCDate()} ${FULL_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/** Monday, 21 September 2026 */
export const letterDate = (m: Minute) => `${FULL_DAYS[asDate(m).getUTCDay()]}, ${letterDay(m)}`;
/** 10 hours 5 minutes */
export function spell(minutes: number): string {
  const n = Math.abs(minutes);
  const say = (x: number, unit: string) => (x > 0 ? `${x} ${unit}${x === 1 ? '' : 's'}` : '');
  return [say(Math.floor(n / 60), 'hour'), say(n % 60, 'minute')].filter(Boolean).join(' ') || '0 minutes';
}

/** 10 h 5 min */
export function duration(minutes: number): string {
  const n = Math.abs(minutes);
  const h = Math.floor(n / 60);
  const m = n % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export const compactToIso = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
/** yyyymmddhhmm, as used in result links. */
export const stamp = (m: Minute) => `${compact(m)}${hhmm(m).replace(':', '')}`;
export function unstamp(s: string | null | undefined): Minute | null {
  if (!s || !/^\d{12}$/.test(s)) return null;
  return parse(compactToIso(s), `${s.slice(8, 10)}:${s.slice(10, 12)}`);
}
