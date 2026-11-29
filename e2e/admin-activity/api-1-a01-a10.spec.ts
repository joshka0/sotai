// Admin Activity gate, server cases A01 to A10 of FAILURE-LIST.md. The shared setup is api-fixture.ts.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from '@playwright/test';
import { unique, until, type AuditRow } from './harness.ts';
import { parseCsv, CSV_HEADER, type ActivityItem } from './world.ts';
import { BOOTSTRAP_EMAIL } from './env.ts';
import { stack, w, viewer, editor, spaceAdmin, admin2, spaceA, spaceB, pageA, pageB, day, ids, sameInstant, ISO_UTC, SQL_LEAK, quiet, maxAuditId, mustList, withoutViews, FORMULA_START, sameCell, eventText, setUpApiFixture } from './api-fixture.ts';

setUpApiFixture();

test('[A01] anonymous list and CSV requests get 401 and no rows', async () => {
  assert.equal((await w.list()).status, 200, 'control: an instance admin reads the list');

  for (const url of ['/api/admin/activity', '/api/admin/activity?limit=1', `/api/admin/activity?actorId=${w.admin.id}`, '/api/admin/activity.csv', '/api/admin/activity.csv?action=token.created']) {
    const wire = await w.http(url);
    assert.equal(wire.status, 401, `${url} must refuse an anonymous request with 401, got ${wire.status}`);
    assert.equal(wire.body?.items, undefined, `${url} leaks items`);
    assert.ok(!wire.text.includes('example.com'), `${url} leaks an address`);
  }
});

test('[A02] a viewer, an editor and an admin of every space (not an instance admin) get 403 on the list and the CSV', async () => {
  assert.equal((await w.list()).status, 200, 'control: an instance admin reads the list');

  for (const [who, person] of [['viewer', viewer], ['editor', editor], ['space admin of every space', spaceAdmin]] as const) {
    for (const url of ['/api/admin/activity', '/api/admin/activity.csv', `/api/admin/activity?actorId=${w.admin.id}`, `/api/admin/activity?space=${spaceA.slug}`, '/api/admin/activity?cursor=garbage', '/api/admin/activity?limit=0']) {
      const wire = await w.http(url, 'GET', undefined, { cookie: person.cookie });
      assert.equal(wire.status, 403, `${who}: ${url} must answer 403 (authorization comes before validation), got ${wire.status}`);
      assert.equal(wire.body?.items, undefined, `${who}: ${url} leaks items`);
      assert.ok(!wire.text.includes(BOOTSTRAP_EMAIL) && !wire.text.includes('example.com'), `${who}: ${url} leaks an identity`);
    }
  }
});

test('[A03] a disabled admin and an admin who signed out lose access with the same cookie', async () => {
  const disabled = await w.otherAdmin('disabledadmin');
  assert.equal((await w.list({}, { cookie: disabled.cookie })).status, 200, 'control: the second admin reads the list');
  w.ok(await w.setup(`/api/users/${disabled.id}`, 'PATCH', { disabled: true }, { cookie: w.admin.cookie }), 'disable the admin');

  for (const url of ['/api/admin/activity', '/api/admin/activity.csv']) {
    const wire = await w.http(url, 'GET', undefined, { cookie: disabled.cookie });
    assert.ok([401, 403].includes(wire.status), `disabled admin: ${url} answered ${wire.status}`);
    assert.equal(wire.body?.items, undefined);
  }

  const leaver = await w.otherAdmin('leavingadmin');
  const signedIn = await w.signIn(leaver);
  assert.equal((await w.list({}, { cookie: signedIn.cookie })).status, 200, 'control: the signed-in admin reads the list');
  w.ok(await w.setup('/api/auth/sign-out', 'POST', {}, { cookie: signedIn.cookie }), 'sign out');

  for (const url of ['/api/admin/activity', '/api/admin/activity.csv']) {
    const wire = await w.http(url, 'GET', undefined, { cookie: signedIn.cookie });
    assert.ok([401, 403].includes(wire.status), `revoked session: ${url} answered ${wire.status}`);
    assert.equal(wire.body?.items, undefined);
  }
});

