// The fixture world of the sotai_list_my_tasks gate, with controls that prove each
// specimen is what its case needs before any case runs. Every specimen names
// its failure-list row. Dates far in the future keep `overdue` out of the way
// except for the pages made for row 16.

import assert from 'node:assert/strict';
import { addDays, todayIn, KIRITIMATI, PAGO, HarnessError, type Kit, type Page, type Person, type Space } from './world.ts';

export const LIMIT_PAGES = 205;

export async function build(kit: Kit) {
  const c = kit.c;
  const alice = await kit.ssoPerson('Alice Moreau', 'alice');
  const bob = await kit.localPerson('Bob Lindqvist', 'bob');
  const gwen = await kit.localPerson('Gwen Okafor', 'gwen');
  const dave = await kit.localPerson('Dave Brennan', 'dave');

  const roadmap = await kit.space('Roadmap', { assignee: 'person', reviewers: 'person', owner_note: 'text' });
  const ops = await kit.space('Operations', { owner: 'person' });
  const finance = await kit.space('Finance', { assignee: 'person' });
  const partners = await kit.space('Partners', { assignee: 'person' });
  const backlog = await kit.space('Backlog', { assignee: 'person' });
  await kit.grant(roadmap.id, alice, 'editor');

  for (const person of [bob, dave]) await kit.grant(roadmap.id, person, 'viewer');
  await kit.grant(ops.id, alice, 'viewer');
  await kit.grant(backlog.id, bob, 'viewer');

  const d = (title: string, fm: string, space: Space = roadmap) => kit.doc(space, title, fm);

  const listed: Record<string, Page> = {
    basic: await d('Draft launch checklist', 'assignee: "@alice"\ndue: "2027-03-10"'),
    restrictedGranted: await d('Restricted review with grant', 'assignee: "@alice"\ndue: "2027-03-11"'),
    mixedCase: await d('Mixed case mention', 'assignee: "@Alice"\ndue: "2027-03-12"'),
    listOnce: await d('Shared assignment', 'assignee:\n  - "@bob"\n  - "@alice"\nreviewers:\n  - "@alice"\ndue: "2027-03-13"'),
    inProgress: await d('Task in progress', 'assignee: "@alice"\ndue: "2027-03-14"\nstate: In progress'),
    shipped: await d('Shipped task', 'assignee: "@alice"\ndue: "2027-03-14"\nstate: Shipped'),
    numberState: await d('Numeric state', 'assignee: "@alice"\ndue: "2027-03-15"\nstate: 3'),
    listState: await d('List state', 'assignee: "@alice"\ndue: "2027-03-15"\nstate:\n  - Done'),
    textDate: await d('Due date as text', 'assignee: "@alice"\ndue: "2027-03-16"'),
    // Row 15. Local dates in Pacific/Pago_Pago (UTC-11) and Pacific/Kiritimati (UTC+14).
    offsetZ: await d('Due at five UTC', 'assignee: "@alice"\ndue: "2027-03-20T05:00:00Z"'),
    offsetNoon: await d('Due at noon UTC', 'assignee: "@alice"\ndue: 2027-03-20T12:00:00+00:00'),
    offsetCompact: await d('Due with compact offset', 'assignee: "@alice"\ndue: "2027-03-20T05:00:00+0000"'),
    localTime: await d('Due at local time', 'assignee: "@alice"\ndue: "2027-03-20T23:30:00"'),
    yamlDate: await d('Due as YAML date', 'assignee: "@alice"\ndue: 2027-03-22'),
    // Row 17: same due date across two spaces; two pages with one title.
    sortBeta: await d('Beta', 'assignee: "@alice"\ndue: "2027-04-10"'),
    sortAlpha1: await d('Alpha', 'assignee: "@alice"\ndue: "2027-04-10"'),
    sortAlpha2: await d('Alpha', 'assignee: "@alice"\ndue: "2027-04-10"'),
    sortOps: await d('Alpha', 'owner: "@alice"\ndue: "2027-04-10"', ops),
    // Row 18.
    window1: await d('Window first', 'owner: "@alice"\ndue: "2027-05-01"', ops),
    window2: await d('Window second', 'owner: "@alice"\ndue: "2027-05-02"', ops),
    window3: await d('Window third', 'owner: "@alice"\ndue: "2027-05-03"', ops),
    window4: await d('Window fourth', 'owner: "@alice"\ndue: "2027-05-04"', ops),
    // Row 16: "today" in each zone at fixture time; the checks compare with "today" at check time.
    longAgo: await d('Long overdue', 'owner: "@alice"\ndue: "2020-01-15"', ops),
    pagoYesterday: await d('Due yesterday in Pago Pago', `owner: "@alice"\ndue: "${addDays(todayIn(PAGO), -1)}"`, ops),
    pagoToday: await d('Due today in Pago Pago', `owner: "@alice"\ndue: "${todayIn(PAGO)}"`, ops),
    kiriToday: await d('Due today in Kiritimati', `owner: "@alice"\ndue: "${todayIn(KIRITIMATI)}"`, ops),
    kiriTomorrow: await d('Due tomorrow in Kiritimati', `owner: "@alice"\ndue: "${addDays(todayIn(KIRITIMATI), 1)}"`, ops),
    // Row 7: trashed and restored by the case.
    trashed: await d('Trashed then restored', 'assignee: "@alice"\ndue: "2027-03-17"'),
  };

  const absent: Record<string, Page> = {
    restricted: await d('Restricted review', 'assignee: "@alice"\ndue: "2027-03-11"'),
    noRole: await d('Finance close', 'assignee: "@alice"\ndue: "2027-03-11"', finance),
    agent: await kit.doc(roadmap, 'Agent plan', 'assignee: "@alice"\ndue: "2027-03-11"', '.agent'),
    template: await kit.doc(roadmap, 'Task template', 'assignee: "@alice"\ndue: "2027-03-11"', '_templates'),
    textKey: await d('Text property mention', 'owner_note: "@alice"\ndue: "2027-03-11"'),
    untypedKey: await d('Untyped key mention', 'lead: "@alice"\ndue: "2027-03-11"'),
    noAt: await d('Name without at sign', 'assignee: alice\ndue: "2027-03-11"'),
    longerName: await d('Longer username', 'assignee: "@alicesmith"\ndue: "2027-03-11"'),
    displayName: await d('Display name', 'assignee: Alice Moreau\ndue: "2027-03-11"'),
    stateDone: await d('State Done', 'assignee: "@alice"\ndue: "2027-03-11"\nstate: Done'),
    stateLower: await d('State done lower case', 'assignee: "@alice"\ndue: "2027-03-11"\nstate: done'),
    statePadded: await d('State done padded', 'assignee: "@alice"\ndue: "2027-03-11"\nstate: " done "'),
    stateClosed: await d('State closed upper case', 'assignee: "@alice"\ndue: "2027-03-11"\nstate: CLOSED'),
    stateCancelled: await d('State cancelled', 'assignee: "@alice"\ndue: "2027-03-11"\nstate: Cancelled'),
    noDue: await d('No due date', 'assignee: "@alice"'),
    textDue: await d('Due soon', 'assignee: "@alice"\ndue: soon'),
    impossibleDue: await d('Impossible due date', 'assignee: "@alice"\ndue: "2026-02-30"'),
    bobOnly: await d('Bob only task', 'assignee: "@bob"\ndue: "2027-03-11"'),
    // Row 25 again: Alice's name is in the file, in a key that is not a person key, so the text filter of the query keeps the row.
    bobMentionsAlice: await d('Bob task that mentions Alice', 'assignee: "@bob"\nowner_note: "ask @alice"\ndue: "2027-03-11"'),
  };

  const others = {
    board: await kit.other(roadmap, 'Board with due', 'board', { due: '2027-03-11', assignee: '@alice' }),
    table: await kit.other(roadmap, 'Table with due', 'table', { due: '2027-03-11', assignee: '@alice' }),
    form: await kit.other(roadmap, 'Form with due', 'form', { due: '2027-03-11', assignee: '@alice' }),
  };

  await kit.restrict(listed.restrictedGranted.id);
  await kit.grant(listed.restrictedGranted.id, alice, 'viewer');
  await kit.restrict(absent.restricted.id);

  // Row 4: Gwen holds no role in Partners, only a grant on one page and one on a folder.
  const shared = await kit.folder(partners, 'Shared');

  const guest = {
    pageGrant: await kit.doc(partners, 'Partner page grant', 'assignee: "@gwen"\ndue: "2027-03-10"', ''),
    folderGrant: await kit.doc(partners, 'Partner folder grant', 'assignee: "@gwen"\ndue: "2027-03-11"', '', shared),
    noGrant: await kit.doc(partners, 'Partner no grant', 'assignee: "@gwen"\ndue: "2027-03-12"', ''),
  };

  await kit.grant(guest.pageGrant.id, gwen, 'viewer');
  await kit.grant(shared, gwen, 'viewer');

  const daveTask = await d('Dave task', 'assignee: "@dave"\ndue: "2027-03-10"');

  // Row 20: Bob's backlog, more tasks than the largest limit.
  const limitPages: Page[] = [];

  for (let i = 0; i < LIMIT_PAGES; i++) {
    const due = addDays('2027-06-01', i % 37);
    limitPages.push(await kit.quickDoc(backlog, `Backlog item ${String(i).padStart(3, '0')}`, { assignee: '@bob', due }, 'Items'));
  }

  const all = [...Object.values(listed), ...Object.values(absent), ...Object.values(others), ...Object.values(guest), daveTask, ...limitPages];
  await kit.indexed(all);

  // Board, table and form keep their properties outside the front matter. When the
  // index holds none of them, write them into the index row, as an imported or
  // corrupt index would, so that only the document-kind rule can leave them out.
  const injected: string[] = [];

  for (const page of Object.values(others)) {
    const fm = await kit.frontmatter(page);

    if (fm.due === undefined || fm.assignee === undefined) {
      await c.world.db.query('UPDATE pages_index SET frontmatter = $2::jsonb WHERE id = $1', [
        page.id,
        JSON.stringify({ ...fm, due: '2027-03-11', assignee: '@alice' }),
      ]);
      injected.push(page.id);
    }
  }

  const tokens = {
    alicePat: await kit.pat(alice, ['read']),
    aliceOauth: await kit.oauthRead(alice),
    aliceEntra: () => c.token(alice.oid!, { scp: 'Sotai.Read' }),
    bobPat: await kit.pat(bob, ['read']),
    gwenPat: await kit.pat(gwen, ['read']),
    davePat: await kit.pat(dave, ['read']),
    adminPat: await kit.pat(c.world.admin, ['read']),
  };

  // Controls: each specimen is what its row needs.
  let last = '';

  const readable = async (token: string, page: Page) => {
    const result = await c.tool(token, 'sotai_read_page', { id: page.id });
    last = `${page.path}: ${JSON.stringify(result.content).slice(0, 200)}`;

    return result.isError !== true;
  };

  const control = async (label: string, check: () => Promise<boolean> | boolean) => {
    if (!(await check())) throw new HarnessError(`fixture control failed: ${label} (last read ${last})`);
  };

  await control('Alice reads her plain task', () => readable(tokens.alicePat, listed.basic));
  await control('Alice reads the page with a grant', () => readable(tokens.alicePat, listed.restrictedGranted));
  await control('Alice cannot read the restricted page', async () => !(await readable(tokens.alicePat, absent.restricted)));
  await control('Alice cannot read the Finance page', async () => !(await readable(tokens.alicePat, absent.noRole)));
  await control(
    'Alice reads the pages assigned only to Bob',
    async () => (await readable(tokens.alicePat, absent.bobOnly)) && (await readable(tokens.alicePat, absent.bobMentionsAlice)),
  );
  await control(
    'Alice reads the text-key and untyped-key pages',
    async () => (await readable(tokens.alicePat, absent.textKey)) && (await readable(tokens.alicePat, absent.untypedKey)),
  );
  await control('Gwen reads the page of her page grant', () => readable(tokens.gwenPat, guest.pageGrant));
  // ADR 0038: a token does not get the guest space entry, so sotai_read_page by token may refuse the folder page. The person opens it.
  await control(
    'Gwen opens the page in her granted folder by cookie',
    async () => (await c.world.http(`/api/pages/${guest.folderGrant.id}`, 'GET', undefined, { cookie: gwen.cookie })).status === 200,
  );
  await control(
    'Gwen cannot open the page without a grant by cookie',
    async () => (await c.world.http(`/api/pages/${guest.noGrant.id}`, 'GET', undefined, { cookie: gwen.cookie })).status === 404,
  );
  await control('Gwen cannot read the page without a grant', async () => !(await readable(tokens.gwenPat, guest.noGrant)));
  await control('the .agent page lives under .agent/', () => absent.agent.path.startsWith('.agent/'));
  await control('the template lives under _templates/', () => absent.template.path.startsWith('_templates/'));

  for (const page of [absent.agent, absent.template])
    await control(
      `the admin opens ${page.path} by cookie`,
      async () => (await c.world.http(`/api/pages/${page.id}`, 'GET', undefined, { cookie: kit.admin.cookie })).status === 200,
    );
  const specimens: Record<string, unknown> = {};

  for (const [key, page] of Object.entries({ ...listed, ...absent, ...others, ...guest })) specimens[key] = await kit.specimen(page);
  kit.save('specimens.json', specimens);
  await control('the padded state stays padded in the index', async () => {
    const fm = await kit.frontmatter(absent.statePadded);
    last = JSON.stringify(fm);

    return fm.state === ' done ';
  });
  await control('the list state is a list in the index', async () => Array.isArray((await kit.frontmatter(listed.listState)).state));
  await control('the numeric state is a number in the index', async () => (await kit.frontmatter(listed.numberState)).state === 3);

  for (const page of Object.values(others)) {
    const kind = (await c.world.db.query<{ kind: string }>('SELECT kind FROM pages_index WHERE id = $1', [page.id])).rows[0]?.kind;
    await control(
      `${page.title} is indexed as a non-document with due and assignee`,
      async () => kind !== 'doc' && (await kit.frontmatter(page)).due !== undefined,
    );
  }

  await control('Alice reads the board, table and form', async () => {
    for (const page of Object.values(others)) if (!(await readable(tokens.alicePat, page))) return false;

    return true;
  });
  assert.ok(tokens.aliceEntra());

  return { alice, bob, gwen, dave, roadmap, ops, finance, partners, backlog, listed, absent, others, injected, guest, daveTask, limitPages, tokens };
}

export type Fixture = Awaited<ReturnType<typeof build>>;

export type { Person };
