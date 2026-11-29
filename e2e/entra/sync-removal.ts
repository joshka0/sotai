// N1: a Graph deletion of a user with a running assistant execution. The execution holds a tool write whose COMMIT
// waits for a lock the case owns (the way server/assistant/runDrainCap.test.ts holds it), so the run stops only when
// the case releases the lock. The model is the Bedrock simulator of e2e/assistant-bedrock, which asks for sotai_update_page.

import assert from 'node:assert/strict';
import path from 'node:path';
import { Client } from 'pg';
import { Prerequisite, note, type Case } from '../theme/evidence.ts';
import { Simulator, MODEL } from '../assistant-bedrock/simulator.ts';
import { toolTurn } from '../assistant-bedrock/eventstream.ts';
import { DATA } from './stack.ts';
import type { Ctx, Group } from './types.ts';
import { found, mailOf, okRun, settle } from './syncUtil.ts';
import { email, sleep, type Run, type World } from './world.ts';

const HOLD_KEY = 4343;

const BOUND_MS = 10_000; // the bound of the product's removal shutdown (server/assistant/runs.ts)

/** The Bedrock simulator is a model endpoint only the test environment accepts (server/assistant/bedrock/environment.ts). */
const env = {
  TRUST_PROXY: 'true',
  NODE_ENV: 'test',
  AWS_REGION: 'eu-west-1',
  AWS_ACCESS_KEY_ID: 'AKIDENTRAGATEFIXTURE',
  AWS_SECRET_ACCESS_KEY: 'invented-local-simulator-only',
  AWS_ENDPOINT_URL_BEDROCK_RUNTIME: 'http://127.0.0.1:8320',
  AWS_EC2_METADATA_DISABLED: 'true',
  AWS_CONFIG_FILE: path.join(DATA, 'absent-config'),
  AWS_SHARED_CREDENTIALS_FILE: path.join(DATA, 'absent-credentials'),
};

async function withSimulator<A>(body: (sim: Simulator) => Promise<A>): Promise<A> {
  const sim = new Simulator();
  await sim.open();

  try {
    return await body(sim);
  } finally {
    await sim.close();
  }
}

