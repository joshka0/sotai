// F15 and F24: the web client, in headless Chromium against the real build.
import assert from 'node:assert/strict';
import { type World, marker, until } from './client.ts';
import { type Case } from './evidence.ts';

const as = (p: { cookie: string }) => ({ cookie: p.cookie });

export function clientCases(w: World): Case[] {
  return [
    { id: 'F15', name: 'F15_comment_markdown_renders_without_raw_html_script_or_javascript_links', browser: true, run: async () => {
      const ui = w.ui!;
      const { space, page, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'viewer' });
      const tag = marker('f15');

      const hostile = [
        `Please review **${tag}-bold** today.`,
        '<img src="x" onerror="window.__pwned=1">',
        '<script>window.__pwned=2</script>',
        '<iframe src="javascript:window.__pwned=3"></iframe>',
        '[click me](javascript:window.__pwned=4)',
        '<a href="javascript:window.__pwned=5" id="raw-link">raw link</a>',
        '![tracker](https://example.invalid/pixel.png)',
      ].join('\n\n');

      await w.thread(page, as(ana), { body: hostile, quote: 'Finance needs the revised travel numbers' });

      for (const [label, who] of [['the author', ana], ['a viewer', bashir]] as const) {
        const browser = await ui.page(who);
        const panel = await ui.panel(browser, space.slug, page);
        await panel.getByText(`${tag}-bold`).first().waitFor();
        assert.equal(await panel.locator('strong', { hasText: `${tag}-bold` }).count(), 1, `${label}: Markdown renders (control)`);
        await browser.waitForTimeout(500);
        assert.equal(await browser.evaluate(() => (window as unknown as { __pwned?: number }).__pwned), undefined, `${label}: no script or handler from a comment ran`);

        const inside = await panel.evaluate((el) => ({
          img: el.querySelectorAll('img').length,
          script: el.querySelectorAll('script').length,
          iframe: el.querySelectorAll('iframe').length,
          rawLink: el.querySelectorAll('#raw-link').length,
          jsLinks: [...el.querySelectorAll('a')].filter((a) => /^\s*javascript:/i.test(a.getAttribute('href') ?? '')).length,
          handlers: [...el.querySelectorAll('*')].filter((n) => [...n.attributes].some((a) => /^on/i.test(a.name))).length,
        }));

        assert.deepEqual(inside, { img: 0, script: 0, iframe: 0, rawLink: 0, jsLinks: 0, handlers: 0 }, `${label}: the panel holds no raw HTML element, image, script or javascript link`);

        if (who === ana) await ui.shot(browser, 'f15-hostile-comment');
      }
    } },

    { id: 'F24', name: 'F24_open_page_shows_another_users_new_comment_when_the_visible_window_regains_focus', browser: true, run: async () => {
      const ui = w.ui!;
      const { space, page, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const first = marker('f24-first');
      const t = await w.thread(page, as(bashir), { body: `Bashir opens the thread. ${first}` });
      const browser = await ui.page(ana);
      const panel = await ui.panel(browser, space.slug, page);
      await panel.getByText(first).waitFor().catch(() => assert.fail('the panel does not show the existing thread when the page opens'));
      // Another user replies while Ana's window is visible but not in front. The server does not notify Ana.
      const second = marker('f24-focus');
      w.ok(await w.reply(page, t.id, as(bashir), `Bashir replies while you read. ${second}`), 'bashir replies');
      // Headless Chromium cannot take focus from a window (checked: document.hasFocus() stays true and no
      // focus event fires on bringToFront, CDP focus emulation or lifecycle changes). The strongest honest
      // version fires only what the browser fires when a visible window is refocused: `focus` on window.
      // It fires no visibilitychange, because the page was visible all the time.
      await browser.evaluate(() => window.dispatchEvent(new Event('focus')));
      await panel.getByText(second).waitFor({ timeout: 15_000 }).catch(() => assert.fail("another user's new reply did not appear within 15 s after the visible window regained focus"));
      await ui.shot(browser, 'f24-after-focus');
    } },

    { id: 'F24', name: 'F24_open_page_shows_another_users_new_comment_after_leaving_and_reopening_the_page', browser: true, run: async () => {
      const ui = w.ui!;
      const { space, page, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const t = await w.thread(page, as(bashir), { body: `Bashir opens the thread. ${marker('f24-open')}` });
      const browser = await ui.page(ana);
      await ui.panel(browser, space.slug, page);
      await browser.goto(new URL(`/s/${encodeURIComponent(space.slug)}`, ui.stack.base).href);
      const third = marker('f24-reopen');
      w.ok(await w.reply(page, t.id, as(bashir), `Bashir replies while you are away. ${third}`), 'bashir replies');
      const again = await ui.panel(browser, space.slug, page);
      await again.getByText(third).waitFor({ timeout: 15_000 }).catch(() => assert.fail("another user's new reply did not appear after leaving and reopening the page"));
    } },

    { id: 'F19', name: 'F19_bell_does_not_render_the_excerpt_of_a_comment_deleted_after_the_notice_was_cached', browser: true, run: async () => {
      const ui = w.ui!;
      const { space, page, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const t = await w.thread(page, as(ana), { body: 'Is the venue deposit paid?' });
      const browser = await ui.page(ana);
      await ui.panel(browser, space.slug, page);
      const secret = marker('regretted-excerpt');
      const reply = w.ok(await w.reply(page, t.id, as(bashir), `Bashir: yes, paid on Monday. ${secret}`), 'bashir replies').thread.comments[1];
      const bell = browser.getByRole('button', { name: /^Notifications/ });
      // Open the bell: the notice is now cached in the client.
      await until(async () => (await w.commentNotes(ana, page)).length === 1, 10_000, 'the notice exists on the server');
      // The bell list is the fixed-position popover; a toast of the same notice (also an li) must not count.
      const rows = browser.locator('div[style*="position: fixed"] li', { hasText: secret });
      await bell.click();
      await rows.first().waitFor({ timeout: 15_000 }).catch(() => assert.fail('control: the open bell lists the notice with the excerpt of the new reply'));
      await bell.click();
      await rows.first().waitFor({ state: 'detached', timeout: 5000 }).catch(() => assert.fail('control: closing the bell removes the list'));
      // Bashir deletes the reply from another client.
      w.ok(await w.remove(page, t.id, reply.id, as(bashir)), 'bashir deletes the reply');
      assert.deepEqual(await w.commentNotes(ana, page), [], 'precondition: the server feed no longer holds the notice');
      await browser.waitForTimeout(2000);
      await bell.click();
      await browser.waitForTimeout(2000);
      await ui.shot(browser, 'f19-bell-after-delete');
      assert.equal(await rows.count(), 0, 'the open bell lists the excerpt of a deleted comment from its cache');
    } },

    { id: 'F25', name: 'F25_reply_typed_while_the_previous_reply_is_still_sending_is_not_erased', browser: true, run: async () => {
      const ui = w.ui!;
      const { space, page, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const t = await w.thread(page, as(bashir), { body: 'Who owns the launch checklist?' });
      const browser = await ui.page(ana);
      const panel = await ui.panel(browser, space.slug, page);
      // A slow connection: the reply request takes 2.5 s.
      await browser.route(/\/comment-threads\/[^/]+\/comments$/, async (route) => {
        if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, 2500));
        await route.continue();
      });
      const a = marker('reply-a');
      const b = marker('reply-b');
      const box = panel.getByRole('textbox', { name: 'Reply' });
      await box.fill(`Ana: I take the first half. ${a}`);
      await panel.getByRole('button', { name: 'Reply', exact: true }).click();
      await box.fill(`Ana: and the second half later. ${b}`);
      await panel.getByText(a).waitFor({ timeout: 15_000 }).catch(() => assert.fail('reply A never appeared'));
      await ui.shot(browser, 'f25-after-first-reply');
      assert.equal(await box.inputValue(), `Ana: and the second half later. ${b}`, 'the text typed for reply B is still in the box after reply A finished');
      const [now] = await w.threads(page, as(ana));
      assert.equal(now.comments.filter((c) => c.body.includes(a)).length, 1, 'reply A is stored once');
      assert.equal(now.comments.filter((c) => c.body.includes(b)).length, 0, 'reply B was not sent');
    } },

    { id: 'F49', name: 'F49_reply_to_a_thread_resolved_meanwhile_says_so_and_stops_offering_reply', browser: true, run: async () => {
      const ui = w.ui!;
      const { space, page, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const t = await w.thread(page, as(bashir), { body: 'Is the agenda final?' });
      const browser = await ui.page(ana);
      const panel = await ui.panel(browser, space.slug, page);
      const box = panel.getByRole('textbox', { name: 'Reply' });
      await box.fill('Ana: not yet.');
      w.ok(await w.resolve(page, t.id, as(bashir), true), 'bashir resolves the thread');
      await panel.getByRole('button', { name: 'Reply', exact: true }).click();
      await panel.getByRole('alert').filter({ hasText: /resolved/i }).waitFor().catch(() => assert.fail('the refused reply does not say that the thread is resolved'));
      await until(async () => (await box.count()) === 0, 15_000, 'Reply is no longer offered on the resolved thread');
      await ui.shot(browser, 'f26-reply-refused');
      assert.equal((await w.threads(page, as(ana)))[0].comments.length, 1, 'the refused reply was not stored');
    } },

    { id: 'F50', name: 'F50_comment_notice_opens_the_comments_panel_at_its_thread_and_closes_the_bell', browser: true, run: async () => {
      const ui = w.ui!;
      const { space, page, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const other = await w.page(ana.cookie, space.id, `Other page ${marker('f27')}`, 'Nothing here.\n');
      await w.thread(page, as(ana), { body: 'First question about the budget.' });
      const second = await w.thread(page, as(ana), { body: 'Second question about the venue.' });
      const answer = marker('f27-answer');
      w.ok(await w.reply(page, second.id, as(bashir), `Bashir answers the venue question. ${answer}`), 'bashir replies');
      await until(async () => (await w.commentNotes(ana, page)).length === 1, 10_000, 'the notice exists');
      const browser = await ui.page(ana);
      const response = await browser.goto(ui.pageUrl(space.slug, other));
      assert.ok(response && response.status() < 400, 'the other page opens');
      const bell = browser.getByRole('button', { name: /^Notifications/ });
      await bell.click();
      const row = browser.locator('div[style*="position: fixed"] li', { hasText: answer });
      await row.first().waitFor({ timeout: 15_000 }).catch(() => assert.fail('the bell lists the notice'));
      await row.getByRole('link').click();
      const panel = browser.getByLabel('Page comments');
      await panel.waitFor().catch(() => assert.fail('the notice opened the page without the comments panel'));
      await panel.locator('li[aria-current="true"]', { hasText: 'Second question about the venue.' }).waitFor().catch(() => assert.fail('the panel is not focused on the thread of the notice'));
      assert.equal(await row.count(), 0, 'the bell is closed after the click');
      await ui.shot(browser, 'f27-notice-opened');
    } },

    { id: 'F51', name: 'F51_escape_cancels_the_editing_of_a_comment_and_keeps_the_stored_text', browser: true, run: async () => {
      const ui = w.ui!;
      const { space, page, people: { ana } } = await w.room({ ana: 'editor' });
      const body = marker('f28-body');
      await w.thread(page, as(ana), { body });
      const browser = await ui.page(ana);
      const panel = await ui.panel(browser, space.slug, page);
      await panel.getByRole('button', { name: 'Edit', exact: true }).click();
      const box = panel.getByRole('textbox', { name: 'Edit' });
      await box.fill('Something else entirely');
      await box.press('Escape');
      await until(async () => (await box.count()) === 0, 15_000, 'Escape closes the edit box');
      await panel.getByText(body).waitFor();
      assert.equal((await w.threads(page, as(ana)))[0].comments[0].body, body, 'nothing was saved');
    } },
  ];
}
