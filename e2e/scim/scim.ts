// SCIM client and check framework of the SCIM gate. Every response is
// recorded, so the transport checks (items 6 and 7) can sweep all of them.

import assert from 'node:assert/strict';

export const ORIGIN = 'http://127.0.0.1:4880';

export const SCIM_JSON = 'application/scim+json';

export const ERROR_SCHEMA = 'urn:ietf:params:scim:api:messages:2.0:Error';

export const LIST_SCHEMA = 'urn:ietf:params:scim:api:messages:2.0:ListResponse';

export const PATCH_SCHEMA = 'urn:ietf:params:scim:api:messages:2.0:PatchOp';

export const GROUP_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:Group';

export interface Res {
  method: string;
  path: string;
  status: number;
  type: string | null;
  text: string;
  body: any;
}

export interface Opts {
  body?: unknown; // an object is sent as JSON, a string as it is
  contentType?: string | null; // null: no Content-Type header
  authorization?: string | null; // null: no Authorization header
}

export class ScimClient {
  readonly log: Res[] = [];

  constructor(
    readonly origin: string,
    readonly token: string,
  ) {}

  async request(method: string, path: string, opts: Opts = {}): Promise<Res> {
    const headers: Record<string, string> = { Accept: SCIM_JSON };
    const authorization = opts.authorization === undefined ? `Bearer ${this.token}` : opts.authorization;

    if (authorization !== null) headers.Authorization = authorization;
    const contentType = opts.contentType === undefined ? SCIM_JSON : opts.contentType;

    if (opts.body !== undefined && contentType !== null) headers['Content-Type'] = contentType;

    const response = await fetch(new URL(path, this.origin), {
      method,
      headers,
      redirect: 'manual',
      body: opts.body === undefined ? undefined : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(15_000),
    });

    const text = await response.text();
    let body: any = null;

    try {
      body = JSON.parse(text);
    } catch {
      // An empty or non-JSON body stays null; the checks decide if that is a failure.
    }

    const res = { method, path, status: response.status, type: response.headers.get('content-type'), text, body };
    this.log.push(res);

    return res;
  }

  get = (path: string, opts?: Opts) => this.request('GET', path, opts);
  post = (path: string, body: unknown, opts?: Opts) => this.request('POST', path, { ...opts, body });
  patch = (path: string, body: unknown, opts?: Opts) => this.request('PATCH', path, { ...opts, body });
  delete = (path: string, opts?: Opts) => this.request('DELETE', path, opts);
}

export const V2 = '/scim/v2';

// Query string with %20 for spaces, as Entra sends it.
export function query(params: Record<string, string | number | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);

  return parts.length ? `?${parts.join('&')}` : '';
}

export const quoted = (value: string) => `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

export function patchOp(op: string, path: string, value: unknown) {
  return { schemas: [PATCH_SCHEMA], Operations: [{ op, path, value }] };
}

export const isScimType = (r: Res) => (r.type ?? '').toLowerCase().split(';')[0].trim() === SCIM_JSON;

export function describe(r: Res): string {
  return `${r.method} ${r.path} answered ${r.status} ${r.type ?? '(no content type)'} ${r.text.slice(0, 300)}`;
}

export function expectStatus(r: Res, statuses: number[], what: string) {
  assert.ok(statuses.includes(r.status), `${what}: expected ${statuses.join(' or ')}; ${describe(r)}`);
}

export function expectList(r: Res, what: string) {
  expectStatus(r, [200], what);
  assert.ok(Array.isArray(r.body?.schemas) && r.body.schemas.includes(LIST_SCHEMA), `${what}: not a ListResponse; ${describe(r)}`);
  assert.ok(Array.isArray(r.body.Resources), `${what}: Resources is not an array; ${describe(r)}`);

  return r.body as { totalResults: number; startIndex: number; itemsPerPage: number; Resources: any[] };
}

export function expectScimError(r: Res, status: number, what: string, scimType?: string) {
  expectStatus(r, [status], what);
  assert.ok(Array.isArray(r.body?.schemas) && r.body.schemas.includes(ERROR_SCHEMA), `${what}: no SCIM error body; ${describe(r)}`);
  assert.equal(r.body.status, String(status), `${what}: error status must be the string "${status}"; ${describe(r)}`);

  if (scimType) assert.equal(r.body.scimType, scimType, `${what}: scimType; ${describe(r)}`);
}

// Pages through a list route with count=100 and returns every resource.
export async function listAll(client: ScimClient, route: string, extra: Record<string, string> = {}) {
  const resources: any[] = [];
  let total = Infinity;

  for (let startIndex = 1; resources.length < total; ) {
    const list = expectList(await client.get(`${V2}/${route}${query({ ...extra, startIndex, count: 100 })}`), `list ${route} from ${startIndex}`);
    total = list.totalResults;

    if (list.Resources.length === 0) break;
    resources.push(...list.Resources);
    startIndex += list.Resources.length;
  }

  return { resources, total };
}

// A check cannot run because a fixture is missing. The gate treats this as a
// failure of the run: a check that never ran protects nothing.
export class Blocked extends Error {}

export function need<T>(value: T | undefined | null, why: string): T {
  if (value === undefined || value === null) throw new Blocked(why);

  return value;
}

export interface Check {
  id: string;
  items: number[]; // FAILURE-LIST.md item numbers; [] for Microsoft sample checks
  title: string;
  run(): Promise<void>;
}

export type Verdict = 'PASS' | 'FAIL' | 'BLOCKED';

export interface Outcome {
  check: Check;
  verdict: Verdict;
  detail: string;
}

export async function runCheck(check: Check): Promise<Outcome> {
  try {
    await check.run();

    return { check, verdict: 'PASS', detail: '' };
  } catch (e) {
    if (e instanceof Blocked) return { check, verdict: 'BLOCKED', detail: e.message };

    return { check, verdict: 'FAIL', detail: e instanceof Error ? e.message : String(e) };
  }
}
