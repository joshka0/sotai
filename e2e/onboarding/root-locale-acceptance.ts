import assert from 'node:assert/strict';
import fs from 'node:fs';
import { expect as expectPage } from '@playwright/test';
import { z } from 'zod';
import { Gate } from './gate.ts';
import { followDocumentLink } from './root-observation.ts';

// UI_LANGUAGES uses these same build bundles; no language list is copied here.
const folder = new URL('../../web/src/app/i18n/', import.meta.url);

const languages = fs.readdirSync(folder).filter(file => file.endsWith('.json')).map(file => ({
  code: file.slice(0, -5), bundle: z.object({ _language: z.string(), trash: z.object({ title: z.string() }) }).parse(JSON.parse(fs.readFileSync(new URL(file, folder), 'utf8'))),
}));

export function rootLocaleAcceptance(g: Gate, fixture: () => { space: string; pageId: string }) {
  for (const { code, bundle } of languages) g.test('A5', `S3A1-25/26/30 locale ${code} reaches the retained tree and native child without replacing the editor`, async () => {
    let failure: { error: unknown } | undefined;

    try { await g.withPage(g.admin, async page => {
      const { space, pageId } = fixture(); await g.browser.goto(page, `/s/${space}/p/${pageId}?keep=1#route-heading`);
      await page.getByRole('radio', { name: 'Live edit', exact: true }).click();
      const editor = page.locator('.cm-editor').first(); await expectPage(editor).toBeVisible();
      const original = await editor.elementHandle(); assert.ok(original);
      await page.getByRole('button', { name: 'User menu', exact: true }).click(); await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
      await page.getByRole('dialog', { name: 'Personal settings', exact: true }).getByRole('button', { name: bundle._language, exact: true }).click();
      await expectPage(page.locator('html')).toHaveAttribute('lang', code); await page.keyboard.press('Escape');
      assert.equal(await original.evaluate(element => element.isConnected && element === document.querySelector('.cm-editor')), true);
      await expectPage(editor).toContainText('Root acceptance body.');
      assert.equal(new URL(page.url()).search, '?keep=1'); assert.equal(new URL(page.url()).hash, '#route-heading');
      await (await followDocumentLink(page, '/trash')).click();
      await expectPage(page.getByRole('heading', { name: bundle.trash.title, exact: true })).toBeVisible();
      await expectPage(page.locator('html')).toHaveAttribute('lang', code); await g.browser.shot(page, `root-locale-${code}`);
    }); } catch (error) { failure = { error }; throw error; }
    finally {
      try { await g.admin.json('/api/me/preferences', 'PATCH', { lang: 'en' }); }
      catch (error) { throw new AggregateError(failure ? [failure.error, error] : [error], `Locale ${code} preference cleanup failed`); }
    }
  });
}
