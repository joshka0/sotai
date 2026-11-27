// Everything the gate needs from the application, in one place: people, an artifact, and a
// revocation. `app` talks to the real server with the repository's live-session client
// (docs/adr/0045-html-artifacts-interface.md); `stub` talks to stub-app.ts.
import { appBase, proxyBase, target } from './env.ts';

export interface Person { label: string; cookie: string }

export interface Fixture {
  owner: Person; reader: Person; stranger: Person;
  id: string; space: string;
  /** The artifact route, `/a/<id>`. */
  route: string;
  /** The normal page route that mounts the shared viewer. */
  pageRoute: string;
  listRoute: string;
  revokeReader(): Promise<void>;
}

const ANON: Person = { label: 'anonymous', cookie: '' };

export const anonymous = ANON;

async function stubFixture(html: string): Promise<Fixture> {
  const post = (p: string, b: unknown) => fetch(appBase + p, { method: 'POST', body: JSON.stringify(b) });
  const f = await (await post('/__stub/fixture', { html })).json() as Record<string, string>;
  const p = (label: string, sid: string): Person => ({ label, cookie: `sid=${sid}` });

  return { owner: p('owner', f.owner), reader: p('reader', f.reader), stranger: p('stranger', f.stranger), id: f.id, space: f.space,
    route: `/a/${f.id}`, pageRoute: `/s/${f.space}/p/${f.id}`, listRoute: `/s/${f.space}`, revokeReader: async () => void (await post('/__stub/revoke', { id: f.id, sid: f.reader })) };
}

export interface Admin { cookie: string; id: string }

type Wire = { status: number; body: any; text: string };

async function client() {
  // Setup goes through the proxy: PUBLIC_URL is the proxy origin, and a write needs that Origin.
  process.env.AUTHZ_LIVE_GATE_BASE = proxyBase;

  return import('../authz-sockets/client.ts');
}

/** The bootstrap administrator, with HTML artifacts switched on. */
let adminOnce: Promise<Admin> | undefined;

/** One administrator session per run: a repeated sign-up that fails counts toward the sign-in limit. */
export const adminSession = () => (adminOnce ??= makeAdmin());

async function makeAdmin(): Promise<Admin> {
  const c = await client();
  // Sign in first: a sign-up that fails because the account exists counts toward the sign-in limit.
  const signIn = (await c.http('/api/auth/sign-in/email', 'POST', { email: c.BOOTSTRAP_EMAIL, password: c.PASSWORD })) as Awaited<ReturnType<typeof c.http>> & { cookies?: string[] };
  const cookie = (signIn.cookies ?? []).map(x => x.split(';')[0]).join('; ');
  let admin: { id: string; cookie: string };

  if (signIn.status < 300 && cookie) {
    const session = await c.http('/api/auth/get-session', 'GET', undefined, { cookie });
    const { captureSessionOwner } = await import('../principal-fixture.ts');
    captureSessionOwner(cookie, session.body.user.id);
    admin = { id: session.body.user.id, cookie };
  } else admin = await c.admin();
  c.ok(await c.http('/api/admin/html-artifacts', 'PUT', { enabled: true }, { cookie: admin.cookie }), 'enable HTML artifacts');

  return { cookie: admin.cookie, id: admin.id };
}

/** JSON call as a session, through the proxy. */
export async function call(who: { cookie: string }, method: string, route: string, body?: unknown): Promise<Wire> {
  const c = await client();

  return c.http(route, method, body, { cookie: who.cookie });
}

export async function newSpace(admin: Admin, name: string): Promise<{ id: string; slug: string }> {
  const c = await client();
  const body = c.ok(await c.http('/api/spaces', 'POST', { name: `${name} ${Math.random().toString(36).slice(2, 8)}` }, { cookie: admin.cookie }), 'create space');

  return { id: body.id, slug: body.slug ?? body.id };
}

/** Uploads one HTML file as an artifact page; `endpoint` replaces an existing page when given. */
export async function uploadArtifact(admin: Admin, space: string, html: string, opts: { replace?: string; name?: string } = {}): Promise<{ id: string; sha: string }> {
  const { cookieWriteHeaders } = await import('../principal-fixture.ts');
  const form = new FormData();
  form.append('file', new Blob([html], { type: 'text/html' }), opts.name ?? 'demo.html');
  const route = opts.replace ? `/api/pages/${opts.replace}/file` : `/api/spaces/${space}/file`;

  const response = await fetch(new URL(route, proxyBase), { method: 'POST', body: form,
    headers: { Origin: proxyBase, Cookie: admin.cookie, Accept: 'application/json', ...cookieWriteHeaders(admin.cookie, 'POST') } });

  const text = await response.text();
  let page: any = {};

  try { page = JSON.parse(text); } catch { /* reported below */ }

  const id = opts.replace ?? page.id;

  if (!response.ok || typeof id !== 'string') throw new Error(`artifact upload ${route}: ${response.status} ${text.slice(0, 200)}`);

  return { id, sha: (await import('node:crypto')).createHash('sha256').update(html).digest('hex') };
}

let sharedOnce: Promise<string> | undefined;

/** One space per run for the cases that do not delete it: the administrator lists every space, so a space per case makes that list slow. */
export async function sharedSpace(admin: Admin): Promise<string> { return (sharedOnce ??= newSpace(admin, 'Artifact gate').then(s => s.id)); }

async function appFixture(html: string): Promise<Fixture> {
  const c = await client();
  const admin = await adminSession();
  const space = await sharedSpace(admin);
  const reader = await c.person(admin.cookie, 'reader');
  const stranger = await c.person(admin.cookie, 'stranger');
  await c.grant(admin.cookie, space, `user/${reader.id}`, 'viewer');
  const page = await uploadArtifact(admin, space, html);

  return { owner: { label: 'owner', cookie: admin.cookie }, reader: { label: 'reader', cookie: reader.cookie }, stranger: { label: 'stranger', cookie: stranger.cookie },
    id: page.id, space, route: `/a/${page.id}`, pageRoute: `/s/${space}/p/${page.id}`, listRoute: `/s/${space}`,
    revokeReader: () => c.revoke(admin.cookie, space, `user/${reader.id}`) };
}

export const fixture = (html: string) => (target === 'stub' ? stubFixture(html) : appFixture(html));
