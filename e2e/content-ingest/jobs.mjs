import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { file } from './fixtures.mjs';
import { jobSchema } from './api.mjs';

export function jobCases(c, test) {
  const { api, stack } = c;
  const add = (id, covers, name, run) => test(id, covers, name, async () => { await c.requireImport(); await run(); });
  add('J04', ['J04'], 'a deferred page failure rolls back content, snapshot, index, version and report success', async () => {
    stack.sql(`CREATE FUNCTION ingest_gate_rollback() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.body LIKE '%gate-rollback-marker%' THEN RAISE EXCEPTION 'gate injected commit failure'; END IF; RETURN NEW; END $$;
      CREATE CONSTRAINT TRIGGER ingest_gate_rollback AFTER INSERT OR UPDATE ON page_content DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ingest_gate_rollback();`);

    try {
      const j = await api.import(c.admin, c.space, [file('fail.md', '# Failed\ngate-rollback-marker'), file('good.md', '# Good')]);
      assert.equal(j.report.failed.length, 1); assert.deepEqual(j.report.imported.map(i => i.title), ['Good']);

      for (const table of ['page_content', 'page_versions']) assert.equal(Number(stack.sql(`SELECT count(*) FROM ${table} WHERE body LIKE '%gate-rollback-marker%'`)), 0);
      assert.equal(Number(stack.sql("SELECT count(*) FROM pages_index WHERE title='Failed'")), 0);
      assert.equal(Number(stack.sql("SELECT count(*) FROM authorization_nodes WHERE name='Failed' AND NOT deleted")), 0);
      c.note({ report: j.report, failedPageRows: 0 });
    } finally { stack.sql('DROP TRIGGER ingest_gate_rollback ON page_content; DROP FUNCTION ingest_gate_rollback()'); }
  });
  add('J05', ['J05', 'J18', 'J19', 'J08', 'I12'], 'restart during a blocked real page commit preserves committed results and interrupts the job', async () => {
    stack.sql(`CREATE FUNCTION ingest_gate_hold() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.body LIKE '%gate-pause-marker%' THEN PERFORM pg_advisory_xact_lock(762701,1); END IF; RETURN NEW; END $$;
      CREATE TRIGGER ingest_gate_hold BEFORE INSERT OR UPDATE ON page_content FOR EACH ROW EXECUTE FUNCTION ingest_gate_hold();`);
    const hold = spawn('docker', stack.compose(['exec', '-T', 'postgres', 'psql', '-U', 'gate', '-d', 'ingest', '-At']), { env: stack.env(), stdio: ['pipe', 'pipe', 'pipe'] });
    let output = ''; hold.stdout.on('data', b => { output += b.toString(); }); hold.stderr.on('data', () => {});
    hold.stdin.write("SELECT pg_advisory_lock(762701,1); SELECT 'gate-held';\n");
    let id;

    try {
      const lockUntil = Date.now() + 10_000;

      while (!output.includes('gate-held') && Date.now() < lockUntil) await delay(50);
      assert.ok(output.includes('gate-held'), 'gate advisory-lock session did not start');
      const r = await api.start(c.admin, c.space, [file('first.md', '# First committed'), file('second.md', '# Second\ngate-pause-marker'), file('third.md', '# Third')]);
      assert.equal(r.status, 201); id = z.string().parse(JSON.parse(r.text).id);
      let blocked = false; const until = Date.now() + 30_000;

      while (Date.now() < until) {
        blocked = Number(stack.sql('SELECT count(*) FROM pg_locks WHERE locktype=\'advisory\' AND classid=762701 AND objid=1 AND NOT granted')) > 0;

        if (blocked) break; await delay(100);
      }

      assert.ok(blocked, 'import never reached the held real page transaction');
      const before = jobSchema.parse(await api.json(`/api/import/jobs/${id}`, c.admin));
      assert.ok(['queued', 'running'].includes(before.status)); assert.ok(before.report.imported.length >= 1, 'first page did not commit before the held second page');
      const competing = await api.start(c.admin, c.space, [file('other.md', '# Concurrent')]); assert.equal(competing.status, 409);
      await stack.crash();
      const after = jobSchema.parse(await api.json(`/api/import/jobs/${id}`, c.admin));
      assert.equal(after.status, 'error'); assert.equal(after.reasonCode, 'interrupted');
      assert.deepEqual(after.report.imported, before.report.imported);

      for (const p of before.report.imported) assert.equal((await api.raw(`/api/pages/${p.id}`, { actor: c.admin })).status, 200);
      assert.ok(!stack.files().some(p => /import|scratch|\.tmp$/.test(p)), 'dead job scratch remains');
      c.note({ before, after, blockedTransaction: true });
    } finally {
      hold.stdin.end('SELECT pg_advisory_unlock(762701,1);\n');
      await new Promise(resolve => { if (hold.exitCode !== null) resolve(); else hold.once('close', resolve); });
      stack.sql('DROP TRIGGER ingest_gate_hold ON page_content; DROP FUNCTION ingest_gate_hold()');
    }
  });
}
