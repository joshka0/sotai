// The world of the sotai_list_my_tasks gate: people, spaces and task pages made
// through the public REST API of the real server, and MCP calls with each kind
// of token. The gate reads the server's own database only to wait for the page
// index and to check fixtures; it imports no server module.

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import { Client, HarnessError, field, object, type Wire } from '../entra-delegated/client.ts';
import { captureSessionOwner } from '../principal-fixture.ts';
import fs from 'node:fs';
import path from 'node:path';
import * as yamlNS from 'js-yaml';

const yaml = ((yamlNS as unknown as { default?: typeof yamlNS }).default ?? yamlNS) as typeof yamlNS;

/** UTC-11 and UTC+14: their local dates differ by one or two days at every instant. */
export const PAGO = 'Pacific/Pago_Pago';

export const KIRITIMATI = 'Pacific/Kiritimati';

export const todayIn = (zone: string, instant = Date.now()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);

export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export interface Person {
  id: string;
  username: string;
  cookie: string;
  oid?: string;
}

export interface Space {
  id: string;
  slug: string;
}

export interface Page {
  id: string;
  space: string;
  title: string;
  path: string;
}

export const taskSchema = z
  .object({
    id: z.string(),
    space: z.string(),
    title: z.string(),
    path: z.string(),
    url: z.string(),
    due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    state: z.string().nullable(),
    overdue: z.boolean(),
  })
  .strict();

export const answerSchema = z.object({ tasks: z.array(taskSchema), total: z.number().int().nonnegative(), truncated: z.boolean() }).strict();

export type Answer = z.infer<typeof answerSchema>;

export type Task = z.infer<typeof taskSchema>;

export class Kit {
  admin: { cookie: string };
  private outputSchema: Record<string, unknown> | undefined;
  constructor(
    readonly c: Client,
    readonly artifacts: string,
  ) {
    this.admin = { cookie: c.world.admin.cookie };
  }
  save(name: string, value: unknown) {
    fs.writeFileSync(path.join(this.artifacts, name), JSON.stringify(value, null, 2) + '\n');
  }

  /** A fixture request: waits out the rate limiter, and fails as a harness error. */
  async setup(route: string, method = 'GET', body?: unknown, cookie = this.admin.cookie): Promise<unknown> {
    for (let attempt = 0; ; attempt++) {
      const wire = await this.c.world.http(route, method, body, { cookie });

      if (wire.status === 429 && attempt < 6) {
        await delay(Math.min(Math.max(Number(wire.headers.get('retry-after') ?? 5), 1), 70) * 1000);
        continue;
      }

      if (wire.status < 200 || wire.status >= 300) throw new HarnessError(`${method} ${route}: ${wire.status} ${wire.text.slice(0, 300)}`);

      return wire.body;
    }
  }
  async named(person: { id: string; cookie: string; oid?: string }, username: string): Promise<Person> {
    await this.setup(`/api/users/${person.id}`, 'PATCH', { username });

    return { id: person.id, username, cookie: person.cookie, oid: person.oid };
  }
  /** A person who signs in with the fake Microsoft, so an Entra token can name them. */
  async ssoPerson(label: string, username: string) {
    const person = await this.c.person(label);
    // A cookie write declares its session's user, as the web client does.
    captureSessionOwner(person.cookie, person.id);

    return this.named(person, username);
  }
  async pat(person: { cookie: string }, scopes: string[]) {
    return field(await this.setup('/api/me/tokens', 'POST', { name: `My tasks gate ${randomUUID().slice(0, 6)}`, scopes }, person.cookie), 'token');
  }
  async localPerson(label: string, username: string) {
    const actor = await this.c.world.localAccount(label, `${username}.${randomUUID().slice(0, 6)}@example.com`);

    return this.named(actor, username);
  }
  async space(name: string, types: Record<string, string>): Promise<Space> {
    const made = object(await this.setup('/api/spaces', 'POST', { name }));
    const space = { id: field(made, 'id'), slug: field(made, 'slug') };
    await this.setup(`/api/spaces/${space.slug}/property-types`, 'PUT', { types });

    return space;
  }
  grant(node: string, person: Person, role: 'viewer' | 'editor') {
    return this.setup(`/api/nodes/${node}/grants/user/${person.id}`, 'PUT', { role });
  }
  restrict(node: string) {
    return this.setup(`/api/nodes/${node}/restriction`, 'PUT');
  }
  async folder(space: Space, name: string) {
    return field(await this.setup('/api/folders', 'POST', { parent: space.id, name }), 'id');
  }

