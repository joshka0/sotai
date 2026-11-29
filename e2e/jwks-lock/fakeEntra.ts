/**
 * A fake Entra for the Entra delegated admission acceptance tests (issue #17): one
 * discovery document and one key set per issuer. A test stalls or fails either
 * endpoint. Each request records which PostgreSQL backends held the authorization
 * queue lock when it arrived. A fixture: it reads no product state.
 */
import http from 'node:http';
import { generateKeyPairSync, randomUUID, sign, type KeyPairKeyObjectResult } from 'node:crypto';
import { vi } from 'vitest';
import { z } from 'zod';
import { latch } from '../../server/expectedPrincipal.acceptance.credential.steps.js';
import { __resetAuthConfigForTests } from '../../server/auth/config.js';
import type { AuthorizationLock } from './lockProbe.js';
import { resolveIdentity } from '../../server/auth/identity.js';

/** jose keeps a fetched key set for ten minutes and refetches for an unknown key id after thirty seconds. */
export const KEY_SET_CACHE_SECONDS = 600;

export const KEY_SET_COOLDOWN_SECONDS = 30;

/** The process clock moves forward: `Date.now()` and `new Date()` together. Timers and `performance.now()` stay real. */
export function advanceClock(seconds: number): void {
  if (!vi.isFakeTimers()) vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
  vi.setSystemTime(Date.now() + seconds * 1000);
}

export interface Hold {
  arrived: Promise<void>;
  release: () => void;
}

export interface Arrival {
  path: string;
  /** Backends that held lock 590161 when the request arrived. */
  lockHolders: number[];
}

export interface Issuer {
  issuer: string;
  discoveryPath: string;
  keysPath: string;
}

export interface EntraWorld extends Issuer {
  tenant: string;
  /** Sotai's own app registration (`ENTRA_CLIENT_ID`). */
  api: string;
  audience: string;
  /** The allowed calling app (`azp`). */
  caller: string;
}

export type SigningKey = 'primary' | 'rotated' | 'outside';

type Claim = string | number | readonly string[] | undefined;

type EntraEnv = 'ENTRA_TENANT_ID' | 'ENTRA_CLIENT_ID' | 'ENTRA_ISSUER' | 'ENTRA_API_AUDIENCE' | 'ENTRA_DELEGATED_CLIENT_IDS';

const encoded = (json: string) => Buffer.from(json).toString('base64url');

export class EntraEndpoints {
  origin = '';
  private readonly server = http.createServer((request, response) => void this.answer(request, response));
  private readonly keys: Record<SigningKey, KeyPairKeyObjectResult> = {
    primary: generateKeyPairSync('rsa', { modulusLength: 2048 }),
    rotated: generateKeyPairSync('rsa', { modulusLength: 2048 }),
    outside: generateKeyPairSync('rsa', { modulusLength: 2048 }),
  };
  private readonly published = new Map<string, SigningKey[]>();
  private readonly down = new Set<string>();
  private readonly arrivals: Arrival[] = [];
  private holds: { path: string; stall: 'headers' | 'body'; gate: Promise<void>; arrived: () => void; release: () => void }[] = [];
  private sampling: Promise<void>[] = [];

  constructor(private readonly lock: AuthorizationLock) {}

