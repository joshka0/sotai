// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { LoadList } from './command';
import { Message } from './message';
import { init, update } from './update';
import { handbookLink, roadmapLink, runCommand } from './acceptance.steps';
import { jsonResponse } from '../../fk/network.steps';

afterEach(() => { vi.unstubAllGlobals(); });

test.each([false, true])('a list answer closes the old confirmation and keeps pending revoke busy=%s', async pending => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ shares: [roadmapLink, handbookLink] })));
  const first = (await runCommand(LoadList({}))).message;

  if (first._tag !== 'LoadedList') throw new Error('Expected the initial list');
  const ready = update(init({ locale: 'en' }).model, first).model;
  const asked = update(ready, Message.RevokeAsked({ id: first.rows[0]!.id })).model;
  const confirming = pending ? update(asked, Message.RevokeConfirmed()).model : asked;
  const reloaded = (await runCommand(LoadList({}))).message;

  for (const answer of [reloaded, Message.LoadedList({ rows: [] }), Message.FailedList()]) {
    const next = update(confirming, answer).model;
    expect(next.revoking).toBeNull();
    expect(next.busy).toBe(pending);
    expect(update(next, Message.RevokeConfirmed()).commands ?? []).toEqual([]);
  }
});
