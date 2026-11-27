// F07-F10: anchors. These cases use real Yjs documents through the collab
// socket, and read anchors back from the comment API into fresh documents.
import assert from 'node:assert/strict';
import { type World, type Person, type Live, marker, until, resolveAnchor } from './client.ts';
import { type Case } from './evidence.ts';

const as = (p: { cookie: string }) => ({ cookie: p.cookie });

const PHRASE = 'needs review before Friday';

const textOf = (tag: string) => `# Release plan ${tag}\n\nIntro paragraph for the release.\n\nThe quarterly budget ${PHRASE}.\n\nClosing remarks ${tag}.\n`;

/** A page whose text was typed by a collab client, so its Yjs items carry client ids, as in the editor. */
async function typedPage(w: World, roles: Record<string, 'editor'> = { ana: 'editor', bashir: 'editor' }) {
  const room = await w.room(roles, '');
  const tag = marker('doc');
  const ana = room.people.ana;
  const live = await w.connect(room.page, ana);
  live.insert(0, textOf(tag));
  await until(() => w.stored(room.page, `Closing remarks ${tag}`), 20_000, 'the typed text reaches the page row');
  const thread = await w.thread(room.page, as(ana), { quote: PHRASE, anchor: live.anchorOver(PHRASE), body: 'Is Thursday realistic for this?' });

  return { ...room, tag, ana, live, thread };
}

/** Opens a fresh document from the server and resolves the thread's stored anchor in it. */
async function freshResolve(w: World, page: string, who: Person) {
  const [thread] = await w.threads(page, as(who));
  assert.ok(thread, 'the thread is still listed');
  const fresh = await w.connect(page, who);
  const where = resolveAnchor(fresh.doc, thread.anchor);
  fresh.close();

  return { thread, where };
}

const settle = (w: World, page: string, needle: string) => until(() => w.stored(page, needle), 20_000, `the edit "${needle}" reaches the page row`);

