// F43-F45, F48: the Comment action on a text selection in Reading mode. ADR 0021.
import assert from 'node:assert/strict';
import { type World, marker, resolveAnchor } from './client.ts';
import { type Case } from './evidence.ts';
import { as, readingText, commentAction } from './commenter-helpers.ts';

export function readingCases(w: World): Case[] {
  return [
    { id: 'F43', name: 'F43_reading_mode_selection_offers_the_comment_action_to_commenter_and_editor', browser: true, run: async () => {
      const ui = w.ui!;
      const tag = marker('f43');
      const { space, page, people: { commenter, editor } } = await w.room({ commenter: 'commenter', editor: 'editor' }, readingText(tag));

      for (const [label, who] of [['commenter', commenter], ['editor', editor]] as const) {
        const browser = await ui.page(who);
        const surface = await ui.reading(browser, space.slug, page);
        await ui.select(browser, surface, 'p', 'revised travel numbers');
        await commentAction(browser).waitFor().catch(() => assert.fail(`${label}: selecting text in Reading mode shows no Comment action`));
        await ui.shot(browser, `f43-${label}`);
      }
    } },

    { id: 'F44', name: 'F44_reading_mode_selection_offers_no_comment_action_to_a_viewer', browser: true, run: async () => {
      const ui = w.ui!;
      const tag = marker('f44');
      const { space, page, people: { viewer, commenter } } = await w.room({ viewer: 'viewer', commenter: 'commenter' }, readingText(tag));
      // Control first: the same gesture gives a commenter the action, so the viewer result is not an artefact of the gesture.
      const control = await ui.page(commenter);
      await ui.select(control, await ui.reading(control, space.slug, page), 'p', 'revised travel numbers');
      await commentAction(control).waitFor().catch(() => assert.fail('control: a commenter gets no Comment action from the same gesture'));
      const browser = await ui.page(viewer);
      const surface = await ui.reading(browser, space.slug, page);
      await ui.select(browser, surface, 'p', 'revised travel numbers');
      await browser.waitForTimeout(1500);
      assert.equal(await commentAction(browser).count(), 0, 'a viewer gets a Comment action on a selection in Reading mode');
      await ui.shot(browser, 'f44-viewer');
      assert.deepEqual(await w.threads(page, as(w.admin)), [], 'no thread exists');
    } },

    { id: 'F45', name: 'F45_reading_mode_comment_anchors_to_the_selected_text_and_never_to_a_heading_or_table_copy', browser: true, run: async () => {
      const ui = w.ui!;
      const tag = marker('f45');
      const { space, page, people: { commenter } } = await w.room({ commenter: 'commenter' }, readingText(tag));
      const source = readingText(tag);

      const post = async (phrase: string, body: string) => {
        const browser = await ui.page(commenter);
        const surface = await ui.reading(browser, space.slug, page);
        await ui.select(browser, surface, 'p', phrase);
        await commentAction(browser).click();
        const panel = browser.getByLabel('Page comments');
        await panel.waitFor();
        await panel.getByRole('textbox', { name: 'Comment', exact: true }).fill(body);
        await panel.getByRole('button', { name: 'Comment', exact: true }).click();
        await panel.getByText(body).first().waitFor();
        await ui.shot(browser, `f45-${body.slice(-6)}`);
      };

      const resolveNow = async (id: string) => {
        const [t] = (await w.threads(page, as(commenter))).filter((x) => x.id === id);
        const fresh = await w.connect(page, commenter);
        const where = t.anchor ? resolveAnchor(fresh.doc, t.anchor) : null;
        fresh.close();

        return { t, where };
      };

      // (a) A phrase that occurs once, in a paragraph.
      const once = 'revised travel numbers';
      await post(once, `Unique phrase. ${tag}-a`);
      const [a] = await w.threads(page, as(commenter));
      assert.ok(a, 'the Comment action made a thread');
      assert.equal(a.quote, once, 'the quote is the selected text');
      const hereA = await resolveNow(a.id);
      assert.ok(hereA.where, 'the stored anchor resolves in the page');
      assert.equal(hereA.where.text, once, 'the anchor resolves to the selected text');
      assert.equal(hereA.where.start, source.indexOf(once), 'at the place of the selection');
      // (b) The words also occur in the heading and in a table cell; the selection is the paragraph copy.
      const dup = `Budget sign-off ${tag}`;
      const place = source.indexOf(`${dup} is due`);
      assert.ok(source.indexOf(dup) < place && source.indexOf(dup, source.indexOf(dup) + 1) < place, 'harness: the words occur in the heading and in the table before the paragraph');
      await post(dup, `Duplicate words. ${tag}-b`);
      const b = (await w.threads(page, as(commenter))).find((t) => t.comments[0].body.includes(`${tag}-b`))!;
      assert.ok(b, 'the Comment action made a second thread');

      if (b.anchor) {
        const hereB = await resolveNow(b.id);
        assert.equal(hereB.where?.start, place, 'the anchor points at the paragraph the user selected, not the heading or the table cell');
        assert.equal(hereB.where?.text, dup);
      } else {
        assert.equal(b.quote, null, 'a selection with no single place becomes a page-level thread');
      }
    } },

    { id: 'F48', name: 'F48_selecting_text_in_reading_mode_to_copy_it_opens_no_draft_and_keeps_the_selection_copyable', browser: true, run: async () => {
      const ui = w.ui!;
      const tag = marker('f48');
      const { space, page, people: { commenter } } = await w.room({ commenter: 'commenter' }, readingText(tag));
      const browser = await ui.page(commenter);
      await browser.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ui.stack.base });
      const surface = await ui.reading(browser, space.slug, page);
      const phrase = 'revised travel numbers';
      await ui.select(browser, surface, 'p', phrase);
      await commentAction(browser).waitFor().catch(() => assert.fail('control: the Comment action is offered'));
      await browser.waitForTimeout(1000);
      assert.equal(await browser.getByLabel('Page comments').isVisible().catch(() => false), false, 'selecting opened the comments panel or a draft');
      assert.equal(await browser.getByRole('textbox', { name: 'Comment', exact: true }).count(), 0, 'selecting opened a draft');
      assert.equal((await browser.evaluate(() => window.getSelection()?.toString() ?? '')).trim(), phrase, 'the selection is still there with the action showing');
      await browser.keyboard.press('ControlOrMeta+c');
      const copied = await browser.evaluate(() => navigator.clipboard.readText());
      assert.equal(copied.trim(), phrase, 'copying with the Comment action showing copies the selected text');
      await ui.shot(browser, 'f48-after-copy');
      assert.deepEqual(await w.threads(page, as(w.admin)), [], 'selecting and copying stored no thread');
    } },
  ];
}
