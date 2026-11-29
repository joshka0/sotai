import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { Gate } from './gate.ts';
import { navigate, openShell, shellPath, type ShellFixture } from './shell-acceptance.ts';

async function drop(page: Page, name = 'shell-attachment.txt', surface = '.sotai-editor__reading') {
  return page.locator(surface).first().evaluate((element, name) => {
    const data = new DataTransfer(); data.items.add(new File(['Attachment sentinel.'], name, { type: 'text/plain' }));
    const event = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }); element.dispatchEvent(event);

    return { prevented: event.defaultPrevented, files: data.files.length };
  }, name);
}

export function shellFeatureAcceptance(g: Gate, fixture: () => ShellFixture) {
  g.test('A5', 'S3B-56/60/61/62/65/66/67/88/89 real rename reaches header, shared tree and document title', async () => g.withPage(g.admin, async page => {
    const f = fixture(); await openShell(g, page, f); const title = page.locator('header').getByTitle('Rename', { exact: true });
    await title.click(); const input = page.locator('header input'); await check(input).toBeFocused();
    await input.fill('Canceled native title'); await page.keyboard.press('Escape'); await check(title).not.toHaveText('Canceled native title');
    await title.click(); await input.fill('  Renamed shell title  ');
    const saved = page.waitForResponse(r => new URL(r.url()).pathname === `/api/pages/${f.page}/rename` && r.request().method() === 'POST');
    await page.keyboard.press('Enter'); assert.equal((await saved).status(), 200);
    await check(page.locator('header').getByRole('button', { name: 'Renamed shell title', exact: true })).toBeVisible();
    await check.poll(() => page.title()).toContain('Renamed shell title');
    assert.equal((await g.admin.json(`/api/pages/${f.page}`)).title, 'Renamed shell title');
    await page.reload(); await check(page.locator('header').getByRole('button', { name: 'Renamed shell title', exact: true })).toBeVisible();
    await page.locator('header').getByRole('button', { name: 'A long published ancestor title for header layout', exact: true }).click();
    await page.waitForURL(url => url.pathname === `/s/${f.space}/d/${f.folderPath}`);
    await check(page.getByRole('main').getByRole('button', { name: 'Renamed shell title', exact: true })).toBeVisible();
    await page.locator('header').getByRole('button', { name: 'Shell workspace', exact: true }).click(); await g.browser.onSpaceHome(page, f.space);
    await g.browser.shot(page, 'shell-real-rename');
  }));

  g.test('A5', 'SP-35 a folder row click opens the folder, then toggles it while it is current', async () => g.withPage(g.admin, async page => {
    const f = fixture(); await openShell(g, page, f);
    const row = page.locator(`[data-folder-path="${f.folderPath}"]`).first(); const pill = row.locator('[data-row-action="toggle"]');
    const expanded = await pill.getAttribute('aria-expanded');

    if (expanded === 'true') await pill.click();
    await row.click(); await page.waitForURL(url => url.pathname === `/s/${f.space}/d/${f.folderPath}`);
    await check(pill).toHaveAttribute('aria-expanded', 'true');
    const history = await page.evaluate(() => window.history.length);
    await row.click(); await check(pill).toHaveAttribute('aria-expanded', 'false');
    await row.click(); await check(pill).toHaveAttribute('aria-expanded', 'true');
    assert.equal(new URL(page.url()).pathname, `/s/${f.space}/d/${f.folderPath}`);
    assert.equal(await page.evaluate(() => window.history.length), history);
  }));

  for (const viewport of ['desktop', 'phone'] as const) g.test('A5', `S3B-16/18/20/69/72/75/77/78/98 history dialog keeps context across a shell toggle and closes on navigation ${viewport}`, async () => g.withPage(g.admin, async page => {
    const f = fixture(); await openShell(g, page, f);

    if (viewport === 'phone') await page.locator('header').getByRole('button', { name: 'More actions', exact: true }).click();
    await page.getByRole('button', { name: 'History', exact: true }).filter({ visible: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Page history', exact: true }); await check(dialog).toBeVisible();
    const original = await dialog.elementHandle(); assert.ok(original);
    await page.keyboard.press('Alt+t');
    await check(dialog).toBeVisible(); assert.equal(await original.evaluate(el => el.isConnected), true);
    const box = await dialog.boundingBox(); assert.ok(box); assert.ok(box.x >= 0 && box.y >= 0); assert.ok(box.x + box.width <= (page.viewportSize()?.width ?? 0) + 1);
    await page.keyboard.press('Escape'); await check(dialog).toHaveCount(0);

    // Alt+t opened the phone drawer; a phone user closes it by tapping the backdrop (S3B-28), not with Escape.
    // A native panel has no underlay: one tap outside closes the More actions panel, and the same tap lands on the backdrop, which closes the drawer (S3B-28).
    if (viewport === 'phone') { await check(page.locator('[data-sotai-sidebar]')).toBeVisible(); const more = page.locator('header').getByRole('button', { name: 'More actions', exact: true }); await page.mouse.click(380, 300); await check(more).toHaveAttribute('aria-expanded', 'false'); await check(page.locator('[data-sotai-sidebar]')).not.toBeVisible(); await check(page.locator('.bg-overlay')).toHaveCount(0); await page.locator('header').getByRole('button', { name: 'More actions', exact: true }).click(); }

    await page.getByRole('button', { name: 'History', exact: true }).filter({ visible: true }).click(); await check(dialog).toBeVisible();
    await navigate(page, shellPath(f, f.next)); await check(dialog).toHaveCount(0);
    await check(page.locator('header')).toContainText('Next shell document'); await g.browser.shot(page, `shell-history-${viewport}`);
  }, 'dark', viewport));

  g.test('A5', 'S3B-58/65/70/72/94/99 viewer cannot rename, share, import or create server pages', async () => {
    const f = fixture(); await g.withPage(f.viewer, async page => {
      await openShell(g, page, f); await check(page.locator('header').getByTitle('Rename', { exact: true })).toHaveCount(0);
      await check(page.locator('header').getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);
      // A viewer gets no space menu at all (Sidebar.tsx offers it to editors and above), so there is no Import Markdown to open.
      await check(page.getByRole('button', { name: 'Space menu', exact: true })).toHaveCount(0);
      await check(page.getByRole('menuitem', { name: 'Import Markdown', exact: true })).toHaveCount(0);
      await check(page.getByRole('radio', { name: 'Live edit', exact: true })).toHaveCount(0);
      await g.browser.shot(page, 'shell-viewer-permissions');
    });
  });

  g.test('A5', 'S3B-94/95/98/99 Markdown import retains space, destination and selection across a frame update and opens its real report', async () => g.withPage(g.admin, async page => {
    const f = fixture(); await openShell(g, page, f); await page.getByRole('button', { name: 'Space menu', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Import Markdown', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Import Markdown', exact: true }); await check(dialog).toBeVisible();
    const destination = dialog.getByRole('combobox', { name: 'Destination space', exact: true }); await check(destination).toHaveValue(f.space);
    const folder = dialog.getByRole('combobox', { name: 'Destination folder', exact: true }); await check(folder.locator('option')).not.toHaveCount(0);
    const zip = new JSZip(); zip.file('acceptance.md', '# Imported through the native frame\n\nImport sentinel.\n');
    await dialog.locator('input[type=file][accept]').setInputFiles({ name: 'shell.zip', mimeType: 'application/zip', buffer: await zip.generateAsync({ type: 'nodebuffer' }) });
    await page.setViewportSize({ width: 1050, height: 850 }); await check(destination).toHaveValue(f.space);
    await check(dialog.getByRole('status')).toContainText('shell'); await check(dialog.getByTestId('attachment-policy')).toBeVisible();
    const response = page.waitForResponse(r => new URL(r.url()).pathname === '/api/import/markdown' && r.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Import', exact: true }).click(); assert.equal((await response).status(), 201);
    await page.waitForURL(url => url.pathname.startsWith('/import/')); await check(page.getByRole('heading', { name: 'Import report', exact: true })).toBeVisible();
    await check(page.getByTestId('import-pages')).toContainText('Imported through the native frame'); await g.browser.shot(page, 'shell-markdown-import-report');
  }));

  g.test('A5', 'S3B-07/96/100/101 reading attachment prompt survives frame changes and attaches to its page with its viewport', async () => g.withPage(g.admin, async page => {
    const f = fixture(); await openShell(g, page, f); let uploads = 0;
    page.on('request', r => { if (r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/assets')) uploads++; });
    const before = await g.admin.json(`/api/pages/${f.page}`); const other = await g.admin.json(`/api/pages/${f.next}`);
    const event = await drop(page); assert.deepEqual(event, { prevented: true, files: 1 }); assert.equal(uploads, 0);
    const attach = page.getByRole('button', { name: 'Edit to attach files', exact: true }); await check(attach).toBeVisible();
    await page.locator('[data-sotai-sidebar-toggle]').click(); await page.setViewportSize({ width: 1200, height: 850 });
    await navigate(page, `${shellPath(f)}?keep=attachment#section-40`); await check(attach).toBeVisible();
    const heading = page.locator('.sotai-editor__reading').getByRole('heading', { name: /\bSection 40$/ }); await heading.scrollIntoViewIfNeeded();
    await attach.evaluate(el => el.focus({ preventScroll: true })); await check(heading).toBeInViewport();
    const response = page.waitForResponse(r => new URL(r.url()).pathname.endsWith('/assets') && r.request().method() === 'POST');
    await page.keyboard.press('Enter'); assert.equal((await response).status(), 201);
    // The case proves the editor opens on the section the reader was reading. CodeMirror draws only its viewport, so the line is found only if the editor opened there: no scroll here, or a lost viewport would pass.
    await check(page.locator('.cm-content')).toBeVisible({ timeout: 15_000 }); await check(page.locator('.cm-line').filter({ hasText: 'Section 40' }).first()).toBeInViewport({ timeout: 15_000 });
    await check.poll(async () => String((await g.admin.json(`/api/pages/${f.page}`)).markdown)).toContain('shell-attachment.txt');
    assert.equal(uploads, 1); assert.equal((await g.admin.json(`/api/pages/${f.next}`)).markdown, other.markdown);
    assert.notEqual((await g.admin.json(`/api/pages/${f.page}`)).markdown, before.markdown); await g.browser.shot(page, 'shell-reading-attach-viewport');
  }));
  g.test('A5', 'S3B-100/101 viewer reading file event cannot upload', async () => {
    const f = fixture(); await g.withPage(f.viewer, async page => {
      let uploads = 0; page.on('request', r => { if (r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/assets')) uploads++; });
      await g.browser.goto(page, shellPath(f)); await check(page.locator('.sotai-editor__reading')).toBeVisible();
      assert.equal((await drop(page)).prevented, true); await check(page.getByText('You need edit access to attach files', { exact: true })).toBeVisible();
      await check(page.getByRole('button', { name: 'Edit to attach files', exact: true })).toHaveCount(0); assert.equal(uploads, 0);
      await g.browser.shot(page, 'shell-attach-denied-viewer');
    });
  });
  // The share route renders a static Markdown page (SharedPageView.tsx, the same on main): no editor reading surface, no attachment
  // prompt. What it promises is that a file event on a shared page sends nothing and offers no way to attach.
  g.test('A5', 'S3B-100/101 shared reading file event cannot upload', async () => {
    const f = fixture(); await g.withPage(null, async page => {
      let uploads = 0; page.on('request', r => { if (r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/assets')) uploads++; });
      await g.browser.goto(page, `/share/${f.share}`); await check(page.getByText('Shell body sentinel.', { exact: true })).toBeVisible();
      await drop(page, 'shell-attachment.txt', '.sotai-markdown');
      await check(page.getByRole('button', { name: 'Edit to attach files', exact: true })).toHaveCount(0);
      await check(page.locator('.cm-editor')).toHaveCount(0); await page.waitForTimeout(500);
      assert.equal(uploads, 0); assert.equal(new URL(page.url()).pathname, `/share/${f.share}`);
      await g.browser.shot(page, 'shell-attach-denied-shared');
    });
  });
}
