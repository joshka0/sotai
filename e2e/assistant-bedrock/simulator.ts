import assert from 'node:assert/strict';
import { ports } from './ports.ts';
import http, { type ServerResponse } from 'node:http';
import http2, { type Http2ServerResponse, type ServerHttp2Session } from 'node:http2';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { encode, answer, type Event } from './eventstream.ts';

export const MODEL = 'eu.anthropic.claude-haiku-5-5';

export const PORT = ports.bedrock;

export const object = (value: unknown) => z.record(z.string(), z.unknown()).parse(value);

export type Request = { model: string; body: Record<string, unknown>; bytes: number; signed: boolean; credentialVersion: number; closed: boolean };

export type Reply = { events: Event[]; hold?: boolean; status?: number; errorType?: string; pauseMs?: number; fragment?: boolean };

export class Simulator {
  requests: Request[] = [];
  errors: string[] = [];
  replies: Reply[] = [];
  pending = new Set<Http2ServerResponse>();
  private credentialPending = new Set<ServerResponse>();
  private sessions = new Set<ServerHttp2Session>();
  handler: ((round: number) => Reply) | undefined;
  credentialCalls = 0;
  holdCredentials = false;
  readonly endpoint = `http://127.0.0.1:${PORT}`;
  readonly credentialEndpoint = `http://127.0.0.1:${ports.credentials}/credentials`;
  private server = http2
    .createServer((req, res) => {
      void this.respond(req, res).catch((error) => {
        this.errors.push(String(error));
        res.destroy();
      });
    })
    .on('session', (session) => {
      this.sessions.add(session);
      session.on('close', () => this.sessions.delete(session));
      session.on('error', () => undefined);
    });
  private credentials = http.createServer((req, res) => {
    if (req.url !== '/credentials') {
      res.writeHead(404);
      res.end();

      return;
    }

    this.credentialCalls++;
    this.credentialPending.add(res);
    res.on('close', () => this.credentialPending.delete(res));

    if (!this.holdCredentials) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          AccessKeyId: `AKIDGATE${this.credentialCalls}`,
          SecretAccessKey: 'invented-container-provider-only',
          Token: 'invented-short-lived-token',
          Expiration: new Date(Date.now() + 30_000).toISOString(),
        }),
      );
    }
  });
  private async respond(req: http2.Http2ServerRequest, res: Http2ServerResponse) {
    const chunks: Buffer[] = [];

    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const bytes = Buffer.concat(chunks);
    const route = new URL(req.url ?? '/', this.endpoint);
    assert.equal(req.method, 'POST');
    assert.match(route.pathname, /^\/model\/[^/]+\/converse-stream$/);
    const model = decodeURIComponent(route.pathname.split('/')[2]);
    const auth = req.headers.authorization ?? '';
    const credentialVersion = Number(/Credential=AKIDGATE(\d+)\//.exec(auth)?.[1] ?? 0);

    const record: Request = {
      model,
      body: object(JSON.parse(bytes.toString())),
      bytes: bytes.length,
      signed: /^AWS4-HMAC-SHA256 /.test(auth) && auth.includes('/eu-west-1/bedrock/aws4_request'),
      credentialVersion,
      closed: false,
    };

    assert.ok(record.signed, 'simulator requires SDK SigV4 authentication');
    this.requests.push(record);
    this.pending.add(res);
    res.on('close', () => {
      record.closed = true;
      this.pending.delete(res);
    });
    const reply = this.handler?.(this.requests.length) ?? this.replies.shift() ?? { events: answer() };

    if (reply.status) {
      res.writeHead(reply.status, {
        'content-type': 'application/json',
        'x-amzn-errortype': reply.errorType ?? 'InternalServerException',
        'x-amzn-requestid': 'opaque-gate-request',
      });
      res.end(JSON.stringify({ message: 'PRIVATE_ERROR_SENTINEL prompt /home/secret arn:aws:iam::111122223333:role/private Authorization=PRIVATE_HEADER' }));

      return;
    }

    res.writeHead(200, { 'content-type': 'application/vnd.amazon.eventstream', 'x-amzn-requestid': 'opaque-gate-request' });
    res.write(Buffer.alloc(0));

    for (const item of reply.events) {
      if (res.destroyed) break;
      const frame = encode(item);

      if (reply.fragment) {
        for (let offset = 0; offset < frame.length; offset += 7) res.write(frame.subarray(offset, offset + 7));
      } else res.write(frame);

      if (reply.pauseMs) await delay(reply.pauseMs);
    }

    if (!reply.hold && !res.destroyed) res.end();
  }
  async open() {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(PORT, '127.0.0.1', resolve);
    });
    await new Promise<void>((resolve, reject) => {
      this.credentials.once('error', reject);
      this.credentials.listen(ports.credentials, '127.0.0.1', resolve);
    });
  }
  reset(replies: Reply[] = []) {
    for (const response of this.pending) response.destroy();

    for (const response of this.credentialPending) response.destroy();
    this.credentialPending.clear();
    this.pending.clear();
    this.requests = [];
    this.errors = [];
    this.replies = replies;
    this.handler = undefined;
    this.credentialCalls = 0;
    this.holdCredentials = false;
  }
  release(events: Event[] = answer()) {
    for (const res of this.pending) {
      for (const item of events) res.write(encode(item));
      res.end();
    }
  }
  async close() {
    this.reset();

    for (const session of this.sessions) session.destroy();
    this.credentials.closeAllConnections();
    await Promise.all([
      new Promise<void>((resolve, reject) => this.server.close((error) => (error ? reject(error) : resolve()))),
      new Promise<void>((resolve, reject) => this.credentials.close((error) => (error ? reject(error) : resolve()))),
    ]);
  }
}
