import assert from 'node:assert/strict';
import http, { type ServerResponse } from 'node:http';
import { createHash } from 'node:crypto';
import { z } from 'zod';

export const eventSchema = z.object({
  id: z.string().uuid(),
  kind: z.literal('task_due'),
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  user: z.object({ id: z.string().min(1), entraOid: z.string().nullable() }),
  page: z.object({ id: z.string().min(1), title: z.string(), url: z.string().url() }),
});

export type Event = z.infer<typeof eventSchema>;

const bodySchema = z.object({ events: z.array(eventSchema).min(1).max(50) });

export type Outcome = 'delivered' | 'no_chat' | 'retry' | 'missing' | '5xx' | 'timeout';

export type Plan = { outcomes?: Record<string, Outcome>; otherwise: Outcome; hold?: string };

export type Capture = { events: Event[]; token: string; method: string; route: string; closed: boolean; active: boolean; outcomes: Record<string, Outcome> };

export class FakeAgent {
  readonly requests: Capture[] = [];
  readonly errors: string[] = [];
  readonly plans: Plan[] = [];
  readonly holds = new Map<string, (() => void)[]>();
  private responses = new Set<ServerResponse>();
  private server = http.createServer((req, res) => {
    void this.respond(req, res).catch((error) => {
      this.errors.push(String(error));
      res.destroy();
    });
  });
  url = '';
  async open(port = 0) {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, '127.0.0.1', resolve);
    });
    const address = this.server.address();
    assert.ok(address && typeof address !== 'string');
    this.url = `http://127.0.0.1:${address.port}`;
  }
  plan(otherwise: Outcome, hold?: string, outcomes?: Record<string, Outcome>) {
    this.plans.push({ otherwise, hold, outcomes });
  }
  release(name: string) {
    for (const resolve of this.holds.get(name) ?? []) resolve();
    this.holds.delete(name);
  }
  private async respond(req: http.IncomingMessage, res: ServerResponse) {
    if (req.url !== '/api/sotai/events' || req.method !== 'POST') {
      res.writeHead(404);
      res.end();

      return;
    }

    const chunks: Buffer[] = [];

    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const parsed = bodySchema.safeParse(JSON.parse(Buffer.concat(chunks).toString()));

    if (!parsed.success) {
      this.errors.push(parsed.error.message);
      res.writeHead(400);
      res.end();

      return;
    }

    const plan = this.plans.shift() ?? { otherwise: 'delivered' };

    const capture: Capture = {
      events: parsed.data.events,
      token: (req.headers.authorization ?? '').replace(/^Bearer /, ''),
      method: req.method,
      route: req.url,
      closed: false,
      active: true,
      outcomes: Object.fromEntries(parsed.data.events.map((event) => [event.id, plan.outcomes?.[event.id] ?? plan.otherwise])),
    };

    this.requests.push(capture);
    this.responses.add(res);

    const closed = new Promise<void>((resolve) =>
      res.once('close', () => {
        capture.active = false;
        capture.closed = true;
        this.responses.delete(res);
        resolve();
      }),
    );

    const hold = plan.hold;

    if (hold) await Promise.race([closed, new Promise<void>((resolve) => this.holds.set(hold, [...(this.holds.get(hold) ?? []), resolve]))]);

    if (res.destroyed) return;

    if (Object.values(capture.outcomes).includes('timeout')) {
      await closed;

      return;
    }

    if (Object.values(capture.outcomes).includes('5xx')) {
      res.writeHead(503, { 'content-type': 'application/json' });
      res.end('{"error":"invented upstream fault"}');

      return;
    }

    const results = Object.fromEntries(Object.entries(capture.outcomes).filter(([, outcome]) => outcome !== 'missing'));
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ results }));
  }
  receipt() {
    return this.requests.map(({ token, ...capture }) => ({ ...capture, tokenHash: createHash('sha256').update(token).digest('hex') }));
  }
  reset() {
    for (const response of this.responses) response.destroy();

    for (const key of this.holds.keys()) this.release(key);
    this.requests.length = 0;
    this.errors.length = 0;
    this.plans.length = 0;
  }
  async close() {
    this.reset();
    this.server.closeAllConnections();
    await new Promise<void>((resolve, reject) => this.server.close((error) => (error ? reject(error) : resolve())));
  }
}
