// FAILURES.md item 27: the migration on a database that holds trashed pages, unparseable bodies and live pages.
// The database is filled by the code before the migration existed (the parent of the commit that added the
// page-index migration, or HEAD when none is committed yet); then the product under test starts on it.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { World, token } from './client.ts';
import { type Case } from './evidence.ts';
import { docBody } from './fixtures.ts';
import { ROOT } from './stack.ts';
import { unparseable } from './cases-sweeper.ts';

function baselineRevision() {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const added = git('log', '--diff-filter=A', '--format=%H', '-n1', '--', 'db/migrations/*page_index*');

  return added ? `${added}^` : git('rev-parse', 'HEAD');
}

export function migrationCases(w: World): Case[] {
  return [
    { id: 'P27', name: 'P27_migration_on_a_database_with_trashed_unparseable_and_live_pages_converges_every_live_page_that_parses', run: async () => {
      const revision = baselineRevision();
      const folder = path.join(w.stack.folder, 'baseline');
      fs.mkdirSync(folder, { recursive: true });
      execFileSync('sh', ['-c', `git -C "$1" archive "$2" | tar -x -C "$3"`, 'sh', ROOT, revision, folder], { stdio: 'ignore' });
      fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(folder, 'node_modules'));
      w.note('baseline', { revision });
      await w.pool.query('CREATE DATABASE migration_probe');
      let probe: World | undefined;

      try {
        // 1. the old code fills the database
        await w.stack.start(1, { root: folder, database: 'migration_probe' });
        probe = new World(w.stack, { database: 'migration_probe', base: w.stack.replicas[1].base });
        await probe.bootstrap();
        const space = await probe.space('Migrated');
        const live = [];

        for (let i = 0; i < 4; i++) live.push(await probe.create(space, `Live page ${i}`));

        for (const [i, page] of live.entries()) probe.ok((await probe.save(page.id, docBody(token(), { links: [`[[${live[(i + 1) % 4].stem}]]`] }))).wire, 'live save');
        const broken = [];

        for (let i = 0; i < 2; i++) {
          const page = await probe.create(space, `Broken page ${i}`);
          await probe.save(page.id, unparseable());
          broken.push(page);
        }

        for (let i = 0; i < 2; i++) {
          const page = await probe.create(space, `Trashed page ${i}`, docBody(token(), { links: [`[[${live[0].stem}]]`] }));
          await probe.trash(page.id);
        }

        await w.stack.stop(1, 30_000);
        // 2. the product starts on that database and runs its migration
        await w.stack.start(1, { database: 'migration_probe' });
        const begin = Date.now();

        for (const page of live) await probe.converges(page.id, { clean: true }, 90_000, `${page.path} after the migration`);
        w.note('live pages converged', { afterMs: Date.now() - begin, broken: broken.map((b) => b.path) });
        assert.equal((await probe.sql('SELECT 1 FROM page_content WHERE deleted')).length, 2, 'the trashed pages are still trashed');
      } finally {
        await probe?.close();
        await w.stack.stop(1, 30_000);
        await w.pool.query('DROP DATABASE IF EXISTS migration_probe WITH (FORCE)').catch(() => undefined);
        const target = path.join(w.stack.folder, 'baseline');

        if (target.endsWith(`${path.sep}baseline`)) fs.rmSync(target, { recursive: true, force: true });
      }
    } },
  ];
}
