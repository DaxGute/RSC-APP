/**
 * America/Los_Angeles civil-time helpers.
 * Calendar dates, daily aggregation windows, and hourly slots use Pacific time,
 * including 23-hour and 25-hour daylight-saving days.
 */

export const PACIFIC_TIME_ZONE = 'America/Los_Angeles';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export type PacificParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const pacificFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: PACIFIC_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function pad2(value: number): string {
  return `${value}`.padStart(2, '0');
}

function partNumber(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  const raw = parts.find((part) => part.type === type)?.value;
  const value = Number(raw);
  return Number.isFinite(value) ? value : Number.NaN;
}

/** Pacific wall-clock parts for an instant. */
export function pacificParts(date: Date): PacificParts {
  const parts = pacificFormatter.formatToParts(date);
  const hourRaw = partNumber(parts, 'hour');
  return {
    year: partNumber(parts, 'year'),
    month: partNumber(parts, 'month'),
    day: partNumber(parts, 'day'),
    hour: hourRaw === 24 ? 0 : hourRaw,
    minute: partNumber(parts, 'minute'),
    second: partNumber(parts, 'second'),
  };
}

/** Pacific calendar day as `YYYY-MM-DD`. */
export function dateKeyPacific(date: Date): string {
  const parts = pacificParts(date);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

/** Pacific calendar month as `YYYY-MM`. */
export function monthKeyPacific(date: Date): string {
  const parts = pacificParts(date);
  return `${parts.year}-${pad2(parts.month)}`;
}

/** Pacific hour of day, 0–23. */
export function pacificHour(date: Date): number {
  return pacificParts(date).hour;
}

function parseDayKey(dayKey: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/**
 * Convert a Pacific wall time to a UTC instant.
 * Ambiguous fall-back hours resolve to the first occurrence.
 * Missing spring-forward hours resolve to the next valid instant.
 */
export function pacificWallTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  millisecond = 0,
): number {
  let utc = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  for (let i = 0; i < 4; i += 1) {
    const parts = pacificParts(new Date(utc));
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, 0);
    const desired = Date.UTC(year, month - 1, day, hour, minute, second, 0);
    const delta = desired - asUtc;
    if (delta === 0) return utc + millisecond;
    utc += delta;
  }
  return utc + millisecond;
}

/** UTC ms of Pacific midnight at the start of `dayKey`. */
export function pacificDayStartMs(dayKey: string): number | null {
  const parsed = parseDayKey(dayKey);
  if (!parsed) return null;
  return pacificWallTimeToUtcMs(parsed.year, parsed.month, parsed.day, 0, 0, 0, 0);
}

/** Inclusive Pacific day bounds as ISO strings. */
export function pacificDayBoundsIso(dayKey: string): { startIso: string; endIso: string } | null {
  const startMs = pacificDayStartMs(dayKey);
  const nextKey = addPacificDays(dayKey, 1);
  const endMs = nextKey ? pacificDayStartMs(nextKey) : null;
  if (startMs == null || endMs == null) return null;
  return {
    startIso: new Date(startMs).toISOString(),
    endIso: new Date(endMs - 1).toISOString(),
  };
}

/** Shift a Pacific `YYYY-MM-DD` key by whole calendar days. */
export function addPacificDays(dayKey: string, days: number): string | null {
  const parsed = parseDayKey(dayKey);
  if (!parsed || !Number.isFinite(days)) return null;
  const noonMs = pacificWallTimeToUtcMs(parsed.year, parsed.month, parsed.day, 12, 0, 0, 0);
  return dateKeyPacific(new Date(noonMs + days * DAY_MS));
}

/** Pacific day key for today minus `daysAgo`. */
export function pacificDayKeyFromOffset(daysAgo: number, now = new Date()): string {
  const today = dateKeyPacific(now);
  return addPacificDays(today, -daysAgo) ?? today;
}

/**
 * Parse an ISO timestamp into a Pacific `YYYY-MM-DD` key.
 * Date-only values keep the civil date; timestamps convert into Pacific time.
 */
export function dateKeyFromIsoPacific(iso: string): string | null {
  if (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  return dateKeyPacific(date);
}

/** Hour-top ISO strings covering one Pacific calendar day, including DST length changes. */
export function generatePacificCalendarDayHourlySlotIsos(dayKey: string): string[] {
  const startMs = pacificDayStartMs(dayKey);
  const nextKey = addPacificDays(dayKey, 1);
  const endMs = nextKey ? pacificDayStartMs(nextKey) : null;
  if (startMs == null || endMs == null) return [];
  const out: string[] = [];
  for (let t = startMs; t < endMs; t += HOUR_MS) {
    out.push(new Date(t).toISOString());
  }
  return out;
}

/**
 * Floor an instant to the start of its Pacific hour.
 * Pacific offsets are whole hours, so this matches the UTC hour boundary.
 */
export function alignPacificMsDownToHour(ms: number): number {
  return Math.floor(ms / HOUR_MS) * HOUR_MS;
}

/** Same Pacific clock hour as `templateSlotIso` on `dayKey`. */
export function slotIsoOnPacificDayKey(templateSlotIso: string, dayKey: string): string {
  const slot = new Date(templateSlotIso);
  if (!Number.isFinite(slot.getTime())) return templateSlotIso;
  const parsed = parseDayKey(dayKey);
  if (!parsed) return templateSlotIso;
  const hour = pacificHour(slot);
  return new Date(pacificWallTimeToUtcMs(parsed.year, parsed.month, parsed.day, hour, 0, 0, 0)).toISOString();
}

/** Pacific day keys from `now` back through `dayCount - 1` days. */
export function rollingPacificDayKeys(now = new Date(), dayCount = 7): string[] {
  const keys: string[] = [];
  const today = dateKeyPacific(now);
  for (let offset = 0; offset < dayCount; offset += 1) {
    const key = addPacificDays(today, -offset);
    if (key) keys.push(key);
  }
  return keys;
}

/** Trailing Pacific day keys ending today, oldest first. */
export function trailingPacificDayKeys(dayCount: number, now = new Date()): string[] {
  return rollingPacificDayKeys(now, dayCount).reverse();
}

/** All Pacific `YYYY-MM-DD` keys in a calendar month (`YYYY-MM`). */
export function enumeratePacificDaysInMonth(monthKey: string): string[] {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return [];
  const startKey = `${monthKey}-01`;
  const out: string[] = [];
  let cursor: string | null = startKey;
  while (cursor && cursor.startsWith(`${monthKey}-`)) {
    out.push(cursor);
    cursor = addPacificDays(cursor, 1);
  }
  return out;
}

/** Days in a Pacific calendar month. */
export function pacificDaysInMonth(year: number, monthOneBased: number): number {
  return enumeratePacificDaysInMonth(`${year}-${pad2(monthOneBased)}`).length;
}

/** Instant at Pacific midnight on the first day of the month containing `date`. */
export function pacificMonthStartDate(date: Date): Date {
  const parts = pacificParts(date);
  return new Date(pacificWallTimeToUtcMs(parts.year, parts.month, 1, 0, 0, 0, 0));
}

/** Instant at Pacific midnight on `year-month-day`. */
export function pacificDateFromYmd(year: number, monthOneBased: number, day: number): Date {
  return new Date(pacificWallTimeToUtcMs(year, monthOneBased, day, 0, 0, 0, 0));
}
