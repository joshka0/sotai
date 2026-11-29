/**
 * Pure display helpers for the page-history panel. PageHistoryEntry only
 * carries a full sha and an ISO date (see shared/contracts.ts) — "short
 * sha" and "relative date" are client-side presentation, computed here so
 * they're independently testable.
 */
import i18next from 'i18next';
import { dateLocale } from './formatDate';
import { t } from './i18n/register';
import './i18n/register';

export function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

/**
 * "just now" / "5 minutes ago" / "3 hours ago" / "2 days ago", falling back
 * to a plain localized date past ~30 days. `now` is injectable for tests;
 * defaults to the real clock. Round 10: plurals resolve from `count` via
 * i18next's own CLDR-driven plural rule for the current language (uk
 * needs one/few/many/other, en needs one/other — see app/i18n/*.json's
 * history.*Ago_* keys), and the date fallback follows the current language too.
 */
export function formatRelativeDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const diffSec = Math.round((now.getTime() - date.getTime()) / 1000);

  if (diffSec < 60) return t('history.justNow');

  const diffMin = Math.round(diffSec / 60);

  if (diffMin < 60) return t('history.minutesAgo', { count: diffMin });

  const diffHour = Math.round(diffMin / 60);

  if (diffHour < 24) return t('history.hoursAgo', { count: diffHour });

  const diffDay = Math.round(diffHour / 24);

  if (diffDay < 30) return t('history.daysAgo', { count: diffDay });

  return date.toLocaleDateString(dateLocale(i18next.language), { day: 'numeric', month: 'short', year: 'numeric' });
}

type DiffLine = { kind: 'same' | 'add' | 'remove'; text: string };

/** Small line-level LCS diff: enough context to see exactly what one history entry changed. */
export function diffLines(before: string, after: string): DiffLine[] {
  const left = before.split('\n');
  const right = after.split('\n');

  if (left.length * right.length > 1_000_000) {
    return [
      ...left.map((text) => ({ kind: 'remove' as const, text })),
      ...right.map((text) => ({ kind: 'add' as const, text })),
    ];
  }

  const lcs = Array.from({ length: left.length + 1 }, () => new Uint32Array(right.length + 1));

  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      lcs[i][j] = left[i] === right[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;

  while (i < left.length || j < right.length) {
    if (i < left.length && j < right.length && left[i] === right[j]) {
      result.push({ kind: 'same', text: left[i++] });
      j++;
    } else if (j < right.length && (i === left.length || lcs[i][j + 1] >= lcs[i + 1][j])) {
      result.push({ kind: 'add', text: right[j++] });
    } else {
      result.push({ kind: 'remove', text: left[i++] });
    }
  }

  return result;
}

/** Formats a byte count for people: 1.4 MB, 820 KB. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;

  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
