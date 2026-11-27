/**
 * `.agent/**` read contract, search. The hits of a search with a space and without one, by prefix, by a misspelled
 * title word and by the operators, never include a page of `.agent` for anyone below an administrator acting as
 * themselves (an administrator's token and a holder of only a page grant included). Real PostgreSQL and the real
 * HTTP route: `DATABASE_URL=… npx vitest run server/agentHiddenSearch.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { SearchHit } from '../shared/contracts.js';
import { ADMINS, NOT_ADMINS, useAgentWorld, type Who } from './agentHidden.fixture.js';
import { searchPages } from './search.js';

describe('.agent read contract: search (real PG)', () => {
  const w = useAgentWorld();

  const hits = async (who: Who, q: string, scoped: boolean): Promise<SearchHit[]> => {
    const res = await w.call(who, 'GET', `/api/search?q=${encodeURIComponent(q)}${scoped ? `&space=${w.space}` : ''}`);

    return res.status === 200 ? res.json().hits : [];
  };

  /** Each way of finding the rules page: a prefix of its title word, a prefix of its body word, a title word misspelled, and the operators. */
  const queries = (): Array<[string, string]> => [
    ['title prefix', 'zebrafin'],
    ['body prefix', 'zebrabod'],
    ['whole body word', w.body],
    ['misspelled title word', `${w.title}x`],
    ['in: operator', `in:.agent/ ${w.body}`],
    ['tag: operator', `tag:${w.tag}`],
    ['prop: operator', `prop:${w.prop}`],
    ['kind: operator with a prefix', 'kind:doc zebrafin'],
  ];

  it.each(ADMINS)('control: %s finds the rules page by every query, with a space and without', async (who) => {
    for (const [name, q] of queries()) {
      for (const scoped of [true, false]) {
        const found = (await hits(who, q, scoped)).map((h) => h.id);
        expect(found, `${who} ${name} scoped=${scoped}`).toContain(w.ids.rules);
      }
    }
  });

  it.each(NOT_ADMINS)('%s never finds a page of .agent, by any query, with a space or without', async (who) => {
    for (const [name, q] of queries()) {
      for (const scoped of [true, false]) {
        const found = await hits(who, q, scoped);
        const ids = found.map((h) => h.id);
        expect(ids, `${who} ${name} scoped=${scoped}`).not.toContain(w.ids.rules);
        expect(ids, `${who} ${name} scoped=${scoped}`).not.toContain(w.ids.deep);
        expect(JSON.stringify(found), `${who} ${name}`).not.toContain(w.body);
      }
    }
  });

  it('the same words still find ordinary pages for an editor: the deeper notes/.agent page is found, by a prefix too', async () => {
    const found = await hits('editor', 'deeper agent', true);
    expect(found.map((h) => h.id)).toContain(w.ids.deeper);
    expect((await hits('editor', 'deeper', false)).map((h) => h.id)).toContain(w.ids.deeper);
  });

  it('a search that names the hidden folder as a filter alone lists nothing of it to an editor', async () => {
    expect(await hits('editor', 'in:.agent/', true)).toEqual([]);
    expect(await hits('editor', 'in:.agent/', false)).toEqual([]);
    expect((await hits('spaceAdmin', 'in:.agent/', true)).length).toBeGreaterThanOrEqual(2);
  });

  it('the assistant of an editor (granted pages only) does not find the rules page by search either', async () => {
    const found = await searchPages('zebrafin', { userId: w.users.editor.id, principal: w.users.editor, grantedOnly: true });
    expect(found.map((h) => h.id)).not.toContain(w.ids.rules);
    const adminFound = await searchPages('zebrafin', { userId: w.users.spaceAdmin.id, principal: w.users.spaceAdmin, isInstanceAdmin: false });
    expect(adminFound.map((h) => h.id)).toContain(w.ids.rules);
  });
});