  /**
   * A document made with these front matter keys in one call, as the properties panel or a task command does.
   * The keys are read as JSON values (a date stays text); Sotai's own writer decides how the file spells them,
   * because a front matter block sent with PUT markdown does not replace the stored one.
   */
  async doc(space: Space, title: string, frontMatter: string, parentPath = 'Tasks', folder?: string): Promise<Page> {
    const properties = object(yaml.load(frontMatter, { schema: yaml.JSON_SCHEMA }));

    const made = object(
      await this.setup(
        '/api/pages',
        'POST',
        folder ? { parent: folder, title, kind: 'doc', properties } : { space: space.slug, parentPath, title, kind: 'doc', properties },
      ),
    );

    return { id: field(made, 'id'), space: space.slug, title, path: field(made, 'path') };
  }
  /** The stored front matter block of a page and its index row, for the receipt. */
  async specimen(page: Page) {
    const body = (await this.c.world.db.query<{ body: string }>('SELECT body FROM page_content WHERE page_id = $1', [page.id])).rows[0]?.body ?? '';

    return { title: page.title, path: page.path, stored: /^---\r?\n[\s\S]*?\r?\n---/.exec(body)?.[0] ?? null, index: await this.frontmatter(page) };
  }
  /** A document made with its properties in one call, as an MCP client or the properties panel would. */
  async quickDoc(space: Space, title: string, properties: Record<string, unknown>, parentPath = 'Tasks'): Promise<Page> {
    const made = object(await this.setup('/api/pages', 'POST', { space: space.slug, parentPath, title, kind: 'doc', properties }));

    return { id: field(made, 'id'), space: space.slug, title, path: field(made, 'path') };
  }
  async other(space: Space, title: string, kind: 'board' | 'table' | 'form', properties: Record<string, unknown>): Promise<Page> {
    const made = object(await this.setup('/api/pages', 'POST', { space: space.slug, parentPath: 'Tasks', title, kind }));
    const id = field(made, 'id');
    const current = object(await this.setup(`/api/pages/${id}/properties`));
    await this.setup(`/api/pages/${id}/properties`, 'PUT', {
      properties: { ...object(current.properties ?? {}), ...properties },
      etag: current.etag,
      merge: true,
    });

    return { id, space: space.slug, title, path: field(made, 'path') };
  }
  async trash(page: Page) {
    await this.setup(`/api/pages/${page.id}`, 'DELETE');
  }
  async restore(page: Page) {
    const items = z.array(z.object({ id: z.string(), pageId: z.string().optional() }).passthrough()).parse(object(await this.setup('/api/trash')).items);
    const item = items.find((entry) => entry.pageId === page.id);

    if (!item) throw new HarnessError(`page ${page.id} is not in the trash`);

    // A restore answers the id of the live page, which is not the trashed page's id.
    return field(await this.setup(`/api/trash/${item.id}/restore`, 'POST', {}), 'pageId');
  }
  /** Waits until the page index holds the current revision of every page. */
  async indexed(pages: Page[]) {
    const ids = pages.map((page) => page.id);
    const deadline = Date.now() + 120_000;

    while (Date.now() < deadline) {
      const { rows } = await this.c.world.db.query<{ n: string }>(
        'SELECT count(*) AS n FROM page_content WHERE page_id = ANY($1::text[]) AND indexed_rev < rev',
        [ids],
      );

      const present = await this.c.world.db.query<{ n: string }>('SELECT count(*) AS n FROM pages_index WHERE id = ANY($1::text[])', [ids]);

      if (Number(rows[0].n) === 0 && Number(present.rows[0].n) === ids.length) return;
      await delay(200);
    }

    throw new HarnessError('the page index did not converge in 120 s');
  }
  async frontmatter(page: Page): Promise<Record<string, unknown>> {
    const { rows } = await this.c.world.db.query<{ frontmatter: unknown; kind: string }>('SELECT frontmatter, kind FROM pages_index WHERE id = $1', [page.id]);

    return object(rows[0]?.frontmatter ?? {});
  }

