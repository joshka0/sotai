import { createFenceFixture } from './fenceFixture.ts';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { z } from 'zod';
import { API, type Actor, type Wire, field, ok, object } from './http.ts';
import { Database, quoted } from './database.ts';
import { type Case, Prerequisite, save } from './evidence.ts';
import { WriteHold } from './write-hold.ts';
import { ModelStub } from './model-stub.ts';

const uuid = () => randomUUID();

const track = <T>(promise: Promise<T>) => {
  let settled = false;

  const result = promise
    .then(
      (value) => ({ kind: 'response' as const, value }),
      (error) => ({ kind: 'error' as const, error: String(error) }),
    )
    .finally(() => {
      settled = true;
    });

  return { result, settled: () => settled };
};

async function within<T>(work: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: NodeJS.Timeout | undefined;

  return Promise.race([
    work,
    new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export function fenceCases(api: API, db: Database, admin: Actor, model: ModelStub): Case[] {
  const fixture = createFenceFixture(api, db, admin);
  const { actor, paths } = fixture;
  const tests: Case[] = [];

  for (const [index, path] of paths.entries()) {
    let progress: { removalStatus: number; writeStatus: number; released: boolean } | undefined;

    const check: Case = {
      id: 'W1',
      name: `admin: admitted ${path.name} leaves no personal row`,
      run: async () => {
        const user = await actor(path.name, true);
        const write = await path.prepare(user);
        const hold = new WriteHold(db, api.stack.databaseUrl(), write.table, write.owner, user.id, index + 1);
        let pending: ReturnType<typeof track<Wire>> | undefined;
        let removal: ReturnType<typeof track<Wire>> | undefined;

        try {
          await hold.open();
          pending = track(write.send());
          const writerPid = await hold.waitForWrite(pending.settled);
          removal = track(api.remove(admin, user.id, 'admin'));
          let schedule = 'server-queue-or-unobserved';
          const until = Date.now() + 1000;
          let blockers: Awaited<ReturnType<WriteHold['blockers']>> = [];

          while (Date.now() < until) {
            blockers = await hold.blockers();

            if (removal.settled()) {
              schedule = 'removal-finished-before-release';
              break;
            }

            if (blockers.some((row) => row.pid !== writerPid && z.array(z.number()).parse(row.blockers).includes(writerPid))) {
              schedule = 'removal-waits-for-write';
              break;
            }

            await delay(20);
          }

          await hold.release();
          const finished = await within(Promise.all([pending.result, removal.result]), 15000);
          assert.ok(finished, 'write and removal must finish within 15 seconds after release');
          const [written, removed] = finished;

          const counts =
            write.table === 'authorization_ids'
              ? await db.rows('SELECT count(*)::int AS n FROM share_links WHERE created_by=$1', [user.id])
              : await db.rows(`SELECT count(*)::int AS n FROM ${quoted(write.table)} WHERE ${quoted(write.column)}=$1`, [write.identity]);

          progress = {
            removalStatus: removed.kind === 'response' ? removed.value.status : 0,
            writeStatus: written.kind === 'response' ? written.value.status : 0,
            released: true,
          };
          save(api.folder, `W1-${path.name}.json`, {
            table: write.table,
            writerPid,
            schedule,
            blockers,
            ...progress,
            counts,
            writeError: written.kind === 'error' ? written.error : undefined,
            removalError: removed.kind === 'error' ? removed.error : undefined,
          });
          assert.equal(progress.removalStatus, 204, 'removal must commit');
          assert.equal(Number(counts[0].n), 0, 'personal row survived removal');

          if (schedule === 'removal-finished-before-release' && path.name !== 'notification-delivery')
            assert.equal(progress.writeStatus, 401, 'post-removal target write must be refused');
          else assert.ok([...write.success, 401].includes(progress.writeStatus), `write status ${progress.writeStatus}`);
          await write.verify?.();
        } finally {
          await hold.release();

          if (pending) await pending.result;

          if (removal) await removal.result;
          await hold.close();
        }
      },
    };

    tests.push(check);
    tests.push({
      id: 'W2',
      name: `admin: removal completes with ${path.name} in flight`,
      run: async () => {
        if (!progress) {
          try {
            await check.run();
          } catch (error) {
            if (!progress) throw error;
          }
        }

        assert.ok(progress, 'the in-flight write was not established');
        assert.equal(progress.removalStatus, 204, 'removal failed or did not finish within the release bound');
        assert.equal(progress.released, true);
      },
    });
  }

  for (const path of ['emoji-star', 'saved-search', 'personal-token'])
    tests.push({
      id: 'W4',
      name: `other user ${path} ${path === 'personal-token' ? 'succeeds after queued removal' : 'completes while target removal waits'}`,
      run: async () => {
        const target = await actor(`isolated-${path}`);
        const other = await actor(`other-${path}`);
        const control = paths.find((item) => item.name === path);
        assert.ok(control);
        const write = await control.prepare(other);
        const hold = new WriteHold(db, api.stack.databaseUrl(), write.table, write.owner, target.id, 100 + fixture.serial);
        await hold.open();
        const lock = new Client({ connectionString: api.stack.databaseUrl() });
        await lock.connect();
        let removal: ReturnType<typeof track<Wire>> | undefined;
        let pending: ReturnType<typeof track<Wire>> | undefined;

        try {
          await lock.query('BEGIN');
          await lock.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [target.id]);
          const pid = Number((await lock.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
          removal = track(api.remove(admin, target.id, 'admin'));
          const until = Date.now() + 10000;
          let observed = false;

          while (Date.now() < until) {
            if ((await db.rows('SELECT pid FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))', [pid])).length) {
              observed = true;
              break;
            }

            if (removal.settled()) break;
            await delay(20);
          }

          assert.ok(observed, 'removal did not reach the locked target row');
          pending = track(write.send());
          const queued = path === 'personal-token';

          if (queued) {
            await lock.query('ROLLBACK');
            const removed = await within(removal.result, 15000);
            assert.ok(removed?.kind === 'response' && removed.value.status === 204, 'queued removal must complete');
          }

          const result = await within(pending.result, queued ? 15000 : 3000);
          const count = await db.rows(`SELECT count(*)::int AS n FROM ${quoted(write.table)} WHERE ${quoted(write.column)}=$1`, [other.id]);
          save(api.folder, `W4-${path}.json`, {
            authorizationQueue: queued,
            targetLockedDuringCheck: !queued,
            completed: Boolean(result),
            status: result?.kind === 'response' ? result.value.status : 0,
            count,
          });
          assert.ok(result, queued ? 'other user write did not finish after removal' : 'other user write waited for target removal');
          assert.ok(result.kind === 'response' && write.success.includes(result.value.status), 'other user write was refused');
          assert.ok(Number(count[0].n) > 0, 'other user write did not persist');
        } finally {
          await lock.query('ROLLBACK');
          await lock.end();
          const afterWrite = await pending?.result;
          const afterRemoval = await removal?.result;
          save(api.folder, `W4-${path}-after-release.json`, {
            writeStatus: afterWrite?.kind === 'response' ? afterWrite.value.status : 0,
            removalStatus: afterRemoval?.kind === 'response' ? afterRemoval.value.status : 0,
          });
          await hold.close();
        }
      },
    });
  tests.push({ id: 'W3', name: 'live assistant run stops after target removal commits', run: () => assistantFence(api, db, admin, model, actor) });

  return tests;
}

async function assistantFence(api: API, db: Database, admin: Actor, model: ModelStub, actor: (label: string) => Promise<Actor>) {
  const target = await actor('live-assistant');
  ok(await api.http('/api/assistant/settings/key', 'PUT', { apiKey: 'local-gate-value' }, { cookie: target.cookie }), 'local provider key verification');
  const before = model.paths.length;
  const message = `Wait for the local provider ${uuid()}.`;
  const started = await api.http('/api/assistant/runs', 'POST', { startNew: true, message, runMode: 'ask' }, { cookie: target.cookie });
  assert.equal(started.status, 202);
  const runId = field(started.body, 'runId');
  const conversationId = field(started.body, 'conversationId');
  const abort = new AbortController();
  const events: { type: string; afterRemoval: boolean }[] = [];
  let committed = false;

  const stream = fetch(`${api.stack.base}/api/assistant/runs/${runId}/events`, { headers: { Cookie: target.cookie }, signal: abort.signal })
    .then(async (response) => {
      assert.equal(response.status, 200);
      assert.ok(response.body);
      let buffer = '';

      for await (const chunk of response.body) {
        buffer += new TextDecoder().decode(chunk);

        for (;;) {
          const end = buffer.indexOf('\n');

          if (end < 0) break;
          const line = buffer.slice(0, end);
          buffer = buffer.slice(end + 1);

          if (line) events.push({ type: field(JSON.parse(line), 'type'), afterRemoval: committed });
        }
      }
    })
    .catch((error) => {
      if (!abort.signal.aborted) throw error;
    });

  try {
    const until = Date.now() + 10000;
    let provider = model.streamFor(message);

    while (!provider && Date.now() < until) {
      await delay(25);
      provider = model.streamFor(message);
    }

    if (provider) model.text(provider.response, 'Local provider positive control.');
    const deltaDeadline = Date.now() + 3000;

    while (!events.some((event) => event.type === 'delta') && Date.now() < deltaDeadline) await delay(20);
    const providerPaths = model.paths.slice(before);
    const state = await db.rows('SELECT status FROM ai_runs WHERE id=$1', [runId]);
    save(api.folder, 'W3-provider-before.json', { providerPaths, pending: model.pending.size, ownProviderRequestId: provider?.id, state, events });

    if (!provider || !model.pending.has(provider.response) || state[0]?.status !== 'running' || !events.some((event) => event.type === 'delta'))
      throw new Prerequisite('installed Cursor SDK did not establish a live model stream with a delivered text delta');
    assert.equal((await api.remove(admin, target.id, 'admin')).status, 204);
    committed = true;
    model.text(provider.response, 'Post-removal provider probe.');

    const ended = await within(
      stream.then(() => true),
      3000,
    );

    const remaining = await db.rows('SELECT count(*)::int AS n FROM ai_messages WHERE conversation_id=$1', [conversationId]);
    save(api.folder, 'W3-after.json', {
      streamClosed: ended === true,
      events,
      pendingProviderRequests: model.pending.size,
      ownProviderRequestPending: model.pending.has(provider.response),
      remaining,
    });
    assert.equal(ended, true, 'live assistant subscription remained open after removal');
    assert.equal(model.pending.size, 0, 'assistant model request continued after removal');
    assert.equal(Number(remaining[0].n), 0, 'assistant stored a message after removal');
    assert.deepEqual(
      events.filter((event) => event.afterRemoval && !['stopped', 'error'].includes(event.type)),
      [],
      'assistant emitted an event after removal',
    );
  } finally {
    abort.abort();
    await stream;
  }
}
