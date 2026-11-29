import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { Observation, sha } from './protocol.mjs';
import { literal } from './fixtures.mjs';

export const ident = (value) => {
  assert.match(value, /^[a-z_][a-z0-9_]*$/);

  return `"${value}"`;
};

// Names are discovered from a semantic column signature, never from a table-name guess.
export class Database {
  constructor(stack) {
    this.stack = stack;
  }
  async discover() {
    const columns = this.stack.rows("SELECT table_name,column_name,data_type FROM information_schema.columns WHERE table_schema='public'");
    const tables = [...new Set(columns.map((r) => r.table_name))];
    const find = (required) => tables.filter((t) => required.every((c) => columns.some((r) => r.table_name === t && r.column_name === c)));
    const sessions = find(['upload_id', 'state', 'next_offset', 'expires_at', 'absolute_expires_at', 'user_id', 'retry_key']);
    const chunks = find(['upload_id', 'offset']).filter((t) => columns.some((r) => r.table_name === t && r.data_type === 'bytea'));

    if (sessions.length !== 1 || chunks.length !== 1)
      throw new Observation('DB1: private staging column signature is unresolved; match the observation contract');
    this.session = sessions[0];
    this.chunk = chunks[0];
    this.bytes = columns.find((r) => r.table_name === this.chunk && r.data_type === 'bytea').column_name;
    this.columns = columns.filter((r) => r.table_name === this.session).map((r) => r.column_name);
  }
  rows(id) {
    return this.stack
      .rows(`SELECT to_jsonb(s)-ARRAY['retry_key','sha256','filename'] AS row FROM ${ident(this.session)} s WHERE upload_id=${literal(id)}`)
      .map((v) => v.row);
  }
  count(id) {
    return Number(this.stack.sql(`SELECT count(*) FROM ${ident(this.chunk)} WHERE upload_id=${literal(id)}`));
  }
  chunks(id) {
    return this.stack.rows(
      `SELECT "offset",octet_length(${ident(this.bytes)}) AS size FROM ${ident(this.chunk)} WHERE upload_id=${literal(id)} ORDER BY "offset"`,
    );
  }
  expiry(id, type = 'idle') {
    const column = type === 'absolute' ? 'absolute_expires_at' : 'expires_at';
    this.stack.sql(`UPDATE ${ident(this.session)} SET ${ident(column)}=clock_timestamp() WHERE upload_id=${literal(id)}`);
  }
  expireReceipt(id) {
    if (!this.columns.includes('receipt_expires_at')) throw new Observation('DB2: receipt_expires_at is unresolved');
    this.stack.sql(`UPDATE ${ident(this.session)} SET receipt_expires_at=clock_timestamp()-interval '1 second' WHERE upload_id=${literal(id)}`);
  }
  snapshot() {
    return this.stack.rows(
      `SELECT (SELECT count(*) FROM assets) AS assets,(SELECT count(*) FROM space_files) AS files,(SELECT count(*) FROM page_versions) AS versions`,
    )[0];
  }
  trigger(table, event, body) {
    this.stack.sql(
      `CREATE OR REPLACE FUNCTION ingest_mcp_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN ${body}; RETURN COALESCE(NEW,OLD); END $$; CREATE TRIGGER ingest_mcp_fault BEFORE ${event} ON ${ident(table)} FOR EACH ROW EXECUTE FUNCTION ingest_mcp_fault()`,
    );

    return () => this.stack.sql(`DROP TRIGGER IF EXISTS ingest_mcp_fault ON ${ident(table)}; DROP FUNCTION IF EXISTS ingest_mcp_fault()`);
  }
  fault(table, event) {
    return this.trigger(table, event, "RAISE EXCEPTION 'ingest-mcp disposable transaction fault'");
  }
  corrupt(id) {
    this.stack.sql(
      `UPDATE ${ident(this.chunk)} SET ${ident(this.bytes)}=set_byte(${ident(this.bytes)},0,(get_byte(${ident(this.bytes)},0)+1)%256) WHERE upload_id=${literal(id)} AND "offset"=0`,
    );
  }
  async wait(query, predicate, label, ms = 10000) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const end = Date.now() + ms;

      while (Date.now() < end) {
        const value = this.stack.rows(query);

        if (predicate(value)) return value;
        await delay(30);
      }

      this.stack.commands.push({
        label,
        attempt,
        timeout: true,
        uptime: (await import('node:child_process')).execFileSync('uptime', { encoding: 'utf8' }).trim(),
      });
    }

    assert.fail(`${label}: condition absent after two unchanged waits`);
  }
  async hold(table, event, condition = 'true') {
    const key = 780000 + Math.floor(Math.random() * 100000);
    const args = this.stack.compose(['exec', '-T', 'postgres', 'psql', '-U', 'gate', '-d', 'ingest_mcp', '-XAt', '-v', 'ON_ERROR_STOP=1']);
    const { spawn } = await import('node:child_process');
    const child = spawn('docker', args, { env: this.stack.env(), stdio: ['pipe', 'pipe', 'pipe'] });
    let text = '';
    child.stdout.on('data', (b) => (text += b.toString()));
    child.stderr.on('data', () => {});
    child.stdin.write(`SELECT pg_advisory_lock(780027,${key}); SELECT 'HELD';\n`);
    const end = Date.now() + 10000;

    while (!text.includes('HELD') && Date.now() < end) await delay(20);
    assert.ok(text.includes('HELD'), 'external DB lock acquired');
    const drop = this.trigger(table, event, `IF ${condition} THEN PERFORM pg_advisory_xact_lock(780027,${key}); END IF`);
    let released = false;

    const release = () => {
      if (!released) {
        released = true;
        child.stdin.end('SELECT pg_advisory_unlock_all();\n');
      }
    };

    return {
      wait: () =>
        this.wait(
          `SELECT pid,query FROM pg_stat_activity WHERE wait_event='advisory' AND query NOT LIKE '%pg_stat_activity%'`,
          (r) => r.some((x) => !x.query.includes("SELECT 'HELD'")),
          'fault reached',
        ),
      release,
      close: async () => {
        release();
        await new Promise((resolve) => {
          if (child.exitCode !== null) resolve();
          else child.once('close', resolve);
        });
        drop();
      },
      key,
    };
  }
  secretsAbsent(api) {
    const output = this.stack.sql(`SELECT row_to_json(s)::text FROM ${ident(this.session)} s`);

    for (const secret of api.secrets) assert.ok(!output.includes(secret), 'raw credential persisted in staging');
    assert.doesNotMatch(output, /email|@example\.com|"name"|sotai_(?:pat|oat)_/i);

    return { rowsHash: sha(output) };
  }
}
