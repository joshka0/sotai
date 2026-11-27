// Tests for the people list of the `user` column (TP-170): it comes from the space, stays valid for five minutes, and a failure leaves it empty.
import { Effect } from 'effect';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const listMentionable = vi.fn();

vi.mock('../../api', () => ({ api: { listMentionable: (space: string) => listMentionable(space) } }));

let LoadMentionable: typeof import('./command')['LoadMentionable'];

const load = async (space: string) => {
  return Effect.runPromise((LoadMentionable({ space }) as unknown as { effect: Effect.Effect<{ mentionable: ReadonlyArray<string> }> }).effect);
};

beforeEach(async () => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-03T10:00:00Z')); listMentionable.mockReset(); vi.resetModules(); ({ LoadMentionable } = await import('./command')); });

afterEach(() => { vi.useRealTimers(); });

describe('the mentionable people', () => {
  it('TP-170 the list comes from the space, and is reused for five minutes, then asked for again', async () => {
    listMentionable.mockResolvedValue({ users: [{ username: 'mira' }, { username: 'tomas' }] });
    expect((await load('ops')).mentionable).toEqual(['mira', 'tomas']);
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    await load('ops');
    expect(listMentionable).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(61_000);
    await load('ops');
    expect(listMentionable).toHaveBeenCalledTimes(2);
    await load('other');
    expect(listMentionable).toHaveBeenLastCalledWith('other');
  });

  it('TP-170 a failed request leaves the list empty, and the failure is not kept', async () => {
    listMentionable.mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce({ users: [{ username: 'ines' }] });
    expect((await load('ops')).mentionable).toEqual([]);
    expect((await load('ops')).mentionable).toEqual(['ines']);
  });
});
