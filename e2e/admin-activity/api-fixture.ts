// Shared setup of the server cases (api-*.spec.ts): the real server and database of the `api` label, the people,
// spaces and pages that every file uses, and the helpers that more than one case needs. Each spec file calls
// setUpApiFixture() once; the server and the fixtures outlive Playwright's workers (harness.ts `session`).
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from '@playwright/test';
import { Stack, unique, type AuditRow } from './harness.ts';
import { World, type ActivityList, type Person } from './world.ts';

export const stack = new Stack('api');

export const w = new World(stack);

export let viewer: Person;

export let editor: Person;

export let spaceAdmin: Person;

export let admin2: Person;

export let spaceA: { id: string; slug: string };

export let spaceB: { id: string; slug: string };

export let pageA: string;

export let pageB: string;

export const day = (iso: string) => new Date(iso);

export const ids = (items: { id: string }[]) => items.map((i) => i.id);

export const sameInstant = (isoText: string, date: Date) => new Date(isoText).getTime() === date.getTime();

export const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

export const SQL_LEAK = /syntax error|pg_catalog|postgres|relation "|\bSELECT\b|\bFROM audit_log|stack|node_modules|\.ts:\d+/i;

/** Waits until the audit writes of the admin's earlier requests have landed (they are fire-and-forget). */
export async function quiet(actorId: string) {
  let last = -1;
  let stable = 0;
  const deadline = Date.now() + 15_000;

  while (Date.now() < deadline) {
    const n = (await stack.viewEvents(actorId)).length;
    stable = n === last ? stable + 1 : 0;
    last = n;

    if (stable >= 4) return n;
    await delay(150);
  }

  assert.fail('activity.viewed rows keep growing without requests');
}

// The sequence, not max(id): L03 stores ids above 2^53, and rows written later still take the next sequence value.
export const maxAuditId = async () => (await stack.sql<{ m: string }>('SELECT last_value::text AS m FROM audit_log_id_seq'))[0]!.m;

export function mustList(wire: { status: number; body: any; text: string }, label: string): ActivityList {
  assert.equal(wire.status, 200, `${label}: ${wire.status} ${wire.text.slice(0, 200)}`);
  assert.ok(Array.isArray(wire.body?.items), `${label}: items must be an array`);
  assert.ok(wire.body.nextCursor === null || typeof wire.body.nextCursor === 'string', `${label}: nextCursor is a string or null`);

  return wire.body;
}

export const withoutViews = <T extends { action: string }>(rows: T[]) => rows.filter((r) => r.action !== 'activity.viewed');

/** One-time-per-file hooks: the server and the people exist before the first case of the file. */
export function setUpApiFixture() {
  test.beforeAll(async () => {
    test.setTimeout(900_000);
    // Playwright replaces its worker after a failed test: the server and these fixtures outlive the worker (harness.ts `session`).
    ({ viewer, editor, spaceAdmin, admin2, spaceA, spaceB, pageA, pageB } = await stack.session(w, async () => {
      await w.bootstrap();
      const tag = unique();
      const a = await w.space(`Atlas ${tag}`);
      const b = await w.space(`Atlas ${tag} Labs`); // its slug starts with the slug of the first
      assert.ok(b.slug.startsWith(a.slug) && b.slug !== a.slug, `fixture: slugs share a prefix (${a.slug}, ${b.slug})`);
      const [viewer, editor, spaceAdmin, admin2] = [await w.person('viewer'), await w.person('editor'), await w.person('spaceadmin'), await w.otherAdmin('admintwo')];
      await w.grant(a.id, viewer, 'viewer');
      await w.grant(a.id, editor, 'editor');
      await w.grant(a.id, spaceAdmin, 'manager');
      await w.grant(b.id, spaceAdmin, 'manager');

      return { viewer, editor, spaceAdmin, admin2, spaceA: a, spaceB: b, pageA: await w.page(a, 'Roadmap'), pageB: await w.page(b, 'Runbook') };
    }));
  });
  // No afterAll: the files of this project share one Stack, and its pool ends when the process is idle.
}

/** One CSV cell equals the original text, or the original behind a single protective character when it could start a formula. */
export const FORMULA_START = /^[=+\-@\t\r]/;

export function sameCell(cell: string, original: string) {
  if (cell === original) return true;

  return FORMULA_START.test(original) && cell.length === original.length + 1 && cell.endsWith(original) && !FORMULA_START.test(cell);
}

export const eventText = (row: AuditRow) => JSON.stringify([row.target, row.meta]);
