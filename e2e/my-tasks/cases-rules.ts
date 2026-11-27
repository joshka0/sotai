// The rule checks of the sotai_list_my_tasks gate: states, due dates, time zones,
// order, the window and the limit (failure-list rows 12-20).

import assert from 'node:assert/strict';
import { KIRITIMATI, PAGO, ids, sleepUntilStable, todayIn, type Answer } from './world.ts';
import { bobOracle, expectedDue, type Case, type Context } from './context.ts';

export function ruleCases(x: Context): Case[] {
  const { kit, f, zone, alice, absentFrom, task, writtenDues, aliceOracle, validationError, relative } = x;

  return [
    { id: 'R12', name: 'a done state in any case or padded is absent; other states are listed as written', run: async () => {
      const answer = await alice();
      absentFrom(answer, [f.absent.stateDone, f.absent.stateLower, f.absent.statePadded, f.absent.stateClosed, f.absent.stateCancelled], 'done state');
      assert.equal(task(answer, f.listed.inProgress).state, 'In progress');
      assert.equal(task(answer, f.listed.shipped).state, 'Shipped');
    } },
    { id: 'R13', name: 'a number or list state is open and reported as null', run: async () => {
      const answer = await alice();
      assert.equal(task(answer, f.listed.numberState).state, null);
      assert.equal(task(answer, f.listed.listState).state, null);
    } },
    { id: 'R14', name: 'a missing, text or impossible due date is absent; a date written as text counts', run: async () => {
      const answer = await alice();
      absentFrom(answer, [f.absent.noDue, f.absent.textDue, f.absent.impossibleDue], 'no due date');
      assert.equal(task(answer, f.listed.textDate).due, '2027-03-16');
    } },
    { id: 'R15', name: `date-times read in ${zone}: an offset that changes the day converts; a YAML date keeps its date`, run: async () => {
      const answer = await alice();

      for (const key of ['offsetZ', 'offsetCompact', 'offsetNoon', 'yamlDate']) assert.equal(task(answer, f.listed[key]).due, expectedDue(key, zone), key);
    } },
    // Beyond the failure list: RED on 09894765. Sotai writes the value unquoted, YAML reads it as UTC, and the zone shifts it.
    { id: 'R15.local', name: `a date-time without an offset is a local time in ${zone}: its date stays (docs/MCP.md, rules.ts dueDateOf)`, run: async () => {
      const found = task(await alice(), f.listed.localTime);
      assert.equal(found.due, '2027-03-20', `written as 2027-03-20T23:30:00 through the properties API; the index holds ${JSON.stringify((await kit.frontmatter(f.listed.localTime)).due)}`);
    } },
    { id: 'R16', name: `overdue means due before today in ${zone}`, run: () => sleepUntilStable([zone], async () => {
      const answer = await alice();
      const today = todayIn(zone);
      const written = await writtenDues();

      for (const entry of answer.tasks) assert.equal(entry.overdue, entry.due < today, `"${entry.title}" due ${entry.due}, today ${today}`);
      const flags = relative.map((key) => task(answer, f.listed[key]).overdue);
      assert.ok(flags.includes(true) && flags.includes(false), 'non-vacuous: some row-16 pages are overdue and some are not');
      assert.equal(task(answer, f.listed.longAgo).overdue, true);

      if (zone === KIRITIMATI) assert.equal(task(answer, f.listed.pagoToday).overdue, written.get('pagoToday')! < todayIn(KIRITIMATI), 'a date that is today in Pago Pago is past in Kiritimati');

      if (written.get('pagoToday') === todayIn(PAGO) && zone === PAGO) {
        assert.equal(task(answer, f.listed.pagoToday).overdue, false, 'due today is not overdue');
        assert.equal(task(answer, f.listed.pagoYesterday).overdue, true, 'due yesterday is overdue');
      }
    }) },
    { id: 'R17', name: 'the order is due, then space, title and id, and the same on every call', run: () => sleepUntilStable([zone], async () => {
      const first = await alice();
      // R15.local owns the due date of the local-time page; the order is checked without it.
      const expected = (await aliceOracle()).filter((entry) => entry.id !== f.listed.localTime.id);
      assert.deepEqual(first.tasks.filter((entry) => entry.id !== f.listed.localTime.id).map(({ overdue: _overdue, ...rest }) => rest), expected);
      assert.deepEqual(await alice(), first, 'a second call answers the same');
    }) },
    { id: 'R18', name: 'dueFrom and dueTo are inclusive at both ends; dueFrom after dueTo is an error', run: async () => {
      const window = async (args: Record<string, unknown>) => ids(await kit.list(f.tokens.alicePat, args));
      assert.deepEqual(await window({ dueFrom: '2027-05-02', dueTo: '2027-05-03' }), [f.listed.window2.id, f.listed.window3.id]);
      assert.deepEqual(await window({ dueFrom: '2027-05-01', dueTo: '2027-05-01' }), [f.listed.window1.id]);
      assert.deepEqual(await window({ dueFrom: '2027-05-04' }), [f.listed.window4.id]);
      assert.deepEqual(await window({ dueTo: '2020-01-15' }), [f.listed.longAgo.id]);
      const inverted = await kit.call(f.tokens.alicePat, { dueFrom: '2027-05-03', dueTo: '2027-05-02' });
      assert.equal(inverted.isError, true, 'dueFrom after dueTo is refused');
      assert.match(inverted.text, /dueFrom is after dueTo/);
      assert.equal(inverted.structured, undefined);
    } },
    // RED on 09894765: a date that fails the pattern or the month still reaches the calendar check, which throws "Invalid time value".
    { id: 'R19', name: 'a malformed or impossible window date is an input-validation error', run: async () => {
      const failures: string[] = [];

      for (const [args, label] of [[{ dueFrom: '2026-13-01' }, 'dueFrom month 13'], [{ dueTo: '2026-13-01' }, 'dueTo month 13'], [{ dueFrom: '26-1-1' }, 'short form'], [{ dueTo: '2026-02-30' }, 'February 30'], [{ dueTo: '2027-5-1' }, 'unpadded']] as const) {
        try { await validationError(args, label); } catch (error) { failures.push(error instanceof Error ? error.message.split('\n')[0] : String(error)); }
      }

      assert.deepEqual(failures, [], 'every malformed date is an input-validation error');
    } },
    { id: 'R20', name: 'limit: default 50, 0 and below become 1, above 200 becomes 200, a fraction is refused; total and truncated', run: async () => {
      const oracle = await bobOracle(kit, f);

      const expectTop = (answer: Answer, n: number, label: string) => {
        assert.equal(answer.total, oracle.length, `${label}: total counts every match`);
        assert.deepEqual(ids(answer), oracle.slice(0, n), `${label}: the first ${n} in order`);
        assert.equal(answer.truncated, answer.total > answer.tasks.length, `${label}: truncated`);
      };

      expectTop(await kit.list(f.tokens.bobPat), 50, 'default');
      expectTop(await kit.list(f.tokens.bobPat, { limit: 0 }), 1, 'limit 0');
      expectTop(await kit.list(f.tokens.bobPat, { limit: -7 }), 1, 'limit -7');
      expectTop(await kit.list(f.tokens.bobPat, { limit: 1 }), 1, 'limit 1');
      expectTop(await kit.list(f.tokens.bobPat, { limit: 200 }), 200, 'limit 200');
      expectTop(await kit.list(f.tokens.bobPat, { limit: 1000 }), 200, 'limit 1000');
      assert.equal((await kit.list(f.tokens.bobPat, { limit: 1000 })).truncated, true);
      const all = await alice();
      assert.equal(all.truncated, false, 'Alice has fewer than 50 tasks');
      assert.equal(all.total, all.tasks.length);
      const one = await kit.list(f.tokens.alicePat, { limit: 1 });
      assert.equal(one.truncated, true); assert.equal(one.total, all.total);
      await validationError({ limit: 2.5 }, 'limit 2.5');
    } },
  ];
}

/** Row 12 with TASK_DONE_STATES=Shipped. */
export function shippedCases(x: Context): Case[] {
  const { f, alice, absentFrom, task } = x;

  return [
    { id: 'R12.shipped', name: 'TASK_DONE_STATES=Shipped leaves Shipped out and lists Done', run: async () => {
      const answer = await alice();
      absentFrom(answer, [f.listed.shipped], 'Shipped is done');
      assert.equal(task(answer, f.absent.stateDone).state, 'Done');
      assert.equal(task(answer, f.absent.statePadded).state, ' done ');
      assert.equal(task(answer, f.absent.stateClosed).state, 'CLOSED');
    } },
  ];
}
