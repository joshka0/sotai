/**
 * The policy cache never moves to an older revision (tla/assistant-runtime,
 * PolicyCacheDoesNotRegress and NoStepAfterOffOrAbort). Database replies can
 * arrive in any order: a cold SELECT that read the row before an Off was
 * stored, or the reply of an earlier UPDATE that arrives after a later one.
 * The pool is mocked so that each test decides the reply order.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssistantRuntimePolicy } from '../../shared/contracts.js';

interface Row { runtime: string; bedrock_model_id: string | null; runtime_revision: number }

const pool = vi.hoisted(() => ({
  replies: [] as Array<(row: Row) => void>,
}));

vi.mock('../db/pool.js', () => ({
  queryOne: vi.fn(() => new Promise<Row>((resolve) => { pool.replies.push(resolve); })),
}));

const row = (runtime: string, revision: number): Row => ({ runtime, bedrock_model_id: null, runtime_revision: revision });

async function loadPolicy() {
  vi.resetModules();

  return import('./runtimePolicy.js');
}

describe('runtime policy cache: replies out of order never roll it back', () => {
  beforeEach(() => {
    pool.replies.length = 0;
  });

  it('Off stored while a cold read is pending: the late read does not bring Cursor back (Off trace)', async () => {
    const policy = await loadPolicy();
    const coldRead = policy.currentPolicy();
    const off = policy.savePolicy({ runtime: 'off' }, 'admin');
    const [selectReply, updateReply] = pool.replies;
    updateReply!(row('off', 1));
    await off;
    selectReply!(row('cursor', 0));
    expect((await coldRead).runtime).toBe('off');
    expect(policy.cachedPolicy()).toMatchObject({ runtime: 'off', revision: 1 });
    await expect(policy.requireRuntimeOn()).rejects.toMatchObject({ status: 409 });
  });

  it('two saves whose replies arrive in reverse order: the cache keeps the newer revision, and listeners never see the older one (Cache trace)', async () => {
    const policy = await loadPolicy();
    const seen: AssistantRuntimePolicy[] = [];
    policy.onPolicyChange((next) => seen.push(next));
    const first = policy.savePolicy({ runtime: 'cursor' }, 'admin');
    const second = policy.savePolicy({ runtime: 'off' }, 'admin');
    const [firstReply, secondReply] = pool.replies;
    secondReply!(row('off', 2));
    await second;
    firstReply!(row('cursor', 1));
    await first;
    expect(policy.cachedPolicy()).toMatchObject({ runtime: 'off', revision: 2 });
    expect(seen.map((p) => p.revision)).toEqual([2]);
  });
});