/** A synced user with an assistant run whose sotai_update_page COMMIT is held; `release()` lets it finish. */
async function heldRun(w: World, sim: Simulator, label: string) {
  await settle(w);
  const person = w.graphUser(label);
  await okRun(w, 'provision the assistant user');
  const wikiId = found(await w.scimUsers(), person.id)!.id;
  const signIn = await w.ssoHttp({ email: mailOf(person), oid: person.id, name: 'Assistant Editor' });

  if (!signIn.user) throw new Prerequisite(`the synced user cannot sign in: ${signIn.landed}`);
  const space = w.ok(await w.http('/api/spaces', 'POST', { name: `Removal ${email('s').slice(2, 8)}` }, { cookie: w.admin.cookie }), 'space');
  w.ok(await w.http(`/api/nodes/${space.slug}/grants/user/${wikiId}`, 'PUT', { role: 'editor' }, { cookie: w.admin.cookie }), 'grant the editor role');
  const page = w.ok(await w.http('/api/pages', 'POST', { parent: space.slug, title: 'Held page' }, { cookie: w.admin.cookie }), 'page').id as string;
  w.ok(await w.http(`/api/pages/${page}`, 'PUT', { markdown: '# Held page\n\nBefore.\n' }, { cookie: w.admin.cookie }), 'page text');
  w.ok(await w.http('/api/admin/assistant/runtime', 'PUT', { runtime: 'bedrock', bedrockModelId: MODEL }, { cookie: w.admin.cookie }), 'runtime');

  await w.db
    .query(`CREATE FUNCTION entra_gate_hold_commit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_advisory_xact_lock_shared(${HOLD_KEY}); RETURN NULL; END $$;
    CREATE CONSTRAINT TRIGGER entra_gate_hold_commit AFTER INSERT OR UPDATE ON page_content DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION entra_gate_hold_commit()`);
  const lock = new Client({ connectionString: w.stack.databaseUrl() });
  await lock.connect();
  let locked = false;

  const release = async () => {
    if (locked) {
      locked = false;
      await lock.query('SELECT pg_advisory_unlock($1)', [HOLD_KEY]);
    }
  };

  const cleanup = async () => {
    await release().catch(() => undefined);
    await lock.end().catch(() => undefined);
    await w.db.query('DROP TRIGGER IF EXISTS entra_gate_hold_commit ON page_content; DROP FUNCTION IF EXISTS entra_gate_hold_commit()');
  };

  try {
    await lock.query('SELECT pg_advisory_lock($1)', [HOLD_KEY]);
    locked = true;
    sim.replies = [{ events: toolTurn('', { id: page, markdown: '# Held page\n\nEdited by the assistant.\n' }, 'sotai_update_page', 'entra-gate-tool-1') }];

    const started = await w.http(
      '/api/assistant/runs',
      'POST',
      { message: 'Update the held page.', runMode: 'agent', startNew: true, space: space.slug, pageId: page },
      { cookie: signIn.cookie },
    );

    assert.equal(started.status, 202, `start the assistant run: ${started.status} ${started.text.slice(0, 200)}`);
    let waiting = 0;

    for (let i = 0; i < 400 && waiting === 0; i++) {
      waiting = await w.count(`SELECT count(*) n FROM pg_locks WHERE locktype = 'advisory' AND objid = ${HOLD_KEY} AND NOT granted`);

      if (waiting === 0) await sleep(50);
    }

    if (waiting === 0) throw new Prerequisite(`the assistant tool write never reached its held COMMIT (model requests: ${sim.requests.length})`);
    const status = await w.rows<{ status: string }>('SELECT status FROM ai_runs WHERE id = $1', [started.body.runId]);
    assert.equal(status[0]?.status, 'running', 'control: the assistant run is running while its write is held');

    return { person, wikiId, release, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

const syncing = (w: World) => {
  const out = {
    settledAt: 0,
    wire: w.http('/api/admin/entra-sync', 'POST', {}, { cookie: w.admin.cookie }).then((wire) => {
      out.settledAt = Date.now();

      return wire;
    }),
  };

  return out;
};

export function removalCases(w: World, _c: Ctx): Case[] {
  return [
    {
      id: 'N1',
      name: 'a Graph deletion waits for the assistant execution of the removed user: the run returns only after the held write is released, then ok; the model is not asked again',
      run: () =>
        withSimulator(async (sim) => {
          const held = await heldRun(w, sim, 'wait-editor');

          try {
            w.fake.deleteUser(held.person.id);
            const run = syncing(w);
            await sleep(3000);
            assert.equal(run.settledAt, 0, "the sync run returned while the removed user's assistant write was still held");
            const requests = sim.requests.length;
            const releasedAt = Date.now();
            await held.release();
            const wire = await run.wire;
            assert.equal(wire.status, 200, wire.text.slice(0, 200));
            const result = wire.body as Run;
            assert.equal(result.outcome, 'ok', JSON.stringify(result));
            assert.equal(result.counts.delete, 1, JSON.stringify(result.counts));
            assert.ok(run.settledAt >= releasedAt, 'the run answered before the held write was released');
            assert.equal(found(await w.scimUsers(), held.person.id), undefined, 'the user is deleted');
            assert.equal(sim.requests.length, requests, 'the model was asked again after the user was removed');
            assert.equal(sim.pending.size, 0, 'a model stream stays open after the user was removed');
            note(`sync answered ${run.settledAt - releasedAt} ms after the release`);
          } finally {
            await held.cleanup();
          }
        }),
    },
    {
      id: 'N1',
      name: 'when the assistant shutdown outlasts its bound the run ends failed with an error that names the user, the user is removed, the server logs no unhandled rejection and still runs',
      run: () =>
        withSimulator(async (sim) => {
          const held = await heldRun(w, sim, 'bound-editor');
          const logAt = w.stack.log().length;

          try {
            w.fake.deleteUser(held.person.id);
            const begin = Date.now();
            const wire = await syncing(w).wire; // the lock stays held for the whole bound
            const took = Date.now() - begin;
            assert.equal(wire.status, 200, wire.text.slice(0, 200));
            const result = wire.body as Run;
            assert.equal(result.outcome, 'failed', `the shutdown failure must end the run failed: ${JSON.stringify(result)}`);
            assert.ok(took >= BOUND_MS - 1000, `the run failed after ${took} ms, before the shutdown bound`);
            const error = result.error ?? '';
            assert.ok(error.includes(held.wikiId) || error.toLowerCase().includes(held.person.id.toLowerCase()), `the error names the user: ${error}`);
            assert.equal(found(await w.scimUsers(), held.person.id), undefined, 'the removal committed before the shutdown failed');
            await held.release();
            await sleep(1500);
            const log = w.stack.log().slice(logAt);
            assert.ok(
              !/unhandled rejection/i.test(log),
              `the server logged an unhandled rejection:\n${log
                .split('\n')
                .filter((l) => /unhandled/i.test(l))
                .join('\n')
                .slice(0, 600)}`,
            );
            assert.equal((await w.runSync()).outcome, 'ok', 'the server still runs after the failed shutdown');
            note(`failed after ${took} ms: ${error.slice(0, 160)}`);
          } finally {
            await held.cleanup();
          }
        }),
    },
  ];
}

export const removalGroup: Group = { name: 'fix2-removal', ids: ['N1'], env, cases: removalCases };