test('[A04] a PAT, an agent token and a run grant of an instance admin get 401 or 403, never rows', async () => {
  assert.equal((await w.list()).status, 200, 'control: the admin cookie reads the list');
  const pat = await w.pat(w.admin, ['read', 'write']);
  const agent = await w.agent(w.admin, 'manager');
  process.env.FOLIO_SECRET = 'activity-gate-local-fixture-only-32-bytes-minimum';
  process.env.PUBLIC_URL = w.base;
  const { signRunGrant } = await import('../../server/auth/runGrant.ts');
  const runGrant = await signRunGrant({ sub: w.admin.id, run: randomUUID(), scp: 'read write', space: null, exp: Math.floor(Date.now() / 1000) + 600 }, 'activity-gate-agent-service');

  for (const [kind, token] of [['PAT', pat], ['agent token', agent], ['run grant', runGrant]] as const) {
    for (const url of ['/api/admin/activity', '/api/admin/activity.csv', '/api/admin/activity?limit=1']) {
      const wire = await w.http(url, 'GET', undefined, { token });
      assert.ok([401, 403].includes(wire.status), `${kind}: ${url} answered ${wire.status}`);
      assert.equal(wire.body?.items, undefined, `${kind}: ${url} leaks items`);
    }
  }
});

test('[A05] alternate URLs, a cursor from an admin and filters give a non-admin no rows, and leak no actors', async () => {
  const first = mustList(await w.list({ limit: 1 }), 'admin first page');
  assert.ok(first.nextCursor, 'fixture: the admin has a continuation');

  const urls = [
    '/api/admin/activity/', '/api/admin/activity.csv/', '/API/admin/activity', '/api/admin//activity', '//api/admin/activity', '/api/admin/activity%2Ecsv',
    `/api/admin/activity?cursor=${encodeURIComponent(first.nextCursor!)}`, `/api/admin/activity?actorId=${w.admin.id}&limit=200`, '/api/admin/activity.csv?action=token.created',
    '/api/admin/activity?actorId=&action=&space=&pageId=&from=&to=', '/api/admin/activity?limit=200&limit=1',
  ];

  for (const person of [viewer, spaceAdmin]) {
    for (const url of urls) {
      const wire = await w.http(url, 'GET', undefined, { cookie: person.cookie });
      // The production server answers an unknown GET path with the app shell (HTML, 200): that is no data.
      assert.ok(wire.status !== 200 || /text\/html/i.test(wire.headers.get('content-type') ?? ''), `${url} answered a non-admin with data`);
      assert.equal(wire.body?.items, undefined, `${url} leaks items to a non-admin`);
      assert.ok(!wire.text.includes(w.admin.email) && !wire.text.includes(w.admin.name), `${url} leaks an actor to a non-admin`);
    }
  }

  assert.equal((await w.http('/api/admin/activity', 'GET', undefined, { cookie: viewer.cookie })).status, 403, 'control: the plain route refuses with 403, so the loop above tested the route, not a 404 everywhere');
});

test('[A07] an instance admin without any space membership reads the Activity of the whole instance', async () => {
  const members = await stack.sql<{ n: string }>(`SELECT count(*) AS n FROM space_members WHERE user_id = $1`, [admin2.id]);
  assert.equal(Number(members[0]!.n), 0, 'fixture: the second admin is a member of no space');
  await stack.audit({ actorId: spaceAdmin.id, action: 'gate.a07.private', target: pageA, meta: { space: spaceA.slug } });
  const body = mustList(await w.list({ action: 'gate.a07.private' }, { cookie: admin2.cookie }), 'admin without membership');
  assert.equal(body.items.length, 1);
  assert.equal(body.items[0]!.target, pageA);
  const bySpace = mustList(await w.list({ space: spaceA.slug }, { cookie: admin2.cookie }), 'space filter without membership');
  assert.ok(bySpace.items.some((i) => i.action === 'gate.a07.private'), 'the page event of a space the admin does not belong to is listed');
});

