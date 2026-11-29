import assert from 'node:assert/strict';
import { z } from 'zod';
import type { World } from './world.ts';
import { ports } from './stack.ts';

export type Case = { id: string; name: string; run: () => Promise<void> };

export function caseContext(w: World) {
  const all: Case[] = [];
  const add = (id: string, name: string, run: Case['run']) => all.push({ id, name, run });
  const peer = () => w.stack.start({}, ports.peer);

  const main = () => {
    const instance = w.stack.live().find((i) => i.port === ports.app);
    assert.ok(instance);

    return instance;
  };

  const asyncWork = () => {
    const promise = w.work();
    void promise.catch(() => undefined);

    return promise;
  };

  const eventCount = () => w.fake.requests.flatMap((r) => r.events).length;

  const oneDelivery = async (extra: Record<string, unknown> = {}) => {
    const page = await w.baseline(extra);
    await w.work();
    const events = await w.sent(page);
    assert.equal(events.length, 1);
    const row = await w.settled(page, 'delivered');
    assert.equal(events[0].id, row.id);
    assert.equal(events[0].due, '2026-11-04');
    assert.equal(events[0].user.id, w.reader.id);
    assert.equal(events[0].page.url, `${w.stack.base}/s/${w.space}/p/${page}`);
    assert.equal(events[0].page.title, z.string().parse((await w.db.query('SELECT title FROM pages_index WHERE id=$1', [page])).rows[0].title));
    assert.ok(row.settled_at);

    return page;
  };

  return { w, all, add, peer, main, asyncWork, eventCount, oneDelivery };
}

export type CaseContext = ReturnType<typeof caseContext>;

export const field = (value: unknown, key: string) => z.string().parse(z.record(z.string(), z.unknown()).parse(value)[key]);
