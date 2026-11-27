import { spawnSync } from 'node:child_process';
import { Effect, Exit } from 'effect';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../api';
import { attempt } from './attempt';

describe('attempt', () => {
  it('keeps the rejection, so a status can decide the message', async () => {
    const failure = new ApiError(409, 'taken');
    const exit = await Effect.runPromiseExit(attempt(() => Promise.reject(failure)).pipe(Effect.flip));
    expect(Exit.isSuccess(exit) && exit.value).toBe(failure);
  });

  it('is the only way product code in web/src/app turns a promise into an Effect with no catch', () => {
    // git grep exits 1 when nothing matches, which is the state this test wants.
    const found = spawnSync('git', ['grep', '-lF', 'Effect.tryPromise(() =>', '--', 'web/src/app'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
    expect(found.filter(file => !file.includes('.test.') && !file.includes('.steps.'))).toEqual([]);
  });
});
