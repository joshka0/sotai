// FAILURES.md items 8-11: lock-order cycles between a rename or delete and the index writer of a linking page.

import assert from 'node:assert/strict';
import { type World, token, checkpoint } from './client.ts';
import { type Case } from './evidence.ts';
import { docBody } from './fixtures.ts';
import { wikilinksOf, type ExpectedLink } from './oracle.ts';
import { connect } from './collab.ts';
import { blockedBy, queuedRows, rowLockers, ctidOf, describe } from './locks.ts';

const quiet = <T>(p: Promise<T>) => {
  p.catch(() => undefined);

  return p;
};

export function deadlockCases(w: World): Case[] {
  return [
    {
      id: 'P08',
      name: 'P08_rename_of_a_page_succeeds_without_a_deadlock_while_it_and_its_linking_neighbour_are_saved',
      run: async () => {
        const space = await w.space();
        const a = await w.create(space, 'Alpha page');
        const b = await w.create(space, 'Beta page');
        await w.save(a.id, docBody(token(), { links: [`[[${b.stem}]]`] }));
        await w.save(b.id, docBody(token(), { links: [`[[${a.stem}]]`] }));
        await w.converges(a.id);
        await w.converges(b.id);
        const mark = w.mark();
        let renamed: Awaited<ReturnType<typeof w.rename>> | undefined;

        const saves = async (page: typeof a, other: typeof a) => {
          const wires = [];

          for (let i = 0; i < 20; i++) {
            wires.push(await w.save(page.id, docBody(token(), { links: [`[[${other.stem}]]`] })));

            if (page === a && i === 3) renamed = await w.rename(a.id, `alpha-renamed-${token('')}`);
          }

          return wires;
        };

        const [fromA, fromB] = await Promise.all([saves(a, b), saves(b, a)]);
        assert.ok(renamed, 'the rename ran');
        assert.equal(renamed.status, 200, `rename answered ${renamed.status} ${renamed.text.slice(0, 200)}`);

        for (const r of [...fromA, ...fromB])
          assert.ok(r.wire.status === 200 && !/deadlock/i.test(r.wire.text), `a save answered ${r.wire.status} ${r.wire.text.slice(0, 200)}`);
        w.assertNoDeadlock(mark, 'rename with saves');
        await w.converges(a.id);
        await w.converges(b.id);
      },
    },
    {
      id: 'P09',
      name: 'P09_rename_cycle_the_index_writer_meets_the_renamed_target_without_a_deadlock_and_b_converges',
      run: async () => {
        const space = await w.space();
        const a = await w.create(space, 'Cycle target');
        const b = await w.create(space, 'Cycle source');
        await w.save(a.id, docBody(token()));
        await w.save(b.id, docBody(token(), { links: [`[[${a.stem}]]`] }));
        await w.converges(a.id);
        await w.converges(b.id);
        const mark = w.mark();
        // 1. lock B's pages_index row
        const hold = await w.lockIndexRow(b.id);
        // 2. save B; its index writer must hold B's content row and wait for B's pages_index row
        const newBody = docBody(token(), { links: [`[[${a.stem}]]`] });
        const save = quiet(w.save(b.id, newBody, w.auth(), 60_000));

        const writer = await checkpoint(
          'B index writer waits for B pages_index while it holds B content row',
          async () => {
            for (const waiting of await blockedBy(w.pool, hold.pid)) {
              const queued = await queuedRows(w.pool, waiting.pid);
              const contentCtid = await ctidOf(w.pool, 'page_content', b.id);
              const held = contentCtid ? await rowLockers(w.pool, 'page_content', contentCtid) : { pids: [], modes: [] };

              if (queued.includes(`pages_index ${hold.ctid}`) && held.pids.includes(waiting.pid)) return { backend: waiting, queued, held, contentCtid };
            }
          },
          5000,
        );

        w.note('checkpoint 1: writer', { backend: describe(writer.backend), queuedOn: writer.queued, contentRow: writer.held });
        // 3. rename A within 1 second; the rename holds A's pages_index row and waits for B's content row
        const t0 = Date.now();
        const rename = quiet(w.rename(a.id, `cycle-target-renamed-${token('')}`));

        const renamer = await checkpoint(
          'rename holds A pages_index FOR UPDATE and waits for B content row',
          async () => {
            const indexCtid = await ctidOf(w.pool, 'pages_index', a.id);
            const locked = indexCtid ? await rowLockers(w.pool, 'pages_index', indexCtid) : { pids: [], modes: [] };

            for (const waiting of await blockedBy(w.pool, writer.backend.pid)) {
              if (locked.pids.includes(waiting.pid) && locked.modes.some((m) => /update/i.test(m) && !/key share/i.test(m))) {
                const queued = await queuedRows(w.pool, waiting.pid);

                if (queued.includes(`page_content ${writer.contentCtid}`)) return { backend: waiting, queued, modes: locked.modes };
              }
            }
          },
          1000,
        );

        w.note('checkpoint 2: renamer', {
          backend: describe(renamer.backend),
          queuedOn: renamer.queued,
          aIndexRowModes: renamer.modes,
          afterMs: Date.now() - t0,
        });
        // 4. release
        await hold.release();
        const [saved, renamed] = await Promise.all([save, rename]);
        assert.equal(renamed.status, 200, `rename answered ${renamed.status} ${renamed.text.slice(0, 200)}`);
        assert.equal(saved.wire.status, 200, `save answered ${saved.wire.status} ${saved.wire.text.slice(0, 200)}`);
        w.note('save and rename', { saveMs: saved.ms, indexPending: saved.pending, renameMs: renamed.ms });
        // The writer's KEY SHARE NOWAIT on A failed at least once: Postgres logs the refused row lock.
        const pgLog = w.stack.pgLogSince(mark.iso);
        const refused = (pgLog.match(/could not obtain lock on row in relation "pages_index"/g) ?? []).length;
        w.note('Postgres log', {
          lines: pgLog.split('\n').length,
          since: mark.iso,
          logMinMessages: (await w.sql<{ log_min_messages: string }>('SHOW log_min_messages'))[0].log_min_messages,
          head: pgLog.split('\n').slice(0, 3),
        });
        w.note(
          'Postgres log errors since the mark',
          pgLog
            .split('\n')
            .filter((l) => /ERROR|FATAL/.test(l))
            .slice(0, 8),
        );
        w.note('NOWAIT refusals in the Postgres log', { refused });
        assert.ok(refused >= 1, 'the index writer of B failed a NOWAIT row lock on pages_index at least once');
        w.assertNoDeadlock(mark, 'rename cycle');
        // The rename committed: A has its new path. B's link names it, and the save either said pending or is already current.
        const newPath = String((await w.doc(a.id)).body.path);
        assert.notEqual(newPath, a.path, 'the rename committed: A has a new path');

        const links = wikilinksOf((await w.content(b.id)).body).map((l): ExpectedLink => ({
          linkPath: l.linkPath,
          kind: 'page',
          targetPageId: a.id,
          targetPath: newPath,
        }));

        assert.equal(links.length, 1, 'B keeps one wikilink to A');
        await w.afterSave(b.id, [saved], { links }, 'B after the save and the rename');
      },
    },
    {
      id: 'P10',
      name: 'P10_delete_cycle_the_save_of_a_linking_page_answers_pending_while_the_delete_holds_the_target',
      run: async () => {
        const space = await w.space();
        const a = await w.create(space, 'Doomed target');
        const b = await w.create(space, 'Doomed source');
        await w.save(a.id, docBody(token()));
        await w.save(b.id, docBody(token(), { links: [`[[${a.stem}]]`] }));
        await w.converges(a.id);
        await w.converges(b.id);
        const mark = w.mark();
        // 1. lock B's page_links rows
        const hold = await w.lockLinkRows(b.id);
        // 2. trash A; the delete holds A's pages_index row and waits for B's link rows
        const trash = quiet(w.http(`/api/pages/${a.id}`, 'DELETE', undefined, w.auth(), 120_000));

        const deleter = await checkpoint(
          'delete holds A pages_index row and waits for B page_links rows',
          async () => {
            const indexCtid = await ctidOf(w.pool, 'pages_index', a.id);
            const locked = indexCtid ? await rowLockers(w.pool, 'pages_index', indexCtid) : { pids: [], modes: [] };

            for (const waiting of await blockedBy(w.pool, hold.pid))
              if (locked.pids.includes(waiting.pid)) return { backend: waiting, modes: locked.modes, queued: await queuedRows(w.pool, waiting.pid) };
          },
          10_000,
        );

        w.note('checkpoint: deleter', { backend: describe(deleter.backend), aIndexRowModes: deleter.modes, queuedOn: deleter.queued });
        // 3. save B while the delete holds A's row
        const saved = await w.save(b.id, docBody(token(), { links: [`[[${a.stem}]]`] }), w.auth(), 30_000);
        w.note('save of B during the delete', { status: saved.wire.status, ms: saved.ms, pending: saved.pending });
        assert.equal(saved.wire.status, 200, `save answered ${saved.wire.status} ${saved.wire.text.slice(0, 200)}`);
        assert.equal(saved.pending, true, 'the save answers 200 with indexPending: true while the delete holds A');
        // 4. release
        await hold.release();
        const trashed = await trash;
        assert.equal(trashed.status, 200, `delete answered ${trashed.status} ${trashed.text.slice(0, 200)}`);
        w.assertNoDeadlock(mark, 'delete cycle');
        await w.converges(b.id, { links: [{ linkPath: a.stem, kind: 'unresolved', targetPageId: null }] });
      },
    },
    {
      id: 'P11',
      name: 'P11_folder_move_with_pages_that_link_each_other_and_flushing_editors_raises_no_deadlock',
      run: async () => {
        const space = await w.space('Folder move');
        const folder = w.ok(await w.setup('/api/folders', 'POST', { parent: space.slug, name: 'Team' }), 'create folder').id as string;
        const otherFolder = w.ok(await w.setup('/api/folders', 'POST', { parent: space.slug, name: 'Archive' }), 'create destination').id as string;
        const pages = [];

        for (const title of ['Plan', 'Budget', 'Roster']) pages.push(await w.create(space, title, undefined, {}, 'Team'));
        const byStem = new Map(pages.map((p) => [p.stem, p]));

        for (const [i, page] of pages.entries())
          await w.save(page.id, docBody(token(), { links: [`[[${pages[(i + 1) % 3].stem}]]`, `[[${pages[(i + 2) % 3].stem}]]`] }));

        for (const page of pages) await w.converges(page.id);
        const live = [await connect(w, pages[0].id), await connect(w, pages[1].id)];
        const mark = w.mark();

        for (let rep = 0; rep < 8; rep++) {
          live.forEach((l) => l.insert(l.ytext.length, `\nEditor paragraph zq${token('e')}\n`));
          const wire = await w.http(`/api/nodes/${folder}/move`, 'POST', { destination: rep % 2 === 0 ? otherFolder : space.slug }, w.auth(), 120_000);
          assert.equal(wire.status, 200, `rep ${rep}: move answered ${wire.status} ${wire.text.slice(0, 200)}`);
          w.assertNoDeadlock(mark, `rep ${rep}`);
        }

        for (const page of pages) {
          const stored = (await w.content(page.id)).body;
          const links = wikilinksOf(stored).map((l): ExpectedLink => ({ linkPath: l.linkPath, kind: 'page', targetPageId: byStem.get(l.linkPath)!.id }));

          for (const l of links) l.targetPath = String((await w.doc(l.targetPageId!)).body.path);
          await w.converges(page.id, { links }, 90_000, `${page.path} after the folder moves`);
        }
      },
    },
  ];
}