test('[A08] opening Activity and exporting CSV change no content, grants, sessions or existing audit rows', async () => {
  await quiet(w.admin.id);
  const maxId = await maxAuditId();
  const fingerprint = async () => (await stack.sql<{ h: string }>(`SELECT md5(coalesce(string_agg(concat_ws('|', id, actor_id, action, target, meta::text, at), ';' ORDER BY id), '')) AS h FROM audit_log WHERE id <= $1`, [maxId]))[0]!.h;
  const counts = async () => Promise.all(['users', 'spaces', 'pages_index', 'sessions', 'space_members', 'page_content', 'share_links', 'api_keys'].map((t) => stack.tableCount(t)));
  const before = { audit: await fingerprint(), counts: await counts() };
  mustList(await w.list({ limit: 10 }), 'list');
  assert.equal((await w.csv({ action: 'token.created' })).status, 200);
  await w.settledViews(w.admin.id, 1);
  await quiet(w.admin.id);
  assert.equal(await fingerprint(), before.audit, 'an earlier audit row changed');
  assert.deepEqual(await counts(), before.counts, 'a row count of content, grants or sessions changed');
  const added = await stack.auditOracle('id > $1', [maxId]);
  assert.deepEqual(added.map((r) => [r.action, r.actor_id]), [['activity.viewed', w.admin.id], ['activity.viewed', w.admin.id]], 'only the two view events are new');
});

test('[A09] a view event stores no IP address, session ID or credential, and carries no person-level page-read tracking', async () => {
  const pat = await w.pat(w.admin, ['read']);
  await quiet(w.admin.id);
  const maxId = await maxAuditId();
  const wire = await w.list({ limit: 5 });
  assert.equal(wire.status, 200);
  await until(async () => (await stack.auditOracle(`id > $1 AND action = 'activity.viewed'`, [maxId])).length >= 1, 10_000, 'a view event');
  const [event] = await stack.auditOracle(`id > $1 AND action = 'activity.viewed'`, [maxId]);
  const text = JSON.stringify([event!.actor_id, event!.target, event!.meta]);
  const sessions = await stack.sql<{ doc: Record<string, unknown> }>(`SELECT to_jsonb(s) AS doc FROM sessions s WHERE user_id = $1`, [w.admin.id]);
  const secrets = new Set<string>([pat, w.admin.cookie.split('=')[1]!.split('.')[0]!.split('%2E')[0]!]);

  for (const { doc } of sessions) for (const value of Object.values(doc)) if (typeof value === 'string' && value.length >= 8 && value !== w.admin.id) secrets.add(value);

  for (const secret of secrets) assert.ok(!text.includes(secret), 'the view event holds a session value or credential');
  assert.ok(!/127\.0\.0\.1|::1|::ffff|\bip\b|session|user-?agent|cookie|authorization/i.test(text), `the view event names an address, session or credential: ${text}`);
  const tables = await stack.sql<{ table_name: string }>(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name ~* '(page_?views?|visit|pageview)'`);
  assert.deepEqual(tables, [], 'layer 1 adds no page-view table');
});

test('[A09] regression guard: reading a page adds no audit row for the reader (no person-level read tracking)', async () => {
  const before = await stack.tableCount('audit_log');

  for (let i = 0; i < 3; i++) assert.equal((await w.http(`/api/pages/${pageA}`, 'GET', undefined, { cookie: viewer.cookie })).status, 200);
  await delay(800);
  assert.equal(await stack.tableCount('audit_log'), before, 'a plain page read wrote an audit row');
});

test('[A10] regression guard: an instance admin opening a restricted page of a space where only admin rank applies still writes the access.admin_read audit row', async () => {
  // As in e2e/access-matrix: the admin gives up the grant that creating the space gave, and a manager writes the page.
  const room = await w.space(`Archive ${unique()}`);
  await w.grant(room.id, spaceAdmin, 'manager');
  w.ok(await w.setup(`/api/nodes/${room.id}/grants/user/${w.admin.id}`, 'DELETE', undefined, { cookie: w.admin.cookie }), 'the admin gives up the grant');
  const page = String(w.ok(await w.setup('/api/pages', 'POST', { space: room.slug, parentPath: '', title: 'Restricted plan', kind: 'doc' }, { cookie: spaceAdmin.cookie }), 'manager creates the page').id);
  w.ok(await w.setup(`/api/nodes/${page}/restriction`, 'PUT', undefined, { cookie: spaceAdmin.cookie }), 'the manager restricts the page');
  const maxId = await maxAuditId();
  assert.equal((await w.http(`/api/pages/${page}`, 'GET', undefined, { cookie: w.admin.cookie })).status, 200);
  await until(async () => (await stack.auditOracle(`id > $1 AND action = 'access.admin_read' AND actor_id = $2`, [maxId, w.admin.id])).length >= 1, 10_000, 'access.admin_read row');
});
