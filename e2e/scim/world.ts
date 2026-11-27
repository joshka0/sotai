// Helpers of the write checks (items 35 to 69): Microsoft sign-in with an
// Entra object id, local accounts, SCIM user bodies, and reads of the Sotai
// side (`/api/users`, the audit log) that the checks compare with SCIM answers.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as auth from '../auth/client.ts';
import type { Fixture } from './seed.ts';
import { Blocked, describe, expectStatus, need, V2, type Res, type ScimClient } from './scim.ts';

export const USER_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:User';

export const ENTERPRISE_SCHEMA = 'urn:ietf:params:scim:schemas:extension:enterprise:2.0:User';

// Entra sign-in of `email` whose ID token carries `oid` (opt-in claim of the
// OIDC mock). A refused sign-in returns no user, so a check can assert on it.
export async function signInWithMicrosoft(email: string, oid: string): Promise<{ cookie: string; user?: { id: string; email: string } }> {
  auth.success(await auth.http(`${auth.issuer}/control`, 'POST', { email, mode: 'valid', tenant: auth.tenant, oid }), 'configure OIDC mock');
  const browser = new auth.Browser();
  const start = auth.success(await auth.http(auth.routes.sso, 'POST', auth.ssoBody(), {}, browser), 'start SSO');
  let url = auth.field(start.body, 'url');

  for (let i = 0; i < 8; i++) {
    const target = new URL(url, auth.base);
    assert.ok([auth.base, auth.issuer].includes(target.origin), 'SSO redirect left the local fixture');

    if (target.origin === auth.base && !target.pathname.startsWith('/api/auth/')) break;
    const step = await auth.http(target.href, 'GET', undefined, {}, browser);
    const location = step.headers.get('location');

    if (!location) break;
    url = new URL(location, target).href;
  }

  const session = await auth.http(auth.routes.session, 'GET', undefined, { cookie: browser.cookie });
  const user = session.body?.user;

  return { cookie: browser.cookie, user: typeof user?.id === 'string' ? { id: user.id, email: user.email } : undefined };
}

export interface UserSpec {
  externalId?: string;
  email: string;
  userName?: string;
  displayName?: string;
  name?: { formatted?: string; givenName?: string; familyName?: string };
  active?: boolean | string;
}

// The body Entra sends (Microsoft's sample, with a work email).
export function userBody(spec: UserSpec) {
  const body: Record<string, unknown> = {
    schemas: [USER_SCHEMA, ENTERPRISE_SCHEMA],
    externalId: spec.externalId ?? randomUUID(),
    userName: spec.userName ?? `upn.${randomUUID().slice(0, 8)}@contoso.example`,
    active: spec.active ?? true,
    emails: [{ primary: true, type: 'work', value: spec.email }],
    meta: { resourceType: 'User' },
    roles: [],
  };

  if (spec.displayName !== undefined) body.displayName = spec.displayName;
  else if (!('displayName' in spec)) body.displayName = 'Gate Person'; // an explicit undefined sends none

  if (spec.name) body.name = spec.name;

  return body;
}

export const freshEmail = (label: string) => `${label}.${randomUUID().slice(0, 8)}@example.com`;

export const memberRef = (id: string, type?: string) => (type ? { value: id, type } : { value: id });

export const valuesOf = (group: any): string[] => ((group?.members ?? []) as any[]).map((m) => m.value).sort();

export const clientError = (r: { status: number }) => r.status >= 400 && r.status < 500;

export interface Provisioned {
  id: string;
  email: string;
  externalId: string;
}

export class World {
  private pool: Provisioned[] = [];

  constructor(
    readonly fx: Fixture,
    readonly scim: ScimClient,
  ) {}

  get admin() {
    return need(this.fx.admin, 'no admin session');
  }

  userUrl = (id: string) => `${V2}/Users/${encodeURIComponent(id)}`;
  groupUrl = (key: string) => `${V2}/Groups/${encodeURIComponent(key)}`;

