/**
 * Every outbound Cursor operation outside a run (model catalog, key check,
 * key storage, shared-key verification) checks the policy in the same
 * synchronous step as the provider call, after the SDK has loaded
 * (docs/design/assistant-bedrock.md, "Changes while runs exist"). Off or
 * another runtime published while the SDK loads means Cursor is never
 * called. The database and the Cursor SDK are replaced; the policy cache and
 * the adapter run unchanged.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });

  return { promise, resolve };
}

const fake = vi.hoisted(() => ({
  sdkLoad: null as null | Promise<void>,
  me: vi.fn(async () => ({ apiKeyName: 'key', userEmail: null })),
  list: vi.fn(async () => [{ id: 'model', displayName: 'Model' }]),
  row: { runtime: 'cursor', bedrock_model_id: null, runtime_revision: 1 },
}));

vi.mock('@cursor/sdk', async () => {
  await fake.sdkLoad;

  return { Cursor: { me: fake.me, models: { list: fake.list } } };
});

vi.mock('../db/pool.js', () => ({ queryOne: vi.fn(async () => ({ ...fake.row })) }));

// Only the run path uses these; they are replaced so that each test loads the adapter fresh and fast.
vi.mock('./cursorTools.js', () => ({}));

vi.mock('./workspace.js', () => ({}));

vi.mock('./context.js', () => ({}));

vi.mock('./cursorCliConfig.js', () => ({}));

async function load() {
  vi.resetModules();
  const policy = await import('./runtimePolicy.js');
  const cursor = await import('./cursorRuntime.js');

  return { policy, cursor };
}

describe('Cursor calls outside runs check the policy right before the call', () => {
  beforeEach(() => {
    fake.me.mockClear();
    fake.list.mockClear();
    fake.row = { runtime: 'cursor', bedrock_model_id: null, runtime_revision: 1 };
  });

  for (const [name, call, provider] of [
    ['model catalog', (c: Awaited<ReturnType<typeof load>>['cursor']) => c.listCursorModels('key'), () => fake.list],
    ['key check', (c: Awaited<ReturnType<typeof load>>['cursor']) => c.verifyCursorApiKey('key'), () => fake.me],
  ] as const) {
    it(`${name}: Off published while the SDK loads, so Cursor is never called`, async () => {
      const sdk = deferred();
      fake.sdkLoad = sdk.promise;
      const { policy, cursor } = await load();
      await policy.currentPolicy();
      const pending = call(cursor);
      fake.row = { runtime: 'off', bedrock_model_id: null, runtime_revision: 2 };
      await policy.savePolicy({ runtime: 'off' }, 'admin');
      sdk.resolve();
      await expect(pending).rejects.toMatchObject({ status: 409 });
      expect(provider()).not.toHaveBeenCalled();
    });
  }

  it('a switch to Bedrock is refused the same way', async () => {
    fake.sdkLoad = null;
    const { policy, cursor } = await load();
    await policy.currentPolicy();
    fake.row = { runtime: 'bedrock', bedrock_model_id: 'eu.anthropic.claude-haiku-5-5', runtime_revision: 2 } as never;
    await policy.savePolicy({ runtime: 'bedrock', bedrockModelId: 'eu.anthropic.claude-haiku-5-5' }, 'admin');
    await expect(cursor.verifyCursorApiKey('key')).rejects.toMatchObject({ status: 409 });
    expect(fake.me).not.toHaveBeenCalled();
  });
});
