import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { execFileSync } from 'node:child_process';
import { save, sha } from './protocol.mjs';

const FILL = '/ingest-mcp-wal/ingest-mcp-fill';

export class WalFull {
  constructor(stack) {
    this.stack = stack;
  }
  tryDocker(args) {
    try {
      return { code: 0, text: this.stack.docker(args) };
    } catch (e) {
      if (typeof e.status !== 'number') throw e;

      return { code: e.status, text: String(e.stderr ?? '') + String(e.stdout ?? '') };
    }
  }
  async ready() {
    const stack = this.stack;

    for (let attempt = 1; attempt <= 2; attempt++) {
      const until = Date.now() + 45000;

      while (Date.now() < until) {
        const r = this.tryDocker(stack.compose(['exec', '-T', 'postgres', 'pg_isready', '-U', 'gate', '-d', 'ingest_mcp', '-t', '1']));

        if (r.code === 0) return;
        await delay(100);
      }

      stack.commands.push({ label: 'wal-recovery', attempt, timedOut: true, uptime: execFileSync('uptime', { encoding: 'utf8' }).trim() });
    }

    assert.fail('Postgres did not recover after two unchanged waits');
  }
  async run(during) {
    const s = this.stack;
    const receipt = { walLimitBytes: 268435456, hostDiskFill: false };
    const mounts = JSON.parse(s.docker(['volume', 'inspect', `${s.project}_wal`, `${s.project}_database`]));

    for (const volume of mounts) {
      assert.equal(volume.Options.type, 'tmpfs');
      assert.equal(volume.Options.device, 'tmpfs');
    }

    assert.equal(mounts[0].Options.o, 'size=268435456');
    const kind = s.docker(s.compose(['exec', '-T', 'postgres', 'stat', '-f', '-c', '%T', '/ingest-mcp-wal'])).trim();
    assert.equal(kind, 'tmpfs');
    s.sql("CREATE TABLE ingest_mcp_wal_pressure(n integer); SELECT pg_create_physical_replication_slot('ingest_mcp_fault',true)");
    let filled = false;

    try {
      filled = true;
      const fill = this.tryDocker(s.compose(['exec', '-T', 'postgres', 'dd', 'if=/dev/zero', `of=${FILL}`, 'bs=1048576', 'count=256']));
      assert.notEqual(fill.code, 0, 'the bounded WAL mount must fill');
      assert.match(fill.text, /No space left on device/);
      receipt.fill = { exit: fill.code, enospc: true };
      // The slot prevents segment recycling. A switch must allocate beyond the full mount.
      const pressure = 'DO $$ BEGIN FOR i IN 1..32 LOOP INSERT INTO ingest_mcp_wal_pressure VALUES(i); PERFORM pg_switch_wal(); END LOOP; END $$';

      const switchResult = this.tryDocker(
        s.compose(['exec', '-T', 'postgres', 'psql', '-U', 'gate', '-d', 'ingest_mcp', '-XAt', '-v', 'ON_ERROR_STOP=1', '-c', pressure]),
      );

      assert.notEqual(switchResult.code, 0, 'full WAL must refuse a real database operation');
      const logs = s.docker(s.compose(['logs', '--no-color', 'postgres']));
      assert.match(logs, /No space left on device/, 'Postgres must observe the actual ENOSPC');
      receipt.databaseFault = { exit: switchResult.code, enospc: true, logSha256: sha(logs) };
      receipt.operation = await during();
    } finally {
      const container = s.docker(s.compose(['ps', '-aq', 'postgres'])).trim();
      const state = JSON.parse(s.docker(['inspect', container, '--format', '{{json .State}}']));
      receipt.postgres = { running: state.Running, exit: state.ExitCode, oomKilled: state.OOMKilled };

      try {
        assert.equal(state.OOMKilled, false, 'WAL fault must not be an out-of-memory kill');

        if (filled) s.docker(s.compose(['exec', '-T', 'storage', 'rm', FILL]));

        if (!state.Running) await s.command('wal-recover-start', s.compose(['start', 'postgres']));
        await this.ready();
        s.sql("SELECT pg_drop_replication_slot(slot_name) FROM pg_replication_slots WHERE slot_name='ingest_mcp_fault'; DROP TABLE ingest_mcp_wal_pressure");
        receipt.recovered = true;
      } finally {
        save(s.folder, 'storage-full.json', receipt);
      }
    }

    return receipt;
  }
}
