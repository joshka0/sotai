// F38 (panel), F46, F47: the Comments panel. ADR 0021.
import assert from 'node:assert/strict';
import { type World, type Thread, marker, until } from './client.ts';
import { type Case } from './evidence.ts';
import { as, readingText } from './commenter-helpers.ts';

export function panelCases(w: World): Case[] {
  return [
    {
      id: 'F38',
      name: 'F38_panel_lists_page_level_thread_under_on_this_page_never_as_detached_even_after_the_text_is_gone',
      browser: true,
      run: async () => {
        const ui = w.ui!;
        const tag = marker('f38ui');

        const {
          space,
          page,
          people: { commenter },
        } = await w.room({ commenter: 'commenter' }, readingText(tag));

        const level = await w.pageThread(page, as(commenter), `Overall comment of the page. ${tag}-level`);

        const text = await w.thread(page, as(commenter), {
          body: `Comment on a sentence. ${tag}-text`,
          quote: 'Finance needs the revised travel numbers',
          anchor: w.wholeText,
        });

        const rewrite = async () =>
          w.ok(
            await w.http(`/api/pages/${page}`, 'PUT', { markdown: '# Rewritten\n\nNothing from the old text survives here.\n' }, as(w.admin)),
            'replace the page text',
          );

        for (const [label, before] of [
          ['while the text exists', async () => undefined],
          ['after the text was replaced', rewrite],
        ] as const) {
          await before();

          if (label !== 'while the text exists')
            await until(() => w.stored(page, 'Nothing from the old text survives'), 20_000, 'the replacement reaches the page row');
          const browser = await ui.page(commenter);
          const panel = await ui.panel(browser, space.slug, page);
          await panel.getByText(`${tag}-level`).first().waitFor();

          // The panel sections: the text of each thread must sit in the section of its own kind.
          const place = (needle: string) =>
            panel.evaluate((root, wanted) => {
              const node = [...root.querySelectorAll('*')].find((el) => el.children.length === 0 && el.textContent?.includes(wanted));

              if (!node) return null;
              let at: Element | null = node;

              while (at && at !== root) {
                // The nearest section heading before this block (a hint line may sit between the heading and the first card).
                for (let sibling = at.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
                  const label = (sibling.textContent ?? '').trim();

                  if (label.length < 200 && /^(detached from the text|on this page|open|resolved)/i.test(label)) return label.toLowerCase();
                }

                at = at.parentElement;
              }

              return null;
            }, needle);

          const pageSection = await place(`${tag}-level`);
          assert.ok(!/detached/.test(pageSection ?? ''), `${label}: the page-level thread is listed under "${pageSection}"`);
          assert.match(pageSection ?? '', /on this page/, `${label}: the page-level thread is listed under On this page`);

          if (label !== 'while the text exists')
            assert.match((await place(`${tag}-text`)) ?? '', /detached/, 'control: the text thread whose text is gone is detached');
          await ui.shot(browser, `f38-${label.replaceAll(' ', '-')}`);
        }

        assert.ok(level.id && text.id);
      },
    },

    {
      id: 'F46',
      name: 'F46_panel_new_comment_button_is_shown_to_commenter_and_editor_and_hidden_from_viewer_and_makes_a_page_level_thread',
      browser: true,
      run: async () => {
        const ui = w.ui!;
        const tag = marker('f46');

        const {
          space,
          page,
          people: { viewer, commenter, editor },
        } = await w.room({ viewer: 'viewer', commenter: 'commenter', editor: 'editor' }, readingText(tag));

        await w.thread(page, as(editor), { body: `Existing thread so the panel has loaded. ${tag}-seed` });
        const newComment = (panel: import('@playwright/test').Locator) => panel.getByRole('button', { name: 'New comment', exact: true });

        for (const [label, who, shown] of [
          ['viewer', viewer, false],
          ['commenter', commenter, true],
          ['editor', editor, true],
        ] as const) {
          const browser = await ui.page(who);
          const panel = await ui.panel(browser, space.slug, page);
          await panel.getByText(`${tag}-seed`).waitFor();

          if (shown)
            await newComment(panel)
              .waitFor()
              .catch(() => assert.fail(`${label}: the New comment button is missing`));
          else assert.equal(await newComment(panel).count(), 0, `${label}: the New comment button is shown to a viewer`);
          await ui.shot(browser, `f46-${label}`);
        }

        // The button works: it starts a page-level thread.
        const browser = await ui.page(commenter);
        const panel = await ui.panel(browser, space.slug, page);
        await newComment(panel).click();
        await panel.getByRole('textbox', { name: 'Comment', exact: true }).fill(`About the whole page. ${tag}-level`);
        await panel.getByRole('button', { name: 'Comment', exact: true }).click();
        await panel.getByText(`${tag}-level`).first().waitFor();
        let made: Thread | undefined;
        await until(
          async () => {
            made = (await w.threads(page, as(editor))).find((t) => t.comments[0].body.includes(`${tag}-level`));

            return !!made;
          },
          10_000,
          'the page-level thread that the panel shows is stored',
        );
        assert.ok(made);
        assert.equal(made.anchor, null, 'the thread has no anchor');
        assert.equal(made.quote, null, 'the thread has no quote');
      },
    },

    {
      id: 'F47',
      name: 'F47_panel_shows_resolve_and_reopen_to_an_editor_and_never_to_a_commenter',
      browser: true,
      run: async () => {
        const ui = w.ui!;
        const tag = marker('f47');

        const {
          space,
          page,
          people: { commenter, editor },
        } = await w.room({ commenter: 'commenter', editor: 'editor' }, readingText(tag));

        const open = await w.thread(page, as(commenter), { body: `Open thread of the commenter. ${tag}-open` });
        const done = await w.thread(page, as(editor), { body: `Resolved thread. ${tag}-done` });
        w.ok(await w.resolve(page, done.id, as(editor), true), 'editor resolves');
        assert.ok(open.id);
        const names = ['Resolve', 'Reopen'];

        for (const [label, who, shown] of [
          ['editor', editor, true],
          ['commenter', commenter, false],
        ] as const) {
          const browser = await ui.page(who);
          const panel = await ui.panel(browser, space.slug, page);
          await panel.getByText(`${tag}-open`).waitFor();
          // A resolved thread may be folded away: unfold it so its controls can show.
          const folded = panel.locator('summary', { hasText: /resolved/i });

          if (await folded.count()) await folded.first().click();
          await browser.waitForTimeout(500);

          for (const name of names) {
            const count = await panel.getByRole('button', { name, exact: true }).count();

            if (shown) assert.ok(count > 0, `control: the editor sees ${name}`);
            else assert.equal(count, 0, `the commenter sees a ${name} control`);
          }

          await ui.shot(browser, `f47-${label}`);
        }
      },
    },
  ];
}
