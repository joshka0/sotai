import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { S3Client, CreateBucketCommand } from '@aws-sdk/client-s3';
import { Stack, BOOTSTRAP_EMAIL, SCIM_TOKEN } from './stack.ts';
import { sha } from '../theme/evidence.ts';

export const PASSWORD = 'Onboarding-fixture-5821!';

const object = z.record(z.string(), z.unknown());

export type Json = Record<string, unknown>;

/** One signed-in person, by cookie. Requests go to the real server only. */
export class Actor {
  constructor(
    readonly http: HTTP,
    public cookie: string,
    readonly email: string,
    public id = '',
  ) {}
  raw(route: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);

    if (
      this.cookie &&
      this.id &&
      !['GET', 'HEAD', 'OPTIONS'].includes((init.method ?? 'GET').toUpperCase()) &&
      !headers.has('Authorization') &&
      !headers.has('x-sotai-expected-principal')
    ) {
      headers.set('x-sotai-expected-principal', `user:${this.id}`);
    }

    return this.http.raw(route, { ...init, headers: Object.fromEntries(headers) }, this.cookie);
  }
  async json(route: string, method = 'GET', body?: unknown): Promise<Json> {
    const r = await this.raw(route, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    assert.ok(r.status >= 200 && r.status < 300, `${method} ${route} returned ${r.status}: ${r.text.slice(0, 300)}`);

    return r.text ? object.parse(JSON.parse(r.text)) : {};
  }
  async state() {
    return z
      .object({ user: object.nullable(), memberships: z.record(z.string(), z.string()) })
      .passthrough()
      .parse(JSON.parse((await this.raw('/api/auth/state')).text));
  }
  async spaces() {
    return z
      .object({ spaces: z.array(z.object({ slug: z.string(), name: z.string(), myRole: z.string().optional() }).passthrough()) })
      .parse(await this.json('/api/spaces')).spaces;
  }
}

export class HTTP {
  constructor(
    readonly stack: Stack,
    readonly folder: string,
  ) {}
  async raw(route: string, init: RequestInit = {}, cookie = '') {
    const response = await fetch(new URL(route, this.stack.base), {
      redirect: 'manual',
      ...init,
      headers: { Origin: this.stack.base, ...(cookie ? { Cookie: cookie } : {}), ...init.headers },
      signal: AbortSignal.timeout(30_000),
    });

    const text = await response.text();

    if (!/auth|invite|scim/.test(route))
      fs.appendFileSync(
        path.join(this.folder, 'http.jsonl'),
        JSON.stringify({ route, method: init.method ?? 'GET', status: response.status, sha256: sha(text) }) + '\n',
      );

    return { status: response.status, text, headers: response.headers };
  }
  cookieOf(headers: Headers) {
    const cookie = headers
      .getSetCookie()
      .map((v) => v.split(';')[0])
      .join('; ');

    assert.ok(cookie, 'session cookie');

    return cookie;
  }
  async bucket() {
    const env = this.stack.assetEnv();

    const s3 = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: true,
      credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
    });

    try {
      await s3.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET }));
    } catch (error) {
      if (!(error instanceof Error && /BucketAlready/.test(error.name))) throw error;
    } finally {
      s3.destroy();
    }
  }
  /** The first-admin sign-up, the path a new instance offers. */
  async firstAdmin() {
    const r = await this.raw('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: BOOTSTRAP_EMAIL, name: 'Gate Admin', password: PASSWORD }),
    });

    assert.equal(r.status, 200, `first-admin sign-up returned ${r.status}`);
    const admin = new Actor(this, this.cookieOf(r.headers), BOOTSTRAP_EMAIL);
    admin.id = z.string().parse((await admin.state()).user?.id);

    return admin;
  }
  async signIn(email: string) {
    return this.raw('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: PASSWORD }),
    });
  }
  async invite(admin: Actor, email: string, grants: { node: string; role: string }[] = []) {
    const created = await admin.json('/api/invites', 'POST', { email, grants });

    return new URL(z.string().parse(created.url)).pathname.split('/').pop()!;
  }
  /** Invite acceptance over HTTP, with the fields the acceptance form sends. */
  async accept(admin: Actor, email: string, grants: { node: string; role: string }[] = []) {
    const token = await this.invite(admin, email, grants);

    const name = email
      .split('@')[0]
      .replace(/[^a-z]/g, ' ')
      .trim();

    const r = await this.raw(`/api/invite/${token}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, password: PASSWORD, username: email.split('@')[0].replace(/[^a-z0-9]/g, '') }),
    });

    assert.ok(r.status >= 200 && r.status < 300, `invite acceptance returned ${r.status}: ${r.text.slice(0, 200)}`);
    const actor = new Actor(this, this.cookieOf(r.headers), email);
    actor.id = await this.userId(admin, email);

    return actor;
  }
  async userId(admin: Actor, email: string) {
    const users = z.object({ users: z.array(z.object({ id: z.string(), email: z.string() }).passthrough()) }).parse(await admin.json('/api/users')).users;
    const user = users.find((u) => u.email === email);
    assert.ok(user, `user ${email} exists`);

    return user.id;
  }
  scimDeactivate(id: string) {
    return this.raw(`/scim/v2/Users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SCIM_TOKEN}` },
      body: JSON.stringify({ Operations: [{ op: 'replace', path: 'active', value: false }] }),
    });
  }
}

export async function createSpace(admin: Actor, name: string) {
  return z
    .object({ slug: z.string() })
    .passthrough()
    .parse(await admin.json('/api/spaces', 'POST', { name })).slug;
}

/** Instance-wide: every active user reads the space as a viewer through the `everyone` group. */
export async function instanceWide(admin: Actor, space: string) {
  await admin.json(`/api/nodes/${space}/grants/group/everyone`, 'PUT', { role: 'viewer' });
}

export async function grant(admin: Actor, node: string, user: string, role: string) {
  await admin.json(`/api/nodes/${node}/grants/user/${user}`, 'PUT', { role });
}

export async function adminSpaces(admin: Actor) {
  return z.array(z.object({ slug: z.string(), name: z.string() }).passthrough()).parse(JSON.parse((await admin.raw('/api/admin/spaces')).text));
}

type Node = { id: string; title?: string; path?: string; kind?: string; children?: Node[] };

export function flatten(nodes: Node[]): Node[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children ?? [])]);
}

export async function tree(actor: Actor, space: string): Promise<Node[]> {
  const value: unknown = JSON.parse((await actor.raw(`/api/spaces/${space}/tree`)).text);

  const list = Array.isArray(value)
    ? value
    : z
        .object({ tree: z.array(z.unknown()) })
        .passthrough()
        .or(z.object({ nodes: z.array(z.unknown()) }).passthrough())
        .parse(value);

  return (Array.isArray(list) ? list : 'tree' in list ? list.tree : list.nodes) as Node[];
}

/** Every page and folder across every space the admin can see. */
export async function contentCount(admin: Actor) {
  let total = 0;

  for (const s of await adminSpaces(admin)) total += flatten(await tree(admin, s.slug)).length;

  return total;
}
