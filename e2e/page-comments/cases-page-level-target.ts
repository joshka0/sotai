// F37-F40: a page-level thread has no anchor and no quote, and a thread has both or neither. ADR 0021.
import assert from 'node:assert/strict';
import { type World, type PageThread, marker, until } from './client.ts';
import { type Case } from './evidence.ts';
import { as } from './commenter-helpers.ts';

export function pageLevelTargetCases(w: World): Case[] {
  return [
    { id: 'F37', name: 'F37_page_level_thread_is_stored_with_no_anchor_and_no_quote_while_text_thread_keeps_all_three', run: async () => {
      const { page, people: { commenter, editor } } = await w.room({ commenter: 'commenter', editor: 'editor' });
      const tag = marker('f37');
      const level = await w.pageThread(page, as(commenter), `Overall, the page needs a summary. ${tag}`);
      const row = await w.threadRow(level.id);
      assert.deepEqual([row.anchor_start, row.anchor_end, row.quote], [null, null, null], 'the stored page-level thread has no anchor start, no anchor end and no quote');
      const text = await w.thread(page, as(editor), { body: `About this sentence. ${tag}`, quote: 'revised travel numbers', anchor: w.wholeText });
      const textRow = await w.threadRow(text.id);
      assert.ok(textRow.anchor_start && textRow.anchor_end && textRow.quote === 'revised travel numbers', 'a text thread stores anchor start, anchor end and quote together');
      const listed = await w.threads(page, as(editor));
      const found = listed.find((t) => t.id === level.id) as unknown as PageThread;
      assert.equal(found.anchor, null);
      assert.equal(found.quote, null);
      assert.equal(found.comments[0].body, `Overall, the page needs a summary. ${tag}`);
      assert.ok(listed.find((t) => t.id === text.id)!.anchor, 'the text thread keeps its anchor in the list');
    } },

    { id: 'F38', name: 'F38_page_level_thread_has_no_anchor_and_stays_put_while_the_page_text_changes', run: async () => {
      const { page, people: { commenter, editor } } = await w.room({ commenter: 'commenter', editor: 'editor' }, '');
      const tag = marker('f38');
      const live = await w.connect(page, editor);
      live.insert(0, `# Plan ${tag}\n\nFinance needs the revised travel numbers.\n`);
      await until(() => w.stored(page, `Plan ${tag}`), 20_000, 'the typed text reaches the page row');
      const level = await w.pageThread(page, as(commenter), `Overall comment. ${tag}`);

      const check = async (label: string) => {
        const [t] = await w.threads(page, as(editor));
        assert.equal(t.id, level.id, `${label}: the thread is listed`);
        assert.equal(t.anchor, null, `${label}: the thread still has no anchor`);
        assert.equal(t.quote, null, `${label}: the thread still has no quote`);
        assert.equal(t.resolvedAt, null, `${label}: the thread is still open`);
        const fresh = await w.connect(page, editor);
        fresh.close();
      };

      await check('at creation');
      live.insert(0, 'A new first line.\n\n');
      await until(() => w.stored(page, 'A new first line'), 20_000, 'the insertion reaches the page row');
      await check('after an insertion');
      live.ytext.delete(0, live.text.length);
      await until(() => w.storedAbsent(page, 'revised travel numbers'), 20_000, 'the deletion reaches the page row');
      await check('after all text was deleted');
    } },

    { id: 'F39', name: 'F39_page_level_thread_is_unchanged_after_the_whole_page_text_is_replaced', run: async () => {
      const { page, people: { commenter, editor } } = await w.room({ commenter: 'commenter', editor: 'editor' });
      const tag = marker('f39');
      const level = await w.pageThread(page, as(commenter), `Overall comment. ${tag}`);
      w.ok(await w.reply(page, level.id, as(editor), `Editor reply. ${tag}-r`), 'editor replies');
      w.ok(await w.resolve(page, level.id, as(editor), true), 'editor resolves');
      const before = JSON.stringify(await w.threads(page, as(editor)));
      // Source mode, the API and Git sync all write the text as a whole.
      w.ok(await w.http(`/api/pages/${page}`, 'PUT', { markdown: '# Rewritten plan\n\nNothing from the old text survives here.\n' }, as(editor)), 'replace the text as a whole');
      await until(() => w.stored(page, 'Nothing from the old text survives'), 20_000, 'the replacement reaches the page row');
      assert.equal(JSON.stringify(await w.threads(page, as(editor))), before, 'the page-level thread, its comments and its resolved state are unchanged');
      const row = await w.threadRow(level.id);
      assert.deepEqual([row.anchor_start, row.anchor_end, row.quote], [null, null, null], 'the stored row still has no target');
    } },

    { id: 'F40', name: 'F40_thread_with_an_anchor_but_no_quote_or_a_quote_but_no_anchor_is_refused_with_400', run: async () => {
      const { page, people: { commenter } } = await w.room({ commenter: 'commenter' });
      const tag = marker('f40');
      const half = { start: w.wholeText.start };

      const cases: [string, unknown][] = [
        ['an anchor without a quote', { anchor: w.wholeText, body: `Anchor only ${tag}-1` }],
        ['a quote without an anchor', { quote: 'revised travel numbers', body: `Quote only ${tag}-2` }],
        ['an anchor with an empty quote', { anchor: w.wholeText, quote: '', body: `Empty quote ${tag}-3` }],
        ['an anchor with a blank quote', { anchor: w.wholeText, quote: '   ', body: `Blank quote ${tag}-4` }],
        ['a blank quote without an anchor', { quote: '   ', body: `Blank quote only ${tag}-5` }],
        ['an anchor with only a start', { anchor: half, quote: 'revised travel numbers', body: `Half anchor ${tag}-6` }],
        ['a page-level thread with a null anchor', { anchor: null, quote: null, body: `Nulls ${tag}-7` }],
      ];

      for (const [label, payload] of cases) {
        const wire = await w.createRaw(page, as(commenter), payload);
        assert.equal(wire.status, 400, `${label} must be refused with 400, got ${wire.status} ${wire.text.slice(0, 200)}`);
      }

      assert.deepEqual(await w.threads(page, as(commenter)), [], 'no thread was stored');
      assert.equal(await w.rowsWith('page_comments', tag), 0, 'no comment row was stored');
      assert.equal(await w.rowsWith('page_comment_threads', page), 0, 'no thread row was stored');
      // Controls: both complete forms are accepted.
      assert.equal((await w.createRaw(page, as(commenter), { anchor: w.wholeText, quote: 'revised travel numbers', body: `Both ${tag}-ok1` })).status, 201);
      assert.equal((await w.createRaw(page, as(commenter), { body: `Neither ${tag}-ok2` })).status, 201);
    } },
  ];
}