  // A fixture step that fails is a missing fixture (BLOCKED), not a failed check.
  async step<T>(what: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (e) {
      if (e instanceof Blocked) throw e;
      throw new Blocked(`fixture step "${what}" failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  sotaiUsers = async () => auth.listUsers(this.admin.cookie);
  sotaiUser = async (id: string) => (await this.sotaiUsers()).find((u) => u.id === id);
  sotaiByEmail = async (email: string) => (await this.sotaiUsers()).filter((u) => String(u.email).toLowerCase() === email.toLowerCase());

  async localAccount(label: string, isAdmin = false): Promise<auth.Actor> {
    // An invitation never makes an admin (first sign-in applies grants only); the
    // bootstrap admin sets the role after the account exists, and the flag is asserted.
    return this.step(`local account ${label}`, async () => {
      const account = await auth.member(this.admin, freshEmail(`local.${label}`));

      if (isAdmin) {
        auth.success(await auth.updateUser(this.admin, account.id, { isAdmin: true }), 'PATCH /api/users isAdmin true');
        assert.strictEqual((await this.sotaiUser(account.id))?.isAdmin, true, 'the account is not an instance admin after PATCH');
      }

      return account;
    });
  }

  async provision(spec: UserSpec): Promise<Res> {
    return this.scim.post(`${V2}/Users`, userBody(spec));
  }

  // A fresh active synced user, created by POST /Users with a new object id.
  async newUser(label: string, spec: Partial<UserSpec> = {}): Promise<Provisioned> {
    const email = spec.email ?? freshEmail(`prov.${label}`);
    const externalId = spec.externalId ?? randomUUID();
    const r = await this.provision({ ...spec, email, externalId });
    expectStatus(r, [201], `fixture: POST /Users of ${label}`);

    return { id: need(r.body?.id, `POST /Users of ${label} returned no id: ${describe(r)}`), email, externalId };
  }

  // Active synced users for group checks, created once and reused.
  async users(count: number): Promise<Provisioned[]> {
    while (this.pool.length < count) this.pool.push(await this.step(`synced user ${this.pool.length + 1}`, () => this.newUser(`pool${this.pool.length + 1}`)));

    return this.pool.slice(0, count);
  }

  // Converts the local account with POST /Users, the work email being `email`.
  async convert(local: auth.Actor, spec: Partial<UserSpec> = {}) {
    const externalId = spec.externalId ?? randomUUID();
    const res = await this.provision({ ...spec, email: spec.email ?? local.email, externalId });

    return { res, externalId };
  }

  async login(email: string) {
    return auth.login(email);
  }

  async newSpace(name = 'Gate Space'): Promise<{ id: string; slug: string }> {
    return this.step('space', async () => {
      const body = auth.success(await auth.http(auth.routes.spaces, 'POST', { name: `${name} ${randomUUID().slice(0, 6)}` }, { cookie: this.admin.cookie }), 'create space').body;

      return { id: auth.field(body, 'id'), slug: auth.field(body, 'slug') };
    });
  }

  async grant(space: string, userId: string, role: string) {
    return this.step(`grant ${role}`, async () => auth.success(await auth.http(auth.routes.grant(space, userId), 'PUT', { role }, { cookie: this.admin.cookie }), `grant ${role}`));
  }
}

// The audit log of the stack, read with psql in the database container
// (found by its published port, as the database fault check does).
export function auditRows(action: string, target: string): any[] {
  assert.match(target, /^[0-9a-f-]{36}$/, 'audit target must be a user id');
  const container = execFileSync('docker', ['ps', '-q', '--filter', 'publish=5480'], { encoding: 'utf8' }).trim();
  need(container || undefined, 'the database container was not found by its published port 5480');
  const sql = `SELECT row_to_json(a) FROM audit_log a WHERE action = '${action.replaceAll("'", '')}' AND target = '${target}' ORDER BY at`;
  const out = execFileSync('docker', ['exec', container, 'psql', '-U', 'gate', '-d', 'auth_gate', '-At', '-c', sql], { encoding: 'utf8' });

  return out.split('\n').filter(Boolean).map((line) => JSON.parse(line));
}
