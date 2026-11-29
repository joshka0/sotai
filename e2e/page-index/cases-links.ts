// FAILURES.md items 12-17: links resolve against the target as it is now, without a save of the source.

import assert from 'node:assert/strict';
import { type World, type PageRef, token, until } from './client.ts';
import { type Case } from './evidence.ts';
import { docBody } from './fixtures.ts';
import { parseStored, wikilinksOf, type ExpectedLink } from './oracle.ts';
import { connect } from './collab.ts';

/** A target page whose heading and block id can be toggled. */
export const targetBody = (t: string, o: { heading?: string | null; block?: string | null } = {}) =>
  [
    '# Title ' + t,
    '',
    ...(o.heading === null ? [] : [`## ${o.heading ?? 'Install'}`, '']),
    `Target paragraph zq${t}.`,
    '',
    ...(o.block === null ? [] : [`Anchored paragraph. ^${o.block ?? 'anchor1'}`, '']),
    '',
  ].join('\n');

/** The body of the source page: one wikilink per fragment. */
export const sourceBody = (t: string, a: PageRef) => docBody(t, { links: [`Heading link [[${a.stem}#Install]]`, `Block link [[${a.stem}#^anchor1]]`] });

export const fragmentLinks = (a: PageRef, heading: boolean, block: boolean): ExpectedLink[] => [
  { linkPath: a.stem, fragmentKind: 'heading', kind: 'page', targetPageId: a.id, fragmentResolved: heading },
  { linkPath: a.stem, fragmentKind: 'block', kind: 'page', targetPageId: a.id, fragmentResolved: block },
];