export function anchorCases(w: World): Case[] {
  return [
    {
      id: 'F07',
      name: 'F07_anchor_follows_text_after_other_users_insert_and_delete_before_the_range',
      run: async () => {
        const {
          page,
          people: { bashir },
          ana,
          live,
          tag,
          thread,
        } = await typedPage(w);

        const startBefore = live.text.indexOf(PHRASE);
        const peer: Live = await w.connect(page, bashir);
        // Bashir inserts a heading and deletes the intro; Ana concurrently inserts a line in the middle. Both are before the range.
        peer.insert(0, 'Hiring update: three open roles in Lisbon.\n\n');
        const intro = 'Intro paragraph for the release.\n\n';
        peer.ytext.delete(peer.text.indexOf(intro), intro.length);
        live.insert(live.text.indexOf('The quarterly budget'), 'Note from Ana: figures are in the shared sheet.\n\n');
        // An insert after the range must not move it either.
        peer.insert(peer.text.length, `Appendix ${tag}.\n`);
        await settle(w, page, `Appendix ${tag}`);
        await settle(w, page, 'Note from Ana');
        await until(async () => peer.text === live.text, 10_000, 'both live clients converge');
        const startNow = live.text.indexOf(PHRASE);
        assert.notEqual(startNow, startBefore, 'precondition: the phrase moved');

        for (const [label, doc] of [
          ['the live editor of Ana', live.doc],
          ['the live editor of Bashir', peer.doc],
        ] as const) {
          const here = resolveAnchor(doc, thread.anchor);
          assert.ok(here, `${label}: the anchor resolves`);
          assert.equal(here.text, PHRASE, `${label}: the anchor points at the quoted text`);
          assert.equal(here.start, startNow, `${label}: the anchor moved with the text`);
        }

        const { thread: stored, where } = await freshResolve(w, page, ana);
        assert.ok(where, 'a fresh client resolves the stored anchor');
        assert.equal(where.text, PHRASE, 'a fresh client sees the quoted text, not text shifted by the edits');
        assert.equal(stored.quote, PHRASE);
        assert.deepEqual(stored.anchor, thread.anchor, 'the server never rewrites an anchor');
      },
    },

    {
      id: 'F08',
      name: 'F08_anchor_survives_a_server_restart_while_the_text_still_exists',
      run: async () => {
        const {
          page,
          people: { bashir },
          ana,
          live,
          tag,
          thread,
        } = await typedPage(w);

        const peer = await w.connect(page, bashir);
        peer.insert(0, `Edit before the range ${tag}.\n\n`);
        await settle(w, page, `Edit before the range ${tag}`);
        live.close();
        peer.close();
        // Leave time for the room to close and write its final state before the process stops.
        await new Promise((resolve) => setTimeout(resolve, 6000));
        await w.stack.restart();
        const after = await freshResolve(w, page, ana);
        assert.equal(after.thread.id, thread.id, 'the thread is still listed after the restart');
        assert.ok(after.where, 'the anchor still resolves after the restart');
        assert.equal(after.where.text, PHRASE, 'the anchor still points at the quoted text after the restart');
        // The restored document still takes edits that move the anchor correctly.
        const again = await w.connect(page, ana);
        again.insert(0, `Edit after the restart ${tag}.\n\n`);
        await settle(w, page, `Edit after the restart ${tag}`);
        again.close();
        const final = await freshResolve(w, page, ana);
        assert.equal(final.where?.text, PHRASE, 'the anchor still points at the quoted text after an edit that follows the restart');
      },
    },

    {
      id: 'F09',
      name: 'F09_thread_is_detached_and_keeps_its_quote_after_text_deletion_and_after_source_replacement',
      browser: true,
      run: async () => {
        const {
          page,
          space,
          people: { bashir },
          ana,
          live,
          tag,
          thread,
        } = await typedPage(w);

        const body = w.ok(await w.list(page, as(ana)), 'list').threads[0].comments[0].body as string;

        // A second thread, to be detached by a whole-text replacement (Source mode, API or Git sync write the text as a whole).
        const second = await w.thread(page, as(ana), {
          quote: `Closing remarks ${tag}`,
          anchor: live.anchorOver(`Closing remarks ${tag}`),
          body: 'Closing line is too abrupt.',
        });

        // (a) A collaborator deletes the whole quoted sentence.
        const peer = await w.connect(page, bashir);
        peer.ytext.delete(peer.text.indexOf(PHRASE), PHRASE.length);
        await until(() => w.storedAbsent(page, PHRASE), 20_000, 'the deletion reaches the page row');
        const deleted = await freshResolve(w, page, ana);
        assert.equal(deleted.thread.quote, PHRASE, 'a detached thread keeps its quoted text');
        assert.equal(deleted.thread.comments[0].body, body, 'a detached thread keeps its comments');
        assert.ok(
          !deleted.where || deleted.where.text === '',
          `the anchor must not point at other text after the deletion, got ${JSON.stringify(deleted.where)}`,
        );
        // (b) The whole page text is replaced.
        w.ok(
          await w.http(`/api/pages/${page}`, 'PUT', { markdown: '# Rewritten plan\n\nNothing from the old text survives here.\n' }, as(ana)),
          'replace the text as a whole',
        );
        await until(() => w.stored(page, 'Nothing from the old text survives'), 20_000, 'the replacement reaches the page row');
        const list = await w.threads(page, as(ana));
        assert.deepEqual(list.map((t) => t.id).sort(), [thread.id, second.id].sort(), 'both threads are still listed after the replacement');

        for (const t of list) {
          const here = await (async () => {
            const fresh = await w.connect(page, ana);
            const r = resolveAnchor(fresh.doc, t.anchor);
            fresh.close();

            return r;
          })();

          assert.ok(!here || here.text === '', `thread "${t.quote}": the anchor must be detached after the replacement, got ${JSON.stringify(here)}`);
        }

        // (c) The page shows the detached threads with their quotes.
        await w.ui!.detachedShowsQuote(ana, page, space.slug, [PHRASE, `Closing remarks ${tag}`]);
      },
    },

    {
      id: 'F10',
      name: 'F10_threads_leave_page_markdown_export_and_public_site_unchanged',
      run: async () => {
        const text = 'Roadmap for the autumn release.\n\nThe pricing page needs a final legal check.\n';

        const {
          space,
          page,
          people: { ana, bashir },
        } = await w.room({ ana: 'editor', bashir: 'editor' }, text);

        const link = w.ok(await w.http(`/api/nodes/${page}/share-links`, 'POST', {}, as(w.admin)), 'share link');
        w.ok(await w.http(`/api/nodes/${space.id}/publication`, 'PUT', undefined, as(w.admin)), 'publish the space');
        w.ok(
          await w.http(
            `/api/spaces/${space.slug}/public-settings`,
            'PUT',
            { subdomain: null, domain: null, allowDownload: true, allowAssistant: false, indexing: true, primaryHost: 'auto' },
            as(w.admin),
          ),
          'allow public download',
        );

        const surfaces = async () => {
          const reads: Record<string, string> = {};

          for (const [label, route, auth] of [
            ['page', `/api/pages/${page}`, as(ana)],
            ['export.md', `/api/pages/${page}/export.md`, as(ana)],
            ['public page', `/api/public/spaces/${space.slug}/pages/${page}`, {}],
            ['public export.md', `/api/public/spaces/${space.slug}/pages/${page}/export.md`, {}],
            ['share page', `/api/share/${link.token}`, {}],
            ['share markdown', `/share/${link.token}.md`, {}],
          ] as const) {
            const wire = await w.http(route, 'GET', undefined, auth);
            assert.equal(wire.status, 200, `${label} answers 200, got ${wire.status}`);
            reads[label] = wire.body && typeof wire.body === 'object' && 'markdown' in wire.body ? String(wire.body.markdown) : wire.text;
          }

          return reads;
        };

        const before = await surfaces();
        const bodyMarker = marker('comment-body');

        const t = await w.thread(page, as(ana), {
          quote: 'pricing page',
          anchor: { start: { tname: 'content', assoc: 0 }, end: { tname: 'content', assoc: -1 } },
          body: `Legal says ${bodyMarker}`,
        });

        w.ok(await w.reply(page, t.id, as(bashir), `Reply with ${bodyMarker}-reply`), 'reply');
        w.ok(await w.resolve(page, t.id, as(ana), true), 'resolve');
        const after = await surfaces();

        for (const label of Object.keys(before)) {
          assert.equal(after[label], before[label], `${label} is byte-identical after comments were added`);
          assert.ok(!after[label].includes(bodyMarker), `${label} holds no comment text`);
        }

        const row = await w.pool.query('SELECT body FROM page_content WHERE page_id = $1', [page]);
        assert.ok(!String(row.rows[0].body).includes(bodyMarker), 'the stored page text holds no comment text');
      },
    },
  ];
}
