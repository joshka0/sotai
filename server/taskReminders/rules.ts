/**
 * The decisions of task due reminders (docs/design/task-reminders.md), without
 * I/O: the caller passes the instant. Local dates read the time-zone database
 * of the runtime (Intl).
 */
import { personUsernames } from '../../shared/person.js';

/** A reminder is sent at this local hour of its due date, or later that day. */
export const REMINDER_HOUR = 9;

/** The retry delay doubles per failed attempt up to this many minutes. */
export const RETRY_CAP_MINUTES = 30;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A YAML date reaches the index as midnight UTC (gray-matter parses it to a Date); properties.ts reads it back as a date too. */
const YAML_DATE = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?Z$/;

const DATE_TIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/i;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string): Intl.DateTimeFormat {
  let format = formatters.get(zone);

  if (!format) {
    format = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
    formatters.set(zone, format);
  }

  return format;
}

/** The IANA zone as the runtime names it; throws a RangeError for a zone it does not know. */
export function canonicalZone(zone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone;
}

/** The local date (`YYYY-MM-DD`) and hour of an instant in `zone`. */
export function localTime(instant: number, zone: string): { date: string; hour: number } {
  const parts = Object.fromEntries(formatter(zone).formatToParts(instant).map((part) => [part.type, part.value]));

  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/** The date reminders are inserted for at `instant`, or null before the reminder hour. */
export function reminderDate(instant: number, zone: string): string | null {
  const { date, hour } = localTime(instant, zone);

  return hour >= REMINDER_HOUR ? date : null;
}

/** `date` plus `days` calendar days. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);

  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function isCalendarDate(date: string): boolean {
  return DATE.test(date) && addDays(date, 0) === date;
}

/**
 * The due date of a `due` value: a date is itself; a date-time with an offset
 * is its local date in `zone`; a date-time without one is already local. Any
 * other value (text, a number, an impossible date) has no due date.
 */
export function dueDateOf(value: unknown, zone: string): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const plain = DATE.test(text) ? text : YAML_DATE.exec(text)?.[1];

  if (plain !== undefined) return isCalendarDate(plain) ? plain : null;
  const match = DATE_TIME.exec(text);

  if (!match || !isCalendarDate(match[1])) return null;
  const [, date, time, offset] = match;

  if (offset === undefined) return date;
  const normalized = offset.toUpperCase() === 'Z' ? 'Z' : offset.replace(/^([+-]\d{2}):?(\d{2})$/, '$1:$2');
  const instant = Date.parse(`${date}T${time}${normalized}`);

  return Number.isFinite(instant) ? localTime(instant, zone).date : null;
}

/** Done states as compared: trimmed, lower case. */
export function normalizeState(state: string): string {
  return state.trim().toLowerCase();
}

/** A task is open unless its `state` is a done state. A missing or non-text state is open. */
export function isOpen(state: unknown, doneStates: ReadonlySet<string>): boolean {
  return typeof state !== 'string' || !doneStates.has(normalizeState(state));
}

/** Every username named in a `person` property of the front matter, each once. */
export function assignedUsernames(frontmatter: Record<string, unknown>, personKeys: readonly string[]): string[] {
  return [...new Set(personKeys.flatMap((key) => personUsernames(frontmatter[key])))];
}

/** Whether the front matter asks for a reminder of its assignees on `date`. */
export function remindsOn(frontmatter: Record<string, unknown>, date: string, zone: string, doneStates: ReadonlySet<string>): boolean {
  return dueDateOf(frontmatter.due, zone) === date && isOpen(frontmatter.state, doneStates);
}

/** Minutes until the next attempt, given the attempt count after the failure: 2, 4, 8, 16, then 30. */
export function retryDelayMinutes(attempts: number): number {
  return Math.min(2 ** attempts, RETRY_CAP_MINUTES);
}
