export const AUDIT_DAY_MS = 86_400_000;

export const SPACE_TARGET_ACTIONS = ['access.admin_read', 'assistant.space_key_set', 'assistant.space_key_removed'];

export function auditRetentionCutoff(nowMs: number): number {
  return nowMs - 365 * AUDIT_DAY_MS;
}

export function mayReadActivity(user: { isAdmin?: boolean; disabled?: boolean; isSystem?: boolean } | null | undefined, viaToken: boolean): boolean {
  return Boolean(user?.isAdmin && !user.disabled && !user.isSystem && !viaToken);
}

export interface ActivityFilters {
  actorId?: string;
  action?: string;
  space?: string;
  pageId?: string;
  from?: string;
  toExclusive?: string;
}

export interface ActivityQuery extends ActivityFilters {
  limit: number;
  before?: { at: string; id: string };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ULID = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;

const invalid = (): never => { throw new Error('Invalid Activity filters'); };

function date(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return invalid();
  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return invalid();

  return parsed;
}

export function activityCursor(at: string, id: string): string {
  return JSON.stringify({ at, id });
}

export function parseActivityQuery(input: unknown, exporting = false): ActivityQuery {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return invalid();
  const entries = Object.entries(input);

  const text = (key: string): string | undefined => {
    const value: unknown = entries.find(([name]) => name === key)?.[1];

    if (value === undefined || value === '') return undefined;

    if (typeof value !== 'string' || value.length > 4096 || value.includes('\u0000')) return invalid();

    return value;
  };

  const actorId = text('actorId'), action = text('action'), space = text('space'), pageId = text('pageId');

  if (actorId && !UUID.test(actorId)) return invalid();

  if (pageId && !ULID.test(pageId)) return invalid();
  const from = text('from'), to = text('to');
  const start = from ? date(from).toISOString() : undefined;
  const end = to ? new Date(date(to).getTime() + AUDIT_DAY_MS).toISOString() : undefined;

  if (start && end && start >= end) return invalid();
  const rawLimit = exporting ? undefined : text('limit');
  const limit = rawLimit === undefined ? 50 : Number(rawLimit);

  if (rawLimit !== undefined && !/^\d+$/.test(rawLimit) || !Number.isInteger(limit) || limit < 1 || limit > 200) return invalid();
  let before: ActivityQuery['before'];
  const rawCursor = exporting ? undefined : text('cursor');

  if (rawCursor) {
    let cursor: unknown;

    try { cursor = JSON.parse(rawCursor); } catch { return invalid(); }

    if (!cursor || typeof cursor !== 'object' || !('at' in cursor) || !('id' in cursor)) return invalid();
    const { at, id } = cursor;

    if (typeof at !== 'string' || typeof id !== 'string' || !/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n
      || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3,6}Z$/.test(at) || !Number.isFinite(Date.parse(at))) return invalid();
    date(at.slice(0, 10));
    before = { at, id };
  }

  return { actorId, action, space, pageId, from: start, toExclusive: end, limit, before };
}

export function activityCsvCell(value: string): string {
  const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;

  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
