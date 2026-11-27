// The access and identity checks of the sotai_list_my_tasks gate: who sees which
// page (failure-list rows 1-11, 21, 23-26).

import assert from 'node:assert/strict';
import { z } from 'zod';
import { field, object } from '../entra-delegated/client.ts';
import { ids } from './world.ts';
import type { Case, Context } from './context.ts';

export function accessCases(x: Context): Case[] {
  const { kit, f, c, url, alice, absentFrom, presentIn, task } = x;

  return [
    { id: 'R21', name: 'read-only PAT, OAuth read and Entra Sotai.Read tokens get the same answer; tools/list marks the tool read-only', run: async () => {
      const viaPat = await alice();
      assert.ok(viaPat.tasks.length > 0, 'control: the PAT answer lists tasks');
      assert.deepEqual(await kit.list(f.tokens.aliceOauth), viaPat, 'OAuth read token');
      assert.deepEqual(await kit.list(f.tokens.aliceEntra()), viaPat, 'Entra Sotai.Read token');

      for (const token of [f.tokens.alicePat, f.tokens.aliceOauth, f.tokens.aliceEntra()]) {
        const tool = (await kit.tools(token)).find((entry) => entry.name === 'sotai_list_my_tasks');
        assert.ok(tool, 'tools/list offers sotai_list_my_tasks');
        assert.equal(object(tool.annotations).readOnlyHint, true);
        assert.equal(object(tool.annotations).destructiveHint, false);
      }
    } },
    { id: 'R01', name: 'a readable document assigned to the caller is listed with all fields and state null', run: async () => {
      const page = f.listed.basic;
      assert.deepEqual(task(await alice(), page), { id: page.id, space: f.roadmap.slug, title: 'Draft launch checklist', path: page.path, url: url(page), due: '2027-03-10', state: null, overdue: false });
    } },
    { id: 'R02', name: 'a restricted page that names the caller is absent without a grant and listed with one', run: async () => {
      const answer = await alice();
      absentFrom(answer, [f.absent.restricted], 'no grant');
      presentIn(answer, [f.listed.restrictedGranted], 'with a grant');
    } },
    { id: 'R03', name: 'a page in a space where the caller has no role and no grant is absent', run: async () => {
      absentFrom(await alice(), [f.absent.noRole], 'Finance');
      assert.ok(!(await alice()).tasks.some((entry) => entry.space === f.finance.slug), 'no task of the Finance space');
    } },
    { id: 'R04', name: 'a guest lists the pages of a page grant and a folder grant, not the rest of the space', run: async () => {
      const answer = await kit.list(f.tokens.gwenPat);
      // Recorded for the report: what sotai_read_page answers this token for the folder page (ADR 0038 gives tokens no guest space entry).
      c.observations.push({ route: 'sotai_read_page folder grant by token', status: 0, body: (await c.tool(f.tokens.gwenPat, 'sotai_read_page', { id: f.guest.folderGrant.id })).content });
      assert.deepEqual(new Set(ids(answer)), new Set([f.guest.pageGrant.id, f.guest.folderGrant.id]));
      assert.equal(answer.total, 2);
    } },
    { id: 'R05', name: 'a .agent page is absent for a caller who does not administer the space', run: async () => absentFrom(await alice(), [f.absent.agent], '.agent') },
    { id: 'R06', name: 'a _templates page is absent', run: async () => absentFrom(await alice(), [f.absent.template], '_templates') },
    { id: 'R07', name: 'a trashed page is absent and listed again after restore', run: async () => {
      presentIn(await alice(), [f.listed.trashed], 'control before trash');
      await kit.trash(f.listed.trashed);
      absentFrom(await alice(), [f.listed.trashed], 'in the trash');
      const restored = { ...f.listed.trashed, id: await kit.restore(f.listed.trashed) };
      await kit.indexed([restored]);
      const back = task(await alice(), restored);
      assert.equal(back.due, '2027-03-17');
      assert.equal(back.path, f.listed.trashed.path);
      f.listed.trashed = restored;
    } },
    { id: 'R08', name: 'a board, table or form with due and person data is absent', run: async () => absentFrom(await alice(), Object.values(f.others), 'not a document') },
    { id: 'R09', name: 'a key the space does not type as person does not assign', run: async () => absentFrom(await alice(), [f.absent.textKey, f.absent.untypedKey], 'text or untyped key') },
    { id: 'R10', name: 'a value without @ or a longer username does not match; a YAML list names the caller once', run: async () => {
      const answer = await alice();
      absentFrom(answer, [f.absent.noAt, f.absent.longerName, f.absent.displayName], 'not a mention of alice');
      presentIn(answer, [f.listed.listOnce], 'list item in two person keys');
    } },
    { id: 'R11', name: '"@Alice" names the user alice', run: async () => presentIn(await alice(), [f.listed.mixedCase], 'mixed case') },
    { id: 'R23', name: 'a disabled user reads nothing: the token is refused and no task is returned', run: async () => {
      const before = await kit.list(f.tokens.davePat);
      assert.deepEqual(ids(before), [f.daveTask.id], 'control: Dave lists his task while active');
      c.ok(await c.world.http(`/api/users/${f.dave.id}`, 'PATCH', { disabled: true }, { cookie: kit.admin.cookie }), 'disable Dave');
      const wire = await c.http('/mcp', 'POST', { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'sotai_list_my_tasks', arguments: {} } }, { token: f.tokens.davePat });
      assert.equal(wire.status, 401, 'the disabled user\'s token is refused');
      assert.doesNotMatch(wire.text, new RegExp(f.daveTask.id), 'no task id in the refusal');
    } },
    { id: 'R25', name: 'a page assigned only to Bob is absent for Alice, who can read it, and listed for Bob', run: async () => {
      absentFrom(await alice(), [f.absent.bobOnly, f.absent.bobMentionsAlice], 'Alice');
      presentIn(await kit.list(f.tokens.bobPat, { dueTo: '2027-03-31' }), [f.absent.bobOnly, f.absent.bobMentionsAlice], 'Bob');
    } },
    { id: 'R26', name: 'url and path equal what fetch and sotai_search_pages return for the same page', run: async () => {
      const answer = await alice();

      for (const entry of answer.tasks) {
        const fetched = await c.data(f.tokens.alicePat, 'sotai_fetch', { id: entry.id });
        assert.equal(field(fetched, 'url'), entry.url, `fetch url of "${entry.title}"`);
        assert.equal(field(object(fetched.metadata), 'path'), entry.path, `fetch path of "${entry.title}"`);
        assert.equal(field(object(fetched.metadata), 'space'), entry.space, `fetch space of "${entry.title}"`);
        const hits = z.array(z.object({ id: z.string(), path: z.string(), space: z.string() }).passthrough()).parse((await c.data(f.tokens.alicePat, 'sotai_search_pages', { query: entry.title, space: entry.space })).hits);
        const hit = hits.find((candidate) => candidate.id === entry.id);
        assert.ok(hit, `sotai_search_pages finds "${entry.title}"`);
        assert.equal(hit.path, entry.path, `search path of "${entry.title}"`);
      }
    } },
    { id: 'R24.parity', name: 'every listed task is one sotai_search_pages can find for the same token, for every caller', run: async () => {
      for (const token of [f.tokens.alicePat, f.tokens.gwenPat]) {
        for (const entry of (await kit.list(token)).tasks) {
          const hits = z.array(z.object({ id: z.string() }).passthrough()).parse((await c.data(token, 'sotai_search_pages', { query: entry.title })).hits);
          assert.ok(hits.some((hit) => hit.id === entry.id), `sotai_search_pages finds "${entry.title}" for the same caller`);
        }
      }
    } },
  ];
}