  /** An OAuth access token with the scope `read` only, through the real authorization code flow. */
  async oauthRead(person: Person) {
    const c = this.c,
      base = c.base;

    const metadata = c.ok(await c.http('/.well-known/oauth-authorization-server'), 'OAuth metadata');

    const registered = c.ok(
      await c.http(field(metadata, 'registration_endpoint'), 'POST', {
        client_name: 'My tasks gate',
        redirect_uris: [`${base}/gate-callback`],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
      'OAuth register',
    );

    const clientId = field(registered, 'client_id'),
      verifier = randomBytes(32).toString('base64url'),
      state = randomUUID();

    const query = new URLSearchParams({
      client_id: clientId,
      redirect_uri: `${base}/gate-callback`,
      response_type: 'code',
      scope: 'read',
      resource: `${base}/mcp`,
      state,
      code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    });

    const auth = await c.world.http(`${field(metadata, 'authorization_endpoint')}?${query}`, 'GET', undefined, { cookie: person.cookie });
    const consentURL = auth.headers.get('location') ?? field(auth.body, 'url');

    const approved = await c.world.http(
      '/api/auth/oauth2/consent',
      'POST',
      { accept: true, oauth_query: new URL(consentURL, base).search.slice(1) },
      { cookie: person.cookie },
    );

    const redirect = approved.headers.get('location') ?? z.string().parse(object(approved.body).redirect_uri ?? object(approved.body).url);
    const callback = new URL(redirect);
    assert.equal(callback.searchParams.get('state'), state);
    const code = z.string().parse(callback.searchParams.get('code'));

    const issued = c.ok(
      await c.http(
        field(metadata, 'token_endpoint'),
        'POST',
        new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: clientId,
          code,
          code_verifier: verifier,
          redirect_uri: `${base}/gate-callback`,
          resource: `${base}/mcp`,
        }),
      ),
      'OAuth exchange',
    );

    const scopes = field(issued, 'scope').split(' ');
    assert.ok(scopes.includes('read') && !scopes.includes('write'), `the fixture token must not carry write: ${scopes.join(' ')}`);

    return field(issued, 'access_token');
  }

  // ---- MCP
  async tools(token: string): Promise<Record<string, unknown>[]> {
    const wire: Wire = await this.c.http('/mcp', 'POST', { jsonrpc: '2.0', id: 3, method: 'tools/list' }, { token });
    assert.equal(wire.status, 200, `tools/list: HTTP ${wire.status}`);

    return z.array(z.record(z.string(), z.unknown())).parse(object(object(wire.body).result).tools);
  }
  /** One sotai_list_my_tasks call: the raw tool result. */
  async call(token: string, args: Record<string, unknown> = {}) {
    const result = await this.c.tool(token, 'sotai_list_my_tasks', args);
    const content = z.array(z.object({ type: z.string(), text: z.string().optional() }).passthrough()).parse(result.content ?? []);

    return { isError: result.isError === true, structured: result.structuredContent, text: content.map((part) => part.text ?? '').join('\n') };
  }
  /** One successful call: the structured answer, checked against the output schema the server publishes, and equal to the text form. */
  async list(token: string, args: Record<string, unknown> = {}): Promise<Answer> {
    const result = await this.call(token, args);
    assert.equal(result.isError, false, `sotai_list_my_tasks refused: ${result.text.slice(0, 300)}`);

    if (!this.outputSchema) {
      const tool = (await this.tools(token)).find((entry) => entry.name === 'sotai_list_my_tasks');
      assert.ok(tool?.outputSchema, 'sotai_list_my_tasks publishes an output schema');
      this.outputSchema = object(tool.outputSchema);
    }

    const verdict = new AjvJsonSchemaValidator().getValidator(this.outputSchema as never)(result.structured);
    assert.ok(verdict.valid, `structuredContent violates the output schema: ${verdict.errorMessage}`);
    assert.deepEqual(JSON.parse(result.text), result.structured, 'the text content carries the same answer');

    return answerSchema.parse(result.structured);
  }
}

export const ids = (answer: Answer) => answer.tasks.map((task) => task.id);

export const sleepUntilStable = async (zones: string[], run: () => Promise<void>) => {
  // A check that depends on "today" runs again when a zone's date turned over during it.
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = zones.map((zone) => todayIn(zone));

    try {
      await run();

      return;
    } catch (error) {
      if (attempt === 1 || zones.every((zone, i) => todayIn(zone) === before[i])) throw error;
    }
  }
};

export { HarnessError };