export function linkCases(w: World): Case[] {
  return [
    {
      id: 'P12',
      name: 'P12_fragment_check_of_a_link_follows_the_target_heading_and_block_without_a_save_of_the_source',
      run: async () => {
        const space = await w.space();
        const a = await w.create(space, 'Install guide', targetBody(token()));
        const b = await w.create(space, 'Runbook');
        await w.save(b.id, sourceBody(token(), a));
        await w.converges(b.id, { links: fragmentLinks(a, true, true) }, 90_000, 'start');

        const steps: Array<[string, { heading?: string | null; block?: string | null }, boolean, boolean]> = [
          ['heading renamed', { heading: 'Setup' }, false, true],
          ['heading restored', {}, true, true],
          ['block id removed', { block: null }, true, false],
          ['block id restored', {}, true, true],
        ];

        const bRev = (await w.content(b.id)).rev;

        for (const [label, edit, heading, block] of steps) {
          w.ok((await w.save(a.id, targetBody(token(), edit))).wire, label);
          await w.converges(b.id, { links: fragmentLinks(a, heading, block) }, 90_000, label);
        }

        assert.equal((await w.content(b.id)).rev, bRev, 'B was not saved by the test');
      },
    },
    {
      id: 'P13',
      name: 'P13_fragment_check_is_right_after_many_concurrent_saves_of_target_and_source',
      run: async () => {
        const space = await w.space();
        const a = await w.create(space, 'Concurrent target', targetBody(token()));
        const b = await w.create(space, 'Concurrent source');
        await w.save(b.id, sourceBody(token(), a));

        for (let rep = 0; rep < 40; rep++) {
          const withHeading = rep % 3 !== 0;
          const withBlock = rep % 2 === 0;

          const [sa, sb] = await Promise.all([
            w.save(a.id, targetBody(token(), { heading: withHeading ? 'Install' : 'Setup', block: withBlock ? 'anchor1' : null })),
            w.save(b.id, sourceBody(token(), a)),
          ]);

          assert.ok(sa.wire.status === 200 && sb.wire.status === 200, `rep ${rep}: saves answered ${sa.wire.status}/${sb.wire.status}`);
          const stored = parseStored((await w.content(a.id)).body);
          const heading = stored.headings.some(([, text]) => text === 'Install');
          const block = stored.blocks.includes('anchor1');
          w.note(`rep ${rep}`, { heading, block, pending: [sa.pending, sb.pending] });
          await w.converges(b.id, { links: fragmentLinks(a, heading, block) }, 90_000, `rep ${rep}`);
        }
      },
    },
    {
      id: 'P14',
      name: 'P14_fragment_check_across_spaces_by_app_link_is_null_for_a_reader_who_cannot_see_the_target',
      run: async () => {
        const [s1, s2] = [await w.space('Platform'), await w.space('Support')];
        const a = await w.create(s1, 'Cross install', targetBody(token()));
        const b = await w.create(s2, 'Cross runbook');
        const href = `/s/${s1.slug}/p/${a.id}`;

        const links = (heading: boolean, block: boolean): ExpectedLink[] => [
          { linkPath: href, fragmentKind: 'heading', kind: 'page', targetPageId: a.id, fragmentResolved: heading },
          { linkPath: href, fragmentKind: 'block', kind: 'page', targetPageId: a.id, fragmentResolved: block },
        ];

        w.ok((await w.save(b.id, docBody(token(), { links: [`[Heading](${href}#install)`, `[Block](${href}#^anchor1)`] }))).wire, 'save B');
        await w.converges(b.id, { links: links(true, true) }, 90_000, 'admin sees both fragments');
        const reader = await w.person('reader');
        await w.grant(s2.id, reader, 'viewer');
        const asReader = { cookie: reader.cookie };

        const readerSees = async () => {
          const wire = await w.meta(b.id, asReader);

          return wire.status === 200 ? (wire.body.links as any[]).map((l) => l.fragmentResolved) : [`status ${wire.status}`];
        };

        assert.deepEqual(await readerSees(), [null, null], 'a reader who cannot read A gets fragmentResolved = null');
        w.ok((await w.save(a.id, targetBody(token(), { heading: 'Setup' }))).wire, 'change heading of A');
        await w.converges(b.id, { links: links(false, true) }, 90_000, 'admin sees the heading gone');
        assert.deepEqual(await readerSees(), [null, null], 'the reader still gets null');
      },
    },
    {
      id: 'P15',
      name: 'P15_link_follows_a_renamed_or_moved_target_while_the_source_editor_flushes',
      run: async () => {
        const space = await w.space();
        const a = await w.create(space, 'Moving target', targetBody(token()));
        const b = await w.create(space, 'Flushing source');
        await w.save(b.id, docBody(token(), { links: [`[[${a.stem}]]`] }));
        await w.converges(b.id);
        const live = await connect(w, b.id);

        for (let rep = 0; rep < 12; rep++) {
          live.insert(live.ytext.length, `\nEditor paragraph zq${token('e')}\n`);
          const wire = rep % 2 === 0 ? await w.rename(a.id, `moving-target-${rep}-${token('')}`) : await w.move(a.id, rep % 4 === 1 ? 'Archive' : '');
          assert.equal(wire.status, 200, `rep ${rep}: ${wire.status} ${wire.text.slice(0, 200)}`);
          const current = String((await w.doc(a.id)).body.path);
          // Whatever the editor flushed, B's link must name A's page now, without a save of B.
          await until(async () => (await w.content(b.id)).body.includes(live.text.trim().slice(-40)), 30_000, `rep ${rep}: the editor text is stored`);

          const links = wikilinksOf((await w.content(b.id)).body).map((l): ExpectedLink => ({
            linkPath: l.linkPath,
            kind: 'page',
            targetPageId: a.id,
            targetPath: current,
          }));

          assert.equal(links.length, 1, `rep ${rep}: B keeps one wikilink in its text`);
          await w.converges(b.id, { links }, 90_000, `rep ${rep} (A is at ${current})`);
        }
      },
    },
    {
      id: 'P16',
      name: 'P16_link_to_a_missing_page_resolves_when_it_is_created_and_unresolves_when_it_is_trashed',
      run: async () => {
        const space = await w.space();
        const stem = `Ghost page ${token('')}`;
        const b = await w.create(space, 'Waiting source');
        await w.save(b.id, docBody(token(), { links: [`[[${stem}]]`] }));
        const link = (found: string | null): ExpectedLink[] => [{ linkPath: stem, kind: found ? 'page' : 'unresolved', targetPageId: found }];
        await w.converges(b.id, { links: link(null) }, 90_000, 'before the page exists');
        const rev = (await w.content(b.id)).rev;
        const ghost = await w.create(space, stem, undefined, { fileStem: stem });
        assert.equal(ghost.stem, stem, 'the new page has the file name the link names');
        await w.converges(b.id, { links: link(ghost.id) }, 90_000, 'after the page is created');
        await w.trash(ghost.id);
        await w.converges(b.id, { links: link(null) }, 90_000, 'after the page is trashed');
        const restoredId = await w.restoreFromTrash(ghost.id); // a restore takes a fresh page id
        await w.converges(b.id, { links: link(restoredId) }, 90_000, 'after the page is restored');
        assert.equal((await w.content(b.id)).rev, rev, 'B was not saved by the test');
      },
    },
    {
      id: 'P17',
      name: 'P17_link_by_folder_route_into_an_absent_space_follows_its_creation_deletion_and_restore_under_a_new_slug',
      run: async () => {
        const home = await w.space('Linking home');
        const name = `Ghost space ${token('')}`;

        const slug = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');

        const restoredSlug = `${slug}-restored`;
        const href = `/s/${slug}/d/docs`;
        const restoredHref = `/s/${restoredSlug}/d/docs`;
        const b = await w.create(home, 'Route source');
        await w.save(b.id, docBody(token(), { links: [`[Docs](${href})`, `[Restored docs](${restoredHref})`] }));

        const links = (named: string | null, restored: string | null): ExpectedLink[] => [
          { linkPath: href, kind: named ? 'page' : 'unresolved', targetPageId: named },
          { linkPath: restoredHref, kind: restored ? 'page' : 'unresolved', targetPageId: restored },
        ];

        await w.converges(b.id, { links: links(null, null) }, 90_000, 'S1 does not exist');
        const rev = (await w.content(b.id)).rev;
        const made = w.ok(await w.setup('/api/spaces', 'POST', { name }), 'create S1');
        assert.equal(String(made.slug), slug, 'the space gets the slug the link names');
        const index = await w.create({ slug }, 'Docs home', undefined, { fileStem: 'index' }, 'docs');
        assert.equal(index.path, 'docs/index.md', 'the folder index page');
        await w.converges(b.id, { links: links(index.id, null) }, 90_000, 'after S1 and its folder index page exist');
        w.ok(await w.setup(`/api/admin/spaces/${slug}`, 'DELETE'), 'delete S1'); // the admin route: the web client's deleteSpace
        await w.converges(b.id, { links: links(null, null) }, 90_000, 'after S1 is deleted');
        // A deleted space's slug does not come back (ADR 0025 R3, amended): the restore is a new space, `<slug>-restored`.
        const back = await w.restoreFromTrash(slug);
        assert.equal(back, restoredSlug, 'the restored space takes the slug <slug>-restored');
        const restoredIndex = (await w.tree(restoredSlug)).find((n) => n.path === 'docs/index.md');
        assert.ok(restoredIndex, 'the restored space holds the folder index page');
        await w.converges(
          b.id,
          { links: links(null, restoredIndex.id) },
          90_000,
          'after S1 is restored as a new space: the old slug stays unresolved, the new one resolves',
        );
        assert.equal((await w.content(b.id)).rev, rev, 'B was not saved by the test');
      },
    },
  ];
}
