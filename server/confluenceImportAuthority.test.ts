/**
 * The Confluence import acts with the present authority of its initiating
 * credential (`docs/design/content-ingest.md`: "validates current credentials
 * and authority for each publication", "admission uses existing kernel
 * commands and the actual initiating actor").
 *
 * - An importer who loses the editor role while a job runs: the existing page
 *   keeps its body and the job stops as `forbidden`. The route refuses a
 *   viewer, so the role is lowered while the job fetches the page.
 * - A job started with a personal access token: the kernel decides each write
 *   as the token. The token is bounded to the folder `open` and holds an
 *   editor grant on the space, so the route's space check passes; the folder
 *   `closed` is restricted, so there the token has no role and its owner
 *   keeps theirs.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestSession } from './auth/testSessions.js';
import { createPersonalToken } from './auth/tokens.js';
import { actorFor } from './authorization/identity.js';
import { createFolder } from './authorization/resources.js';
import * as store from './authorization/store.js';
import type * as T from './authz/types.js';
import { query } from './db/pool.js';
import * as fixture from './fixture.js';
import { destinationNode } from './markdownImport/destination.js';
import { startMockConfluence, type MockConfluence } from './confluenceImportCases/authorityMock.js';
import { bodies, settledJob, startConfluence, startImportApp, type ImportApp } from './confluenceImportCases/authorityApp.js';

describe('a Confluence re-import after the importer lost the editor role', () => {
  let env: ImportApp;
  let mock: MockConfluence;
  beforeAll(async () => {
    env = await startImportApp();
    mock = await startMockConfluence([{ id: '3001', title: 'Runbook', html: '<p>Original text.</p>' }]);
  });
  afterAll(async () => { await mock.close(); await env.close(); });

  it('leaves the page body unchanged and reports the refusal', async () => {
    const owner = await env.member('admin');
    const importer = await fixture.createUser({ email: `reimporter-${Date.now()}@example.com`, name: 'Second importer', isAdmin: false });
    await fixture.setMembership(owner.space, importer.id, 'editor');
    const cookie = (await createTestSession(importer.id)).headers;
    const start = () => startConfluence(env.app, cookie, { pageUrl: mock.pageUrl('3001'), targetSpace: owner.space, includeChildren: false });

    const first = await start();
    expect(first.statusCode, first.body).toBe(201);
    const done = await settledJob(first.json().id);
    expect(done.status, done.error ?? '').toBe('done');
    const pageId = done.report.imported[0].id;
    const before = await bodies(owner.space);
    expect(JSON.stringify(before)).toContain('Original text.');

    mock.pages.get('3001')!.html = '<p>Changed upstream.</p>';
    const held = mock.holdContent('3001');
    const second = await start();
    expect(second.statusCode, second.body).toBe(201);
    await held.reached;
    await fixture.setMembership(owner.space, importer.id, 'viewer');
    held.release();

    const job = await settledJob(second.json().id);
    expect.soft(await bodies(owner.space), 'the body of the existing page').toEqual(before);
    expect.soft(job.report.imported.map((entry) => entry.id), 'the page is not reported as imported').not.toContain(pageId);
    expect.soft({ status: job.status, reasonCode: job.reasonCode }, 'the job stops as forbidden').toEqual({ status: 'error', reasonCode: 'forbidden' });
  });
});

describe('a Confluence import started with a token acts as that token', () => {
  let env: ImportApp;
  let mock: MockConfluence;
  beforeAll(async () => {
    env = await startImportApp();
    mock = await startMockConfluence([{ id: '4001', title: 'Ledger', html: '<p>Ledger text.</p>' }]);
  });
  afterAll(async () => { await mock.close(); await env.close(); });

  it('creates nothing in a folder the token cannot write to, and no command runs as the person', async () => {
    const { user, space } = await env.member('admin');
    const pat = await createPersonalToken(user.id, 'Bounded token', ['read', 'write']);
    const person = await actorFor(user);
    expect(person.$).toBe('Person');
    const token: T.Actor = { $: 'Token', id: await store.id('agent', pat.id) };

    const closedPath = await store.transaction(async () => {
      const open = await createFolder(person, space, 'open');
      const closed = await createFolder(person, space, 'closed');
      await store.apply(person, { $: 'Restrict', resource: await store.id('node', closed.id) });
      await store.apply(person, { $: 'EditAgent', id: token.id, maximum: 3, scopes: { $: 'Some', value: [await store.id('node', open.id)] } });
      await store.apply(person, { $: 'Grant', resource: await store.id('node', space), grantee: { $: 'Agent', id: token.id }, role: 3 });

      return (await store.node(closed.id))!.path;
    });

    // The set-up holds: the kernel lets the owner create a page in `closed`, and refuses the token.
    expect((await destinationNode(person, space, closedPath))?.path).toBe(closedPath);
    expect(await destinationNode(token, space, closedPath)).toBeUndefined();
    expect((await destinationNode(token, space, ''))?.id).toBe(space);

    const [{ last }] = await query<{ last: string }>('SELECT COALESCE(max(sequence), 0)::text AS last FROM authorization_log');
    const started = await startConfluence(env.app, { authorization: `Bearer ${pat.token}` }, { pageUrl: mock.pageUrl('4001'), targetSpace: space, targetPath: closedPath, includeChildren: false });
    expect(started.statusCode, started.body).toBe(201);
    const job = await settledJob(started.json().id);

    const written = Object.keys(await bodies(space)).filter((path) => path.startsWith(`${closedPath}/`));
    expect.soft(written, 'pages under the folder the token cannot write to').toEqual([]);
    expect.soft(job.report.imported, 'no page is reported as imported').toEqual([]);

    const events = await query<{ actor: string; command: string }>(
      "SELECT record->'actor'->>'$' AS actor, record->'command'->>'$' AS command FROM authorization_log WHERE sequence > $1 ORDER BY sequence", [last]);

    expect.soft(events.filter((event) => event.actor !== 'Token'), 'kernel commands of the job that did not run as the token').toEqual([]);
  });
});
