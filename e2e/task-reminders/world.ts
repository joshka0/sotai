import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { z } from 'zod';
import { FakeAgent } from './fake.ts';
import { Stack, HarnessError, ProductMissing, until, instant, type Instance } from './stack.ts';
import { rowSchema } from './oracles.ts';

const object = z.record(z.string(), z.unknown());

const field = (value: unknown, key: string) => z.string().min(1).parse(object.parse(value)[key]);

export type Person = { id: string; username: string; cookie: string };

export class World {
  readonly db: Client;
  admin!: Person;
  reader!: Person;
  other!: Person;
  outsider!: Person;
  space = '';
  seq = 0;
  pages: string[] = [];
  constructor(
    readonly stack: Stack,
    readonly fake: FakeAgent,
    readonly folder: string,
  ) {
    this.db = new Client({ connectionString: stack.databaseUrl() });
  }
  async http(route: string, method = 'GET', body?: unknown, actor?: Person, token?: string) {
    const response = await fetch(new URL(route, this.stack.base), {
      method,
      signal: AbortSignal.timeout(15000),
      headers: {
        Origin: this.stack.base,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(actor ? { Cookie: actor.cookie } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const text = await response.text();
    let value: unknown = null;

    try {
      value = JSON.parse(text);
    } catch {}

    fs.appendFileSync(
      path.join(this.folder, 'http.jsonl'),
      JSON.stringify({
        route: route.replace(/(\/invite\/)[^/]+/, '$1[redacted]'),
        method,
        status: response.status,
        hash: createHash('sha256').update(text).digest('hex'),
      }) + '\n',
    );

    return { status: response.status, body: value, headers: response.headers };
  }
  async fixture(route: string, method = 'GET', body?: unknown, actor = this.admin) {
    const result = await this.http(route, method, body, actor);

    if (result.status < 200 || result.status >= 300)
      throw new HarnessError(`fixture ${method} ${route}: HTTP ${result.status}: ${JSON.stringify(result.body)}`);

    return result;
  }
  async person(name: string, first = false) {
    let route = '/api/auth/sign-up/email';

    if (!first) {
      const invitation = await this.fixture('/api/invites', 'POST', { email: `${name}@example.com`, grants: [] });
      const token = new URL(field(invitation.body, 'url'), this.stack.base).pathname.split('/').at(-1);
      assert.ok(token);
      route = `/api/invite/${token}/accept`;
    }

    const signup = await this.fixture(route, 'POST', { email: `${name}@example.com`, name: `Invented ${name}`, password: 'Task-reminder-fixture-4417!' });

    const cookie = signup.headers
      .getSetCookie()
      .map((v) => v.split(';')[0])
      .join('; ');

    if (!cookie) throw new HarnessError('fixture has no session cookie');
    const state = object.parse((await this.fixture('/api/auth/state', 'GET', undefined, { id: '', username: name, cookie })).body);
    const person = { id: field(state.user, 'id'), username: name, cookie };
    await this.fixture(`/api/users/${person.id}`, 'PATCH', { username: name }, first ? person : this.admin);

    return person;
  }
  async setup() {
    await this.db.connect();
    this.admin = await this.person('admin', true);
    this.reader = await this.person('reader');
    this.other = await this.person('reviewer');
    this.outsider = await this.person('outsider');
    this.space = field((await this.fixture('/api/spaces', 'POST', { name: 'Reminder specimens' })).body, 'slug');

    for (const person of [this.reader, this.other]) await this.fixture(`/api/nodes/${this.space}/grants/user/${person.id}`, 'PUT', { role: 'viewer' });
    await this.fixture(`/api/spaces/${this.space}/property-types`, 'PUT', { types: { assignee: 'person', reviewer: 'person', due: 'date', state: 'text' } });
    const page = await this.task();
    assert.equal((await this.http(`/api/pages/${page}`, 'GET', undefined, this.reader)).status, 200, 'reader fixture can read task');
    assert.equal((await this.http(`/api/pages/${page}`, 'GET', undefined, this.outsider)).status, 404, 'outsider fixture cannot read task');
    const indexed = object.parse((await this.db.query('SELECT kind, frontmatter FROM pages_index WHERE id=$1', [page])).rows[0]);
    assert.equal(indexed.kind, 'doc');
    assert.equal(object.parse(indexed.frontmatter).due, '2026-11-04T00:00:00.000Z');

    for (const due of ['not a date', '', 17]) {
      const invalid = await this.task({ due });
      const stored = object.parse((await this.db.query('SELECT frontmatter FROM pages_index WHERE id=$1', [invalid])).rows[0]);
      assert.equal(object.parse(stored.frontmatter).due, due, 'malformed due fixture survives API/index unchanged');
    }

    await this.clearPages();
    this.save('fixture-http.json', { readerAllowed: true, outsiderDenied: true, documentIndexed: true, malformedDueValuesPreserved: true });
  }
  save(name: string, value: unknown) {
    fs.writeFileSync(path.join(this.folder, name), JSON.stringify(value, null, 2) + '\n');
  }
  props(extra: Record<string, unknown> = {}) {
    return { due: '2026-11-04', state: 'Todo', assignee: `@${this.reader.username}`, ...extra };
  }
  async task(extra: Record<string, unknown> = {}, kind = 'doc') {
    const title = `REMINDER_PRIVATE_TITLE_${++this.seq}`;
    const properties = this.props(extra);
    const created = await this.fixture('/api/pages', 'POST', { parent: this.space, title, kind, ...(kind === 'doc' ? { properties } : {}) });
    const id = field(created.body, 'id');
    this.pages.push(id);

    if (kind !== 'doc') {
      // The public API stores non-doc properties elsewhere. Inject the index only
      // to prove the scanner filters kind even for a corrupt imported index.
      await this.db.query('UPDATE pages_index SET frontmatter=$2::jsonb WHERE id=$1', [id, JSON.stringify(properties)]);
    }

    if (kind === 'doc') await this.indexed(id, properties);

    return id;
  }
  async indexed(page: string, properties: Record<string, unknown>) {
    // The index keeps a date-time `due` as written ("...T23:30:00Z"); compare it as an instant.
    const sameValue = (key: string, actual: unknown, value: unknown) =>
      key === 'due' && typeof actual === 'string' && typeof value === 'string' && Number.isFinite(Date.parse(actual))
        ? Date.parse(actual) === Date.parse(value)
        : isDeepStrictEqual(actual, value);

    const expected = Object.entries(properties)
      .filter(([, value]) => value !== undefined && value !== null)
      .map(
        ([key, value]) =>
          [
            key,
            key === 'due' && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value) && Number.isFinite(Date.parse(value))
              ? new Date(value).toISOString()
              : value,
          ] satisfies [string, unknown],
      );

    try {
      await until(
        async () => {
          const row = (await this.db.query('SELECT frontmatter FROM pages_index WHERE id=$1', [page])).rows[0];
          const parsed = object.safeParse(row?.frontmatter);

          return parsed.success && expected.every(([key, value]) => sameValue(key, parsed.data[key], value));
        },
        'fixture front matter reaches index',
        15000,
      );
    } catch (error) {
      this.save(
        'fixture-index-failure.json',
        (
          await this.db.query(
            'SELECT p.id,p.kind,p.frontmatter,c.body,c.properties,c.rev,c.indexed_rev,c.index_attempts,c.index_retry_at,c.index_failed_rev FROM pages_index p JOIN page_content c ON c.page_id=p.id WHERE p.id=$1',
            [page],
          )
        ).rows,
      );
      throw new HarnessError(`fixture index did not converge: ${String(error)}`);
    }
  }
  async change(page: string, extra: Record<string, unknown>) {
    const props = object.parse((await this.fixture(`/api/pages/${page}/properties`)).body);
    await this.fixture(`/api/pages/${page}/properties`, 'PUT', { properties: this.props(extra), etag: props.etag });
    await this.indexed(page, this.props(extra));
  }
  async clearPages() {
    for (const page of this.pages.splice(0)) {
      const result = await this.http(`/api/pages/${page}`, 'DELETE', undefined, this.admin);

      if (![200, 204, 404].includes(result.status)) throw new HarnessError(`fixture page cleanup HTTP ${result.status}`);
    }
  }
  async need() {
    const exists = (await this.db.query("SELECT to_regclass('public.task_reminders')::text AS table_name")).rows[0];

    if (!exists.table_name) throw new ProductMissing('Product migration absent: public.task_reminders does not exist; scenario cannot proceed');

    const cols = z
      .array(z.object({ column_name: z.string() }))
      .parse((await this.db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='task_reminders'")).rows)
      .map((r) => r.column_name);

    for (const col of ['id', 'page_id', 'user_id', 'due_date', 'status', 'attempts', 'next_attempt_at', 'created_at', 'settled_at', 'claim_id'])
      if (!cols.includes(col)) throw new ProductMissing(`Product task_reminders.${col} is absent`);
  }
  async rows(page?: string) {
    const result = await this.db.query(
      'SELECT id::text,page_id,user_id::text,due_date::text,status,attempts,next_attempt_at,created_at,settled_at,claim_id::text FROM task_reminders WHERE ($1::text IS NULL OR page_id=$1) ORDER BY page_id,user_id,due_date',
      [page ?? null],
    );

    return z.array(rowSchema).parse(result.rows);
  }
  async row(page: string) {
    const rows = await this.rows(page);
    assert.equal(rows.length, 1, 'exactly one reminder row');

    return rows[0];
  }
  async scan(instance?: Instance) {
    await this.stack.tick(300000, instance);
  }
  async work(instance?: Instance) {
    await this.stack.tick(30000, instance);
  }
  async sent(page: string) {
    await until(() => this.fake.requests.some((r) => r.events.some((e) => e.page.id === page)), `event for ${page}`);

    return this.fake.requests.flatMap((r) => r.events).filter((e) => e.page.id === page);
  }
  async settled(page: string, status: string) {
    await until(async () => (await this.row(page)).status === status, `${status} row`);

    return this.row(page);
  }
  async baseline(extra: Record<string, unknown> = {}) {
    await this.need();
    const page = await this.task(extra);
    await this.scan();
    assert.equal((await this.row(page)).status, 'pending');

    return page;
  }
  async negative(extra: Record<string, unknown>, options: { kind?: string; trash?: boolean } = {}) {
    await this.need();
    const bad = await this.task(extra, options.kind);

    if (options.trash) await this.fixture(`/api/pages/${bad}`, 'DELETE');
    const good = await this.task();
    await this.scan();
    await this.work();
    assert.deepEqual(await this.rows(bad), [], 'ineligible page has no reminder');
    const control = await this.sent(good);
    assert.equal(control.length, 1);
    assert.equal((await this.row(good)).status, 'delivered');
    assert.ok(
      this.fake.requests.every((r) => r.events.every((e) => e.page.id !== bad)),
      'ineligible page never sent',
    );
  }
  async reset() {
    for (const peer of this.stack.live().filter((i) => i.port !== Number(new URL(this.stack.base).port))) await this.stack.stop(peer);
    this.fake.reset();
    await this.stack.clock(instant);
    const exists = (await this.db.query("SELECT to_regclass('public.task_reminders')::text AS table_name")).rows[0];

    if (exists.table_name) await this.db.query('DELETE FROM task_reminders');
    await this.clearPages();
  }
}