  async listen(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(0, '127.0.0.1', resolve);
    });
    this.origin = `http://127.0.0.1:${z.object({ port: z.number() }).parse(this.server.address()).port}`;
  }

  async close(): Promise<void> {
    this.releaseAll();
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => { this.server.close(() => resolve()); });
  }

  /** A new issuer with its own discovery document and key set. It publishes the primary key. */
  issuer(): Issuer {
    const path = `/${randomUUID()}`;
    const issuer = { issuer: `${this.origin}${path}/v2.0`, discoveryPath: `${path}/v2.0/.well-known/openid-configuration`, keysPath: `${path}/keys` };
    this.published.set(issuer.keysPath, ['primary']);

    return issuer;
  }

  /** A new issuer, tenant, API and calling app, set as the server's Entra configuration. */
  world(): EntraWorld {
    const api = randomUUID();
    const world = { ...this.issuer(), tenant: randomUUID(), api, audience: `api://${api}`, caller: randomUUID() };
    this.configure(world);

    return world;
  }

  /** Sets the Entra configuration of `world`, with `changes` on top. */
  configure(world: EntraWorld, changes: Partial<Record<EntraEnv, string>> = {}): void {
    const env = {
      ENTRA_TENANT_ID: world.tenant, ENTRA_CLIENT_ID: world.api, ENTRA_CLIENT_SECRET: 'entra-admission-fixture-secret',
      ENTRA_ISSUER: world.issuer, ENTRA_API_AUDIENCE: world.audience, ENTRA_DELEGATED_CLIENT_IDS: world.caller, ...changes,
    };

    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    __resetAuthConfigForTests();
  }

  /** The keys the key set of `issuer` serves from now on. */
  publish(issuer: Issuer, keys: SigningKey[]): void {
    this.published.set(issuer.keysPath, keys);
  }

  /** A delegated access token of `oid` with write scope; `claims` replace or (with undefined) remove a claim. */
  token(world: EntraWorld, oid: string, claims: Record<string, Claim> = {}, signing: { key?: SigningKey; publishedAs?: SigningKey; alg?: 'RS256' | 'RS384' } = {}): string {
    const now = Math.floor(Date.now() / 1000);
    const payload = { iss: world.issuer, aud: world.audience, tid: world.tenant, azp: world.caller, oid, scp: 'Folio.Write', iat: now, nbf: now - 1, exp: now + 3600, jti: randomUUID(), ...claims };
    const key = signing.key ?? 'primary';
    const alg = signing.alg ?? 'RS256';
    const head = `${encoded(JSON.stringify({ alg, typ: 'JWT', kid: signing.publishedAs ?? key }))}.${encoded(JSON.stringify(payload))}`;

    return `${head}.${sign(alg === 'RS256' ? 'RSA-SHA256' : 'RSA-SHA384', Buffer.from(head), this.keys[key].privateKey).toString('base64url')}`;
  }

  /** The next request for `path` stalls until `release()`: before its response headers, or after them inside its body. */
  hold(path: string, stall: 'headers' | 'body'): Hold {
    const gate = latch();
    const seen = latch();
    this.holds.push({ path, stall, gate: gate.promise, arrived: seen.release, release: gate.release });

    return { arrived: seen.promise, release: gate.release };
  }

  /** `path` answers 503 until `available(path)`. */
  unavailable(path: string): void {
    this.down.add(path);
  }

  available(path: string): void {
    this.down.delete(path);
  }

  mark(): number {
    return this.arrivals.length;
  }

  /** The requests that arrived after `mark`, each with its lock sample. */
  async since(mark: number): Promise<Arrival[]> {
    await Promise.all(this.sampling);

    return this.arrivals.slice(mark);
  }

  /** The requests after `mark` that arrived while a backend held lock 590161. */
  async underLock(mark: number): Promise<Arrival[]> {
    return (await this.since(mark)).filter((arrival) => arrival.lockHolders.length > 0);
  }

  /**
   * Empties the product's discovery cache as a failed discovery does: one resolution
   * under an issuer whose discovery answers 404, then the configuration of `world` again.
   */
  async forgetDiscovery(world: EntraWorld, token: string): Promise<void> {
    this.configure(world, { ENTRA_ISSUER: `${this.origin}/${randomUUID()}/v2.0` });

    if (await resolveIdentity({ authorization: `Bearer ${token}` }, 'mcp')) throw new Error('A token resolved under an issuer that has no discovery document');
    this.configure(world);
  }

  releaseAll(): void {
    for (const hold of this.holds) hold.release();
    this.holds = [];
  }

  reset(): void {
    this.releaseAll();
    this.down.clear();
  }

  private async answer(request: http.IncomingMessage, response: http.ServerResponse): Promise<void> {
    const path = request.url ?? '';
    const arrival: Arrival = { path, lockHolders: [] };
    this.arrivals.push(arrival);
    const sampled = this.lock.holders().then((pids) => { arrival.lockHolders = pids; });
    this.sampling.push(sampled);
    await sampled;

    const send = (status: number, body: string) => {
      response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      response.end(body);
    };

    const body = this.document(path);
    const hold = this.holds.find((candidate) => candidate.path === path);

    if (hold) {
      this.holds.splice(this.holds.indexOf(hold), 1);
      hold.arrived();

      if (hold.stall === 'body' && body) {
        response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
        response.write(body.slice(0, 12));
        await hold.gate;
        response.end(body.slice(12));

        return;
      }

      await hold.gate;
    }

    if (this.down.has(path)) return send(503, JSON.stringify({ error: 'unavailable' }));

    if (!body) return send(404, JSON.stringify({ error: 'not_found' }));

    return send(200, body);
  }

  /** The discovery document or the key set at `path`. */
  private document(path: string): string | undefined {
    const keysPath = path.replace(/\/v2\.0\/\.well-known\/openid-configuration$/, '/keys');
    const published = this.published.get(keysPath);

    if (!published) return undefined;

    if (path !== keysPath) return JSON.stringify({ issuer: `${this.origin}${path.replace(/\/\.well-known\/openid-configuration$/, '')}`, jwks_uri: `${this.origin}${keysPath}` });

    return JSON.stringify({ keys: published.map((key) => ({ ...this.keys[key].publicKey.export({ format: 'jwk' }), kid: key, alg: 'RS256', use: 'sig' })) });
  }
}
