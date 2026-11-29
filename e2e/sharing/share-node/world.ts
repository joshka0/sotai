// Black-box client for one running Sotai server: accounts, tokens, spaces, pages, REST and MCP calls,
// and read-only probes of the database the server itself writes. Fixtures use the product's own routes.
import { createHash, randomBytes } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Client as PgClient, type Pool } from 'pg';
import { BOOTSTRAP_EMAIL, type RunningServer } from './stack.ts';

export const PASSWORD = 'Share-node-local-password-482!';

export type Role = 'viewer' | 'commenter' | 'editor' | 'manager';

export type Credential = { cookie?: string; token?: string; principal?: string | null };

export interface Wire {
  status: number;
  body: any;
  text: string;
}

export interface Person {
  id: string;
  email: string;
  name: string;
  username: string;
  cookie: string;
}

export interface Pat {
  id: string;
  token: string;
  name: string;
}

export interface McpResult {
  isError: boolean;
  text: string;
  structured: any;
  raw: any;
}

export class World {
  admin!: Person;
  readonly stamp = randomBytes(3).toString('hex');
  private counter = 0;
  constructor(readonly server: RunningServer) {}
  get base() {
    return this.server.base;
  }
  get pool(): Pool {
    return this.server.pool;
  }
  unique(label: string) {
    return `${label}${this.stamp}${(this.counter++).toString(36)}`;
  }

