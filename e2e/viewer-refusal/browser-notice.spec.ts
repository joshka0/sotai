// Browser cases of FAILURE-LIST.md: the built web client, the real server and the
// real collab socket, with Chromium IndexedDB. Titles start with the case id.
// Expectations come from ADR 0034: after a refusal the work stays on the device,
// is listed as unsynced, shows the read-only reason, and only a fresh connection
// with an accepted checkpoint removes it.
// Notices and storage: VF-10, VF-47 to VF-49, VF-53, VF-54.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import * as b from './browser.ts';
import { world, leave, setupWorlds } from './browserKit.ts';
import { uiLanguageSchema } from '../../shared/uiLanguage.ts';

setupWorlds();

test('[VF-47] an open editor whose edit was refused says so instead of Saved', async ({ browser }) => {
  const w = await world(browser);
  await b.openSource(w.page, w.url);
  await b.demote(w);
  await w.page.waitForTimeout(4_500);
  await b.applyEdit(w.page, 'deletion');
  expect(await b.editor(w.page).count(), 'harness: the editor must still be open').toBe(1);
  await b.expectNotice(w.page, 'the save indicator must say that the work was not saved because the user can only view');
  await b.expectNotice(w.page, 'the retained-work message must be visible', b.KEPT);
  await expect(w.page.locator('.sotai-editor__status').first(), 'the indicator must not read Saved').not.toContainText('Saved');
});

test('[VF-10] with storage failing, the in-tab copy and the storage warning stay and no durability is claimed', async ({ browser }) => {
  const w = await world(browser, { idbSwitch: true });
  await b.openSource(w.page, w.url);
  await w.page.evaluate(() => sessionStorage.setItem('vf-fail-idb', '1'));
  await b.goOffline(w);
  await b.applyEdit(w.page, 'deletion');
  await b.demote(w);
  await b.goOnline(w);
  const panel = await b.openPanel(w.page);
  await expect(panel, 'the existing storage warning must be shown').toContainText(/could not be checked/i);
  await b.expectRefusalFrame(w);
  await w.page.waitForTimeout(6_000);
  expect(await w.page.locator('main').innerText(), 'the in-tab copy must keep the local deletion').not.toContain('before Friday');
  expect(await b.noticeShown(w.page, b.KEPT), 'a refusal must not claim that the work survives closing the tab').toBe(false);
});


test('[VF-48] the offline panel shows the read-only reason after a headless refusal and after a reload', async ({ browser }) => {
  const w = await world(browser);
  await b.openSource(w.page, w.url);
  await b.goOffline(w);
  await b.applyEdit(w.page, 'deletion');
  await b.spaNavigate(w.page, `/s/${w.spaceId}`);
  await w.page.waitForTimeout(1_500);
  await b.demote(w);
  await b.goOnline(w);
  await b.expectRefusalFrame(w);
  await w.page.waitForTimeout(8_000);
  const panel = await b.openPanel(w.page);
  await expect(panel, 'the panel must show the read-only reason after the headless refusal').toContainText(b.REASON);
  await w.page.reload();
  await w.page.waitForTimeout(6_000);
  const again = await b.openPanel(w.page);
  await expect(again, 'the panel must show the read-only reason after a reload').toContainText(b.REASON);
});

test('[VF-49] opening and closing a viewer page with no local work creates no dirty entry and no warning', async ({ browser }) => {
  const w = await world(browser, { role: 'viewer' });
  await w.page.goto(w.url);
  await expect(w.page.getByRole('main')).toContainText('Finance needs the revised travel numbers', { timeout: b.WAIT });
  await w.page.waitForTimeout(5_000);
  expect(await b.noticeShown(w.page), 'an untouched viewer page shows an unsaved-work warning').toBe(false);
  await leave(w);
  const s = await b.stores(w.page);
  expect(s.dirty, 'an untouched viewer page created a dirty entry').toHaveLength(0);
  expect(await b.retainedText(w.page, w.pageId, w.user.id), 'an untouched viewer page left a stored copy').toBeNull();
  expect(await w.page.locator('[data-connectivity]').count(), 'the offline indicator appeared for nothing').toBe(0);
  expect(await b.noticeShown(w.page)).toBe(false);
});


test('[VF-53] the known refusal survives a later connection failure for another reason', async ({ browser }) => {
  const w = await world(browser);
  const local = await b.demotedEditorReconnects(w, 'deletion');
  await w.page.waitForTimeout(6_000);
  await leave(w);
  await b.expectRefusalFrame(w);
  await w.context.setOffline(true);
  await w.page.evaluate(() => (window as any).__vfDrop());
  await w.page.waitForTimeout(5_000);
  await b.expectRetained(w, local, 'while the network is down');
  await b.expectNoticeAnywhere(w.page, 'the read-only reason must stay while a later connection fails');
  await w.context.setOffline(false);
});

test('[VF-54] the notice is translated in every language bundle and announced to assistive technology', async ({ browser }) => {
  const root = path.resolve(import.meta.dirname, '../../web/src');

  const find = (dir: string): Array<{ file: string; key: string[] }> => {
    const out: Array<{ file: string; key: string[] }> = [];

    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) out.push(...find(full));
      else if (entry.name === 'en.json') {
        const walk = (node: unknown, key: string[]) => {
          if (typeof node === 'string') { if (/can only view this page/i.test(node)) out.push({ file: full, key }); }
          else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, [...key, k]);
        };

        walk(JSON.parse(fs.readFileSync(full, 'utf8')), []);
      }
    }

    return out;
  };

  const found = find(root);
  expect(found.length, 'no English bundle holds the read-only notice yet').toBeGreaterThanOrEqual(1);
  const read = (file: string, key: string[]) => key.reduce<any>((node, k) => node?.[k], JSON.parse(fs.readFileSync(file, 'utf8')));
  const english = read(found[0].file, found[0].key);
  expect(english).toBe(b.MESSAGE);
  const languages = uiLanguageSchema.options.filter((lang) => lang !== 'en');

  for (const lang of languages) {
    const file = path.join(path.dirname(found[0].file), `${lang}.json`);
    expect(fs.existsSync(file), `${lang} bundle file is missing next to the English one`).toBe(true);
    const value = read(file, found[0].key);
    expect(typeof value === 'string' && value.length > 0, `${lang} lacks the notice key ${found[0].key.join('.')}`).toBe(true);
    expect(value, `${lang} repeats the English text`).not.toBe(english);
  }

  const german = read(path.join(path.dirname(found[0].file), 'de.json'), found[0].key) as string;
  const w = await world(browser);
  const local = await b.demotedEditorReconnects(w, 'deletion');
  await w.page.waitForTimeout(6_000);
  await leave(w);
  await b.expectRetained(w, local);
  await w.page.evaluate(() => localStorage.setItem('sotai:lang', 'de'));
  await w.page.reload();
  const escaped = german.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await b.expectNoticeAnywhere(w.page, 'the German notice must be visible', new RegExp(escaped));
  const shown = w.page.getByText(german, { exact: false }).filter({ visible: true }).first();
  await expect(shown, 'the German notice must be visible').toBeVisible({ timeout: b.WAIT });
  const announced = await shown.evaluate(el => Boolean(el.closest('[role="status"], [role="alert"], [aria-live]')));
  expect(announced, 'the notice must sit in a status, alert or live region').toBe(true);
});

