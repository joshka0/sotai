import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from 'pg';
import { Database, quoted } from './database.ts';
import { sha } from './evidence.ts';

// The trigger runs in the application transaction, after route authentication.
export class WriteHold {
  readonly lock: Client;
  pid = 0;
  constructor(readonly db: Database, url: string, readonly table: string, readonly owner: string, readonly target: string, readonly key: number) {
    this.lock = new Client({ connectionString: url });
  }
  async open() {
    assert.match(this.target, /^[0-9a-f-]{36}$/);
    await this.lock.connect();
    this.pid = Number((await this.lock.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
    await this.lock.query('SELECT pg_advisory_lock(762601,$1)', [this.key]);
    await this.db.client.query(`CREATE FUNCTION removal_gate_hold() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF ${this.owner} = '${this.target}' THEN PERFORM pg_advisory_xact_lock(762601,${this.key}); END IF; RETURN NEW; END $$;
      CREATE TRIGGER removal_gate_hold BEFORE INSERT OR UPDATE ON ${quoted(this.table)} FOR EACH ROW EXECUTE FUNCTION removal_gate_hold()`);
  }
  async waitForWrite(settled: () => boolean) {
    const until = Date.now() + 10000;

    while (Date.now() < until) {
      const rows = await this.db.rows('SELECT pid FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))', [this.pid]);

      if (rows.length) return Number(rows[0].pid);

      if (settled()) throw new Error('positive write control did not reach the target-only trigger');
      await delay(20);
    }

    throw new Error('authenticated write did not reach the target-only trigger within 10 seconds');
  }
  async blockers() {
    const rows = await this.db.rows(`SELECT pid,query,pg_blocking_pids(pid) AS blockers FROM pg_stat_activity
      WHERE datname=current_database() AND cardinality(pg_blocking_pids(pid))>0`);

    return rows.map(row => ({ pid: Number(row.pid), queryHash: sha(String(row.query)), blockers: row.blockers }));
  }
  async release() { await this.lock.query('SELECT pg_advisory_unlock_all()'); }
  async close() {
    await this.release();
    await this.db.client.query(`DROP TRIGGER IF EXISTS removal_gate_hold ON ${quoted(this.table)}; DROP FUNCTION IF EXISTS removal_gate_hold()`);
    await this.lock.end();
  }
}