  /** One HTTP call. A cookie write carries the expected-principal header of its session owner, as the web client does; pass `principal` to override (null omits it). */
  async http(path: string, method = 'GET', body?: unknown, who: Credential = {}, extra: Record<string, string> = {}): Promise<Wire> {
    const headers: Record<string, string> = { Origin: this.base, Accept: 'application/json', ...extra };

    if (who.cookie) headers.Cookie = who.cookie;

    if (who.token) headers.Authorization = `Bearer ${who.token}`;
    const write = !['GET', 'HEAD', 'OPTIONS'].includes(method);

    if (write && who.cookie && !who.token && who.principal !== null && who.principal !== undefined) headers['x-sotai-expected-principal'] = who.principal;

    if (body !== undefined) headers['Content-Type'] = 'application/json';

    for (let attempt = 0; ; attempt++) {
      const response = await fetch(new URL(path, this.base), {
        method,
        headers,
        redirect: 'manual',
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });

      const text = await response.text();

      if (response.status === 429 && attempt < 4) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }

      let parsed: any = null;

      try {
        parsed = JSON.parse(text);
      } catch {
        /* not JSON */
      }

      return { status: response.status, body: parsed, text };
    }
  }
  as(person: Person, principal: string | null | undefined = `user:${person.id}`): Credential {
    return { cookie: person.cookie, principal };
  }
  bearer(token: string): Credential {
    return { token };
  }
  ok(wire: Wire, label: string): any {
    if (wire.status < 200 || wire.status >= 300) throw new Error(`fixture ${label}: HTTP ${wire.status} ${wire.text.slice(0, 200)}`);

    return wire.body;
  }

  // ---- accounts ----
  private async personFrom(response: Response | null, email: string, name: string, cookieHeader?: string): Promise<Person> {
    const cookie = cookieHeader ?? '';
    const state = this.ok(await this.http('/api/auth/state', 'GET', undefined, { cookie }), 'session state');

    return { id: state.user.id, email, name, username: '', cookie };
  }
  private async signCookie(path: string, body: unknown): Promise<string> {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(new URL(path, this.base), {
        method: 'POST',
        headers: { Origin: this.base, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });

      if (response.status === 429 && attempt < 4) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }

      if (!response.ok) throw new Error(`fixture sign-in ${path}: HTTP ${response.status}`);

      return response.headers
        .getSetCookie()
        .map((raw) => raw.split(';')[0])
        .join('; ');
    }
  }
  async bootstrap(): Promise<Person> {
    const cookie = await this.signCookie('/api/auth/sign-up/email', { email: BOOTSTRAP_EMAIL, name: 'Gate administrator', password: PASSWORD });
    this.admin = await this.personFrom(null, BOOTSTRAP_EMAIL, 'Gate administrator', cookie);

    return this.admin;
  }
  /** An ordinary person admitted by invitation, with a username set by the instance administrator. */
  async person(label: string, opts: { admin?: boolean; username?: string | null; email?: string } = {}): Promise<Person> {
    const slug = label.toLowerCase().replace(/[^a-z0-9]/g, '');
    const email = opts.email ?? `${this.unique(slug)}@example.com`;
    const invitation = this.ok(await this.http('/api/invites', 'POST', { email, grants: [] }, this.as(this.admin)), 'invite');
    const token = new URL(invitation.url, this.base).pathname.split('/').at(-1);
    const cookie = await this.signCookie(`/api/invite/${token}/accept`, { email, name: label, password: PASSWORD });
    const person = await this.personFrom(null, email, label, cookie);
    const username = opts.username === undefined ? this.unique(slug).toLowerCase() : opts.username;

    if (username) {
      this.ok(await this.http(`/api/users/${person.id}`, 'PATCH', { username }, this.as(this.admin)), 'username');
      person.username = username;
    }

    if (opts.admin) this.ok(await this.http(`/api/users/${person.id}`, 'PATCH', { isAdmin: true }, this.as(this.admin)), 'promote');

    return person;
  }
  async signIn(person: Person): Promise<Person> {
    return { ...person, cookie: await this.signCookie('/api/auth/sign-in/email', { email: person.email, password: PASSWORD }) };
  }

  // ---- tokens ----
  /** A personal access token: editor ceiling, no node bounds. */
  async pat(owner: Person, scopes: Array<'read' | 'write'> = ['read', 'write'], name = this.unique('token')): Promise<Pat> {
    const made = this.ok(await this.http('/api/me/tokens', 'POST', { name, scopes }, this.as(owner)), 'PAT');

    return { id: made.id, token: made.token, name };
  }
  /** A token with its own ceiling and node bounds (POST /api/agents). Its stored name is "Agent". */
  async boundedToken(owner: Person, maximum: Role, scopeNodes: string[] | null): Promise<Pat> {
    const made = this.ok(await this.http('/api/agents', 'POST', { maximum, scopes: scopeNodes }, this.as(owner)), 'bounded token');

    return { id: made.id, token: made.token, name: made.name };
  }
  async revokeToken(owner: Person, token: Pat): Promise<void> {
    this.ok(await this.http(`/api/me/tokens/${token.id}`, 'DELETE', undefined, this.as(owner)), 'revoke token');
  }

  // ---- content ----
  async space(owner: Person = this.admin, label = 'Gate space'): Promise<string> {
    return (
      this.ok(await this.http('/api/spaces', 'POST', { name: `${label} ${this.unique('')}` }, this.as(owner)), 'space').slug ??
      (() => {
        throw new Error('space has no slug');
      })()
    );
  }
  async page(owner: Person, space: string, parentPath: string, title: string): Promise<{ id: string; path: string }> {
    const meta = this.ok(await this.http('/api/pages', 'POST', { space, parentPath, title }, this.as(owner)), 'page');

    return { id: meta.id, path: meta.relPath ?? meta.path };
  }
  async folder(owner: Person, parent: string, name: string): Promise<string> {
    return this.ok(await this.http('/api/folders', 'POST', { parent, name }, this.as(owner)), 'folder').id;
  }
  /** Grant through the existing id route, as the instance administrator unless told otherwise. */
  async grant(node: string, kind: 'user' | 'group' | 'agent', who: string, role: Role, by: Person = this.admin): Promise<void> {
    this.ok(await this.http(`/api/nodes/${node}/grants/${kind}/${who}`, 'PUT', { role }, this.as(by)), `grant ${role}`);
  }
  async restrict(node: string, by: Person = this.admin): Promise<void> {
    this.ok(await this.http(`/api/nodes/${node}/restriction`, 'PUT', undefined, this.as(by)), 'restrict');
  }
  async tree(space: string, by: Person = this.admin): Promise<Array<{ id: string; path: string; kind: string; children: any[] }>> {
    const flat = (nodes: any[]): any[] => nodes.flatMap((n) => [n, ...flat(n.children ?? [])]);

    return flat(this.ok(await this.http(`/api/spaces/${space}/tree`, 'GET', undefined, this.as(by)), 'tree').tree);
  }

  // ---- the feature ----
  share(who: Credential, body: unknown, extra: Record<string, string> = {}): Promise<Wire> {
    return this.http('/api/nodes/share', 'POST', body, who, extra);
  }
  private mcpClients: Client[] = [];
  async mcpClient(token: string, headers: Record<string, string> = {}): Promise<Client> {
    const client = new Client({ name: 'share-node-gate', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL('/mcp', this.base), { requestInit: { headers: { Authorization: `Bearer ${token}`, ...headers } } }),
    );
    this.mcpClients.push(client);

    return client;
  }
  async mcp(token: string, name: string, args: Record<string, unknown>, headers: Record<string, string> = {}): Promise<McpResult> {
    const client = await this.mcpClient(token, headers);

    try {
      const raw: any = await client.callTool({ name, arguments: args });
      const text = (raw.content ?? []).map((c: any) => c.text ?? '').join('\n');

      return { isError: raw.isError === true, text, structured: raw.structuredContent, raw };
    } catch (error) {
      return { isError: true, text: String((error as Error).message), structured: undefined, raw: error };
    } finally {
      await client.close().catch(() => undefined);
    }
  }
  shareMcp(token: string, args: unknown, headers: Record<string, string> = {}) {
    return this.mcp(token, 'sotai_share_node', args as Record<string, unknown>, headers);
  }
  async close() {
    await Promise.all(this.mcpClients.map((c) => c.close().catch(() => undefined)));
  }

  // ---- raw MCP, queue control, OAuth ----
  /** One JSON-RPC call to /mcp without the SDK client, to see the HTTP status of a refusal. */
  async rawMcp(headers: Record<string, string>, name: string, args: unknown): Promise<Wire> {
    const response = await fetch(new URL('/mcp', this.base), {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
      headers: { Origin: this.base, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    });

    const text = await response.text();
    let parsed: any = null;

    try {
      parsed = JSON.parse(text);
    } catch {
      const data = text.split('\n').find((l) => l.startsWith('data:'));

      if (data) {
        try {
          parsed = JSON.parse(data.slice(5));
        } catch {
          /* not JSON */
        }
      }
    }

    return { status: response.status, body: parsed, text };
  }
  /** Takes the authorization queue lock in another connection: every authorization transaction of the server waits behind it. */
  async holdQueue(): Promise<{ waiters(): Promise<number>; waitFor(count: number, ms?: number): Promise<boolean>; release(): Promise<void> }> {
    const lock = new PgClient({ connectionString: this.server.databaseUrl });
    await lock.connect();
    await lock.query('BEGIN');
    await lock.query('SELECT pg_advisory_xact_lock($1, 0)', [590161]);

    const waiters = async () =>
      Number(
        (await this.pool.query("SELECT count(*) AS n FROM pg_locks WHERE locktype='advisory' AND classid=590161::oid AND objid=0 AND NOT granted")).rows[0].n,
      );

    let released = false;

    return {
      waiters,
      async waitFor(count, ms = 10_000) {
        const until = Date.now() + ms;

        while (Date.now() < until) {
          if ((await waiters()) >= count) return true;
          await new Promise((r) => setTimeout(r, 100));
        }

        return false;
      },
      async release() {
        if (released) return;
        released = true;
        await lock.query('COMMIT').catch(() => undefined);
        await lock.end().catch(() => undefined);
      },
    };
  }
  /** A real MCP OAuth access token (`folio_oat_...`) with read and write scope, through consent. */
  async oauthToken(person: Person): Promise<string> {
    const metadata = this.ok(await this.http('/.well-known/oauth-authorization-server'), 'OAuth discovery');
    const redirect = `${this.base}/gate-callback`;

    const registered = this.ok(
      await this.http(new URL(metadata.registration_endpoint, this.base).pathname, 'POST', {
        client_name: 'Share gate',
        redirect_uris: [redirect],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
      'OAuth registration',
    );

    const verifier = randomBytes(32).toString('base64url');
    const state = randomBytes(12).toString('hex');

    const query = new URLSearchParams({
      client_id: registered.client_id,
      redirect_uri: redirect,
      response_type: 'code',
      scope: 'read write',
      resource: `${this.base}/mcp`,
      state,
      code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    });

    const authorize = await fetch(`${metadata.authorization_endpoint}?${query}`, { redirect: 'manual', headers: { Cookie: person.cookie, Origin: this.base } });
    const consentUrl = authorize.headers.get('location') ?? (await authorize.json()).url;

    const approved = await fetch(new URL('/api/auth/oauth2/consent', this.base), {
      method: 'POST',
      redirect: 'manual',
      headers: { Cookie: person.cookie, Origin: this.base, 'Content-Type': 'application/json', 'x-sotai-expected-principal': `user:${person.id}` },
      body: JSON.stringify({ accept: true, oauth_query: new URL(consentUrl, this.base).search.slice(1) }),
    });

    const approvedBody = approved.headers.get('location') ? {} : await approved.json();
    const location = approved.headers.get('location') ?? approvedBody.redirect_uri ?? approvedBody.url;
    const code = new URL(location).searchParams.get('code');

    if (!code) throw new Error('fixture: OAuth consent returned no code');

    const issued = await fetch(metadata.token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: this.base },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: registered.client_id,
        code,
        code_verifier: verifier,
        redirect_uri: redirect,
        resource: `${this.base}/mcp`,
      }).toString(),
    });

    const token = (await issued.json()).access_token;

    if (typeof token !== 'string') throw new Error('fixture: OAuth token exchange failed');

    return token;
  }
  /** A person who holds `role` on the space through a grant (not an administrator). */
  async member(space: string, role: Role, label: string = role): Promise<Person> {
    const p = await this.person(label);
    await this.grant(space, 'user', p.id, role);

    return p;
  }

  // ---- observation ----
  /** The role `who` effectively holds on `node` and what they can do. */
  async access(who: Person, node: string): Promise<{ status: number; role?: string; can?: Record<string, boolean> }> {
    const wire = await this.http(`/api/nodes/${node}`, 'GET', undefined, this.as(who));

    return { status: wire.status, role: wire.body?.role, can: wire.body?.can };
  }
  /** Direct grants on `node` as the administrator lists them. */
  async grantsOn(node: string): Promise<any[]> {
    return this.ok(await this.http(`/api/nodes/${node}/grants`, 'GET', undefined, this.as(this.admin)), 'grants').grants;
  }
  async auditOf(space: string, by: Person = this.admin): Promise<Wire> {
    return this.http(`/api/nodes/${space}/audit`, 'GET', undefined, this.as(by));
  }
  async nat(kind: string, id: string): Promise<number> {
    const row = (await this.pool.query('SELECT nat FROM authorization_ids WHERE kind=$1 AND id=$2', [kind, id])).rows[0];

    if (!row) throw new Error(`no ${kind} id ${id}`);

    return Number(row.nat);
  }
  async logSequence(): Promise<number> {
    return Number((await this.pool.query('SELECT COALESCE(max(sequence),0) AS s FROM authorization_log')).rows[0].s);
  }
  /** Accepted Grant and Revoke events after `after`, with nat ids resolved to the external ids the routes use. */
  async events(after: number): Promise<Array<{ sequence: number; actor: { $: string; id: number; external: string }; command: any }>> {
    const rows = (
      await this.pool.query(
        `SELECT sequence, record FROM authorization_log WHERE sequence > $1 AND record->>'$'='Event' AND record->'command'->>'$' IN ('Grant','Revoke') ORDER BY sequence`,
        [after],
      )
    ).rows;

    const ext = new Map<string, string>((await this.pool.query('SELECT kind, nat, id FROM authorization_ids')).rows.map((r) => [`${r.kind}:${r.nat}`, r.id]));
    const kindOf = (tag: string) => ({ Person: 'user', Token: 'agent', User: 'user', Agent: 'agent', Group: 'group' } as Record<string, string>)[tag] ?? 'node';

    return rows.map((r) => {
      const a = r.record.actor,
        c = r.record.command;

      return {
        sequence: Number(r.sequence),
        actor: { ...a, external: ext.get(`${kindOf(a.$)}:${a.id}`) ?? '' },
        command: {
          ...c,
          resourceId: ext.get(`node:${c.resource}`),
          granteeId: c.grantee ? { $: c.grantee.$, id: ext.get(`${kindOf(c.grantee.$)}:${c.grantee.id}`) ?? c.grantee.id } : undefined,
        },
      };
    });
  }
}
