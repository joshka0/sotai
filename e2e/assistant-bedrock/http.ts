import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { object } from './simulator.ts';

export const field = (v: unknown, key: string) => z.string().min(1).parse(object(v)[key]);

export type Actor = { id: string; cookie: string };

export type Auth = { cookie?: string; token?: string };

export class HTTP {
  constructor(
    readonly base: string,
    readonly folder: string,
  ) {}
  async call(route: string, method = 'GET', body?: unknown, auth: Auth = {}) {
    const url = new URL(route, this.base);
    assert.equal(url.origin, this.base);

    const res = await fetch(url, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
      headers: {
        Origin: this.base,
        ...(body === undefined ? {} : { 'Content-Type': body instanceof URLSearchParams ? 'application/x-www-form-urlencoded' : 'application/json' }),
        ...(auth.cookie ? { Cookie: auth.cookie } : {}),
        ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
      },
      body: body === undefined ? undefined : body instanceof URLSearchParams ? body.toString() : JSON.stringify(body),
    });

    const text = await res.text();
    let value: unknown = null;

    try {
      value = JSON.parse(text);
    } catch {}

    fs.appendFileSync(
      path.join(this.folder, 'http.jsonl'),
      JSON.stringify({
        route: url.pathname.replace(/(\/invite\/)[^/]+/, '$1[redacted]'),
        method,
        status: res.status,
        sha256: createHash('sha256').update(text).digest('hex'),
      }) + '\n',
    );

    return { status: res.status, body: value, text, headers: res.headers };
  }
  async json(route: string, method = 'GET', body?: unknown, auth: Auth = {}) {
    const res = await this.call(route, method, body, auth);
    assert.ok(res.status >= 200 && res.status < 300, `${method} ${route}: HTTP ${res.status}`);

    return res.text ? object(res.body) : {};
  }
  async actor(route: string, body: unknown): Promise<Actor> {
    const res = await this.call(route, 'POST', body);
    assert.ok(res.status >= 200 && res.status < 300, 'fixture signup/acceptance');

    const cookie = res.headers
      .getSetCookie()
      .map((v) => v.split(';')[0])
      .join('; ');

    assert.ok(cookie);
    const state = await this.json('/api/auth/state', 'GET', undefined, { cookie });

    return { id: field(state.user, 'id'), cookie };
  }
  async invite(admin: Actor, name: string) {
    const email = `${name}@example.com`;
    const invitation = await this.json('/api/invites', 'POST', { email, grants: [] }, admin);
    const token = new URL(field(invitation, 'url'), this.base).pathname.split('/').at(-1);
    assert.ok(token);

    return this.actor(`/api/invite/${token}/accept`, { email, name, password: 'Bedrock-gate-invented-4829!' });
  }
  async oauth(actor: Actor) {
    const metadata = await this.json('/.well-known/oauth-authorization-server');
    const redirectUri = `${this.base}/gate-callback`;

    const client = await this.json(field(metadata, 'registration_endpoint'), 'POST', {
      client_name: 'Bedrock gate',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    });

    const verifier = randomBytes(32).toString('base64url');
    const state = randomBytes(12).toString('hex');

    const query = new URLSearchParams({
      client_id: field(client, 'client_id'),
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'read write',
      resource: `${this.base}/mcp`,
      state,
      code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    });

    const consent = await this.call(`${field(metadata, 'authorization_endpoint')}?${query}`, 'GET', undefined, actor);
    const target = new URL(consent.headers.get('location') ?? field(consent.body, 'url'), this.base);
    const approved = await this.call('/api/auth/oauth2/consent', 'POST', { accept: true, oauth_query: target.search.slice(1) }, actor);
    const callback = new URL(approved.headers.get('location') ?? z.string().parse(object(approved.body).redirect_uri ?? object(approved.body).url));
    assert.equal(callback.searchParams.get('state'), state);

    const token = await this.json(
      field(metadata, 'token_endpoint'),
      'POST',
      new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: field(client, 'client_id'),
        code: z.string().parse(callback.searchParams.get('code')),
        code_verifier: verifier,
        redirect_uri: redirectUri,
        resource: `${this.base}/mcp`,
      }),
    );

    return field(token, 'access_token');
  }
}

export const eventSchema = z
  .object({ type: z.string(), seq: z.number().optional(), text: z.string().optional(), code: z.string().optional(), reason: z.string().optional() })
  .passthrough();

export type RunEvent = z.infer<typeof eventSchema>;

export class Subscription {
  events: RunEvent[] = [];
  readonly abort = new AbortController();
  readonly done: Promise<void>;
  constructor(base: string, runId: string, actor: Actor, since = 0) {
    this.done = this.consume(`${base}/api/assistant/runs/${runId}/events?since=${since}`, actor);
    // Attach immediately: an assertion must not become an unhandled rejection.
    void this.done.catch(() => undefined);
  }
  private async consume(url: string, actor: Actor) {
    const response = await fetch(url, { headers: { Cookie: actor.cookie }, signal: AbortSignal.any([this.abort.signal, AbortSignal.timeout(20_000)]) });
    assert.equal(response.status, 200, 'event subscription');
    assert.ok(response.body);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = '';

    try {
      for (;;) {
        const { value, done } = await reader.read();

        if (done) break;
        pending += value;

        for (;;) {
          const end = pending.indexOf('\n');

          if (end < 0) break;
          const line = pending.slice(0, end);
          pending = pending.slice(end + 1);

          if (line.trim()) this.events.push(eventSchema.parse(JSON.parse(line)));
        }
      }

      assert.equal(pending.trim(), '', 'NDJSON ended inside an event');
    } finally {
      reader.releaseLock();
    }
  }
}
