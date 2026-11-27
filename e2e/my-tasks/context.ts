// The shared helpers of the sotai_list_my_tasks checks: the expected values of the
// specimens and the assertions that read an answer. Expected values come from
// the fixture specimens and the rules as the failure list states them, never
// from the answer under test.

import assert from 'node:assert/strict';
import { z } from 'zod';
import type { Fixture } from './fixtures.ts';
import { KIRITIMATI, PAGO, type Answer, type Kit, type Page, type Task } from './world.ts';

export interface Case {
  id: string;
  name: string;
  run: () => Promise<void>;
}

export type Phase = 'pago' | 'kiritimati' | 'shipped';

/** The due date each listed specimen of Alice must carry, by zone. */
export function expectedDue(key: string, zone: string): string {
  const fixed: Record<string, string> = {
    basic: '2027-03-10',
    restrictedGranted: '2027-03-11',
    mixedCase: '2027-03-12',
    listOnce: '2027-03-13',
    inProgress: '2027-03-14',
    shipped: '2027-03-14',
    numberState: '2027-03-15',
    listState: '2027-03-15',
    textDate: '2027-03-16',
    trashed: '2027-03-17',
    localTime: '2027-03-20',
    yamlDate: '2027-03-22',
    sortBeta: '2027-04-10',
    sortAlpha1: '2027-04-10',
    sortAlpha2: '2027-04-10',
    sortOps: '2027-04-10',
    window1: '2027-05-01',
    window2: '2027-05-02',
    window3: '2027-05-03',
    window4: '2027-05-04',
    longAgo: '2020-01-15',
  };

  if (key in fixed) return fixed[key];

  // 05:00Z is 18:00 the day before in Pago Pago and 19:00 the same day in Kiritimati; 12:00Z is 01:00 and 02:00 the next day.
  const zoned: Record<string, Record<string, string>> = {
    offsetZ: { [PAGO]: '2027-03-19', [KIRITIMATI]: '2027-03-20' },
    offsetCompact: { [PAGO]: '2027-03-19', [KIRITIMATI]: '2027-03-20' },
    offsetNoon: { [PAGO]: '2027-03-20', [KIRITIMATI]: '2027-03-21' },
  };

  if (key in zoned) return zoned[key][zone];
  throw new Error(`no expected due for ${key}`);
}

export function context(kit: Kit, f: Fixture, phase: Phase) {
  const c = kit.c;
  const zone = phase === 'kiritimati' ? KIRITIMATI : PAGO;
  const relative = ['pagoYesterday', 'pagoToday', 'kiriToday', 'kiriTomorrow'];
  const dueOf = (key: string, written: Map<string, string>) => (relative.includes(key) ? written.get(key)! : expectedDue(key, zone));
  const url = (page: Page) => `${c.base}/s/${encodeURIComponent(page.space)}/p/${encodeURIComponent(page.id)}`;
  const alice = () => kit.list(f.tokens.alicePat);
  const has = (answer: Answer, page: Page) => answer.tasks.filter((task) => task.id === page.id).length;

  const absentFrom = (answer: Answer, pages: Page[], label: string) => {
    for (const page of pages) assert.equal(has(answer, page), 0, `${label}: "${page.title}" must not be listed`);
  };

  const presentIn = (answer: Answer, pages: Page[], label: string) => {
    for (const page of pages) assert.equal(has(answer, page), 1, `${label}: "${page.title}" must be listed once`);
  };

  const task = (answer: Answer, page: Page): Task => {
    const found = answer.tasks.find((entry) => entry.id === page.id);
    assert.ok(found, `"${page.title}" must be listed`);

    return found;
  };

  /** The due dates written into the row-16 pages, read back from the page index, not from the answer. */
  const writtenDues = async () => {
    const out = new Map<string, string>();

    // Written as plain dates; the index holds a YAML date as midnight UTC.
    for (const key of relative)
      out.set(
        key,
        z
          .string()
          .parse((await kit.frontmatter(f.listed[key])).due)
          .slice(0, 10),
      );

    return out;
  };

  /** Alice's whole expected list: every listed specimen, with its due date, state and order. */
  const aliceOracle = async () => {
    const written = await writtenDues();
    const rows = Object.entries(f.listed).map(([key, page]) => ({ key, page, due: dueOf(key, written) }));
    const state: Record<string, string> = { inProgress: 'In progress', ...(phase === 'shipped' ? {} : { shipped: 'Shipped' }) };
    const visible = phase === 'shipped' ? rows.filter((row) => row.key !== 'shipped') : rows;
    visible.sort((a, b) => cmp(a.due, b.due) || cmp(a.page.space, b.page.space) || cmp(a.page.title, b.page.title) || cmp(a.page.id, b.page.id));

    return visible.map((row) => ({
      id: row.page.id,
      space: row.page.space,
      title: row.page.title,
      path: row.page.path,
      url: url(row.page),
      due: row.due,
      state: state[row.key] ?? null,
    }));
  };

  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

  const validationError = async (args: Record<string, unknown>, label: string) => {
    const result = await kit.call(f.tokens.alicePat, args);
    assert.equal(result.isError, true, `${label}: must be refused`);
    assert.match(result.text, /Input validation error/, `${label}: refused by input validation, not by another guard`);
    assert.equal(result.structured, undefined, `${label}: a refusal carries no structured content`);
  };

  return { kit, f, c, zone, relative, url, alice, has, absentFrom, presentIn, task, writtenDues, aliceOracle, validationError };
}

export type Context = ReturnType<typeof context>;

/** Bob's expected list in order: his backlog, the two pages assigned only to him, and the shared assignment. */
export async function bobOracle(kit: Kit, f: Fixture): Promise<string[]> {
  const rows: { id: string; space: string; title: string; due: string }[] = [];

  for (const page of [...f.limitPages, f.absent.bobOnly, f.absent.bobMentionsAlice, f.listed.listOnce]) {
    const due = (await kit.frontmatter(page)).due;
    rows.push({ id: page.id, space: page.space, title: page.title, due: String(due).slice(0, 10) });
  }

  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  rows.sort((a, b) => cmp(a.due, b.due) || cmp(a.space, b.space) || cmp(a.title, b.title) || cmp(a.id, b.id));

  return rows.map((row) => row.id);
}
