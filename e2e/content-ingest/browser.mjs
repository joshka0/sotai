import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { PNG, file } from './fixtures.mjs';
import { Prerequisite, sha } from './api.mjs';

export class BrowserGate {
  constructor(c) {
    this.c = c;
    this.contexts = new Set();
    this.serial = 0;
  }
  async open() {
    this.browser = await chromium.launch({ headless: true });
  }
  async page(actor, meta, mode = 'Reading') {
    const context = await this.browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 1000 } });
    this.contexts.add(context);
    await context.addInitScript('window.__name = value => value');
    await context.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
    await context.addCookies(
      actor.split('; ').map((part) => {
        const index = part.indexOf('=');

        return { name: part.slice(0, index), value: part.slice(index + 1), url: this.c.stack.base };
      }),
    );
    context.setDefaultTimeout(6000);
    await context.tracing.start({ screenshots: true, snapshots: true });
    const page = await context.newPage();
    await page.goto(`${this.c.stack.base}/s/${this.c.space}/p/${meta.id}`);
    await page.locator('.sotai-editor').waitFor();

    if (mode !== 'Reading') await page.getByRole('radio', { name: mode, exact: true }).click();
    await page.locator(mode === 'Reading' ? '.sotai-editor__reading[aria-busy="false"] h1' : '.cm-content').waitFor();

    return page;
  }
  async release(page) {
    const context = page.context();
    const number = ++this.serial;
    await page.screenshot({ path: path.join(this.c.folder, `browser-${number}.png`) }).catch(() => undefined);
    await context.tracing.stop({ path: path.join(this.c.folder, `browser-${number}.zip`) });
    this.c.note({ screenshot: `browser-${number}.png`, trace: `browser-${number}.zip` });
    await context.close();
    this.contexts.delete(context);
  }
  async withPage(actor, meta, mode, run) {
    const p = await this.page(actor, meta, mode);

    try {
      return await run(p);
    } finally {
      await this.release(p);
    }
  }
  async close() {
    for (const context of [...this.contexts]) await context.close();
    await this.browser?.close();
  }
}

export async function filesEvent(page, selector, files, type = 'drop', extra = {}) {
  await page.locator(selector).first().waitFor({ state: 'attached' });

  return page.evaluate(
    (args) => {
      const element = document.querySelector(args.selector);

      if (!element) throw new Error(`File event target is absent: ${args.selector}`);
      const data = new DataTransfer();

      for (const f of args.files)
        data.items.add(new File([new Uint8Array(f.bytes)], f.path, { type: f.path.endsWith('.png') ? 'image/png' : 'application/octet-stream' }));

      if (args.html) data.setData('text/html', args.html);

      if (args.text) data.setData('text/plain', args.text);
      const r = element.getBoundingClientRect();

      const options = {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: r.left + r.width / 2,
        clientY: r.top + Math.min(r.height / 2, 30),
        dataTransfer: data,
      };

      if (args.type === 'drop') element.dispatchEvent(new DragEvent('dragover', options));
      const event = args.type === 'paste' ? new ClipboardEvent('paste', { ...options, clipboardData: data }) : new DragEvent(args.type, options);
      const isConnected = element.isConnected;
      const uncancelled = element.dispatchEvent(event);

      return { prevented: event.defaultPrevented, uncancelled, target: element.tagName, fileItems: data.files.length, isConnected };
    },
    { selector, files: files.map((f) => ({ path: f.path, bytes: [...f.bytes] })), type, ...extra },
  );
}

export function browserCases(c, test) {
  const { api, browser } = c;

  async function newPage(label) {
    return api.create(c.admin, c.space, label, `# ${label}\n\nAnchor paragraph.\n\n| Column |\n| --- |\n| Cell |\n\n![Dot](${c.imageUrl})\n`);
  }

  const surfaces = [
    ['text', '.sotai-editor__reading p'],
    ['image', '.sotai-editor__reading img'],
    ['padding', '.sotai-editor__reading'],
    ['widget', '.sotai-editor__reading td'],
  ];

  for (const [target, selector] of surfaces)
    test(`E01.${target}`, ['E01', 'E23'], `Reading drop on ${target} is cancelled without upload until Edit`, async () => {
      const meta = await newPage(`Reading ${target}`);
      await browser.withPage(c.admin, meta, 'Reading', async (page) => {
        let uploads = 0;
        page.on('request', (r) => {
          if (r.method() === 'POST' && r.url().endsWith('/assets')) uploads++;
        });
        const before = await api.page(c.admin, meta.id);
        const url = page.url();
        const event = await filesEvent(page, selector, [file('reading.png', PNG)]);
        c.note(event);
        assert.equal(event.prevented, true, 'Reading file drop was not cancelled; browser default navigation remains enabled');
        assert.equal(page.url(), url);
        assert.equal(uploads, 0);
        assert.equal((await api.page(c.admin, meta.id)).content, before.content);
        const edit = page.getByRole('button', { name: 'Edit to attach files', exact: true });
        assert.equal(await edit.count(), 1, 'Reading drop has no explicit Edit action');
        const response = page.waitForResponse((r) => r.url().endsWith('/assets') && r.status() === 201);
        await edit.click();
        await response;
        const saved = await api.textEventually(c.admin, meta.id, (text) => text.split(sha(PNG)).length > before.content.split(sha(PNG)).length);
        assert.ok(saved.content.includes(sha(PNG)));
      });
    });
  test('E03.reading-paste', ['E03', 'E04', 'E23'], 'Reading clipboard file offers Edit and reload clears pending bytes', async () => {
    const meta = await newPage('Clipboard');
    await browser.withPage(c.admin, meta, 'Reading', async (page) => {
      const surface = page.locator('.sotai-editor__reading');
      await surface.click();
      const event = await filesEvent(page, '.sotai-editor__reading', [file('paste.png', PNG)], 'paste');
      c.note(event);
      assert.ok(event.prevented, 'file clipboard item reached Reading but was ignored');
      await page.getByRole('button', { name: 'Edit to attach files', exact: true }).waitFor();
      await page.reload();
      assert.equal(await page.getByRole('button', { name: 'Edit to attach files', exact: true }).count(), 0);
      assert.ok(!(await api.page(c.admin, meta.id)).content.includes('paste.png'));
    });
  });
  test('E02', ['E02', 'A02'], 'viewer file events cannot navigate or upload', async () => {
    const meta = await newPage('Viewer');
    await browser.withPage(c.viewer.cookie, meta, 'Reading', async (page) => {
      let uploads = 0;
      page.on('request', (r) => {
        if (r.method() === 'POST' && r.url().endsWith('/assets')) uploads++;
      });

      for (const type of ['drop', 'paste']) {
        const event = await filesEvent(page, '.sotai-editor__reading', [file('denied.png', PNG)], type);
        c.note({ type, ...event });
        assert.ok(event.prevented, `viewer ${type} did not cancel the file event`);
      }

      await page.getByText('You need edit access to attach files', { exact: true }).waitFor();
      assert.equal(uploads, 0);
      assert.equal(await page.getByRole('button', { name: 'Edit to attach files', exact: true }).count(), 0);
    });
  });

  for (const mode of ['Live edit', 'Source'])
    for (const type of ['drop', 'paste'])
      test(`E05.${mode.replace(' ', '-')}.${type}`, ['E05', 'E07', 'E08', 'E25'], `${mode} ${type} uses page context and one image insertion`, async () => {
        const meta = await newPage(`${mode} ${type}`);
        await browser.withPage(c.admin, meta, mode, async (page) => {
          const sent = [];
          await page.route('**/api/spaces/*/assets', async (route) => {
            if (route.request().method() === 'POST') sent.push(route.request().postDataBuffer());
            await route.continue();
          });
          const response = page.waitForResponse((r) => r.url().endsWith('/assets'));
          await filesEvent(
            page,
            '.cm-content',
            [file('one-image.png', PNG)],
            type,
            type === 'paste' ? { html: '<img src="data:image/png;base64,ignored">', text: '' } : {},
          );
          assert.equal((await response).status(), 201);
          assert.equal(sent.length, 1, 'duplicate clipboard representations uploaded twice');

          if (!sent[0]) throw new Error('Chromium did not expose the intercepted multipart body');
          const multipart = sent[0].toString();
          assert.ok(multipart.includes('name="pageId"') && multipart.includes(meta.id), 'existing uploader omits page context');
          assert.ok(multipart.indexOf('name="pageId"') < multipart.indexOf('name="file"'), 'page context follows file bytes');
          c.note({ multipartBytes: sent[0].length, multipartSha256: sha(sent[0]), pageId: meta.id, pageIdBeforeFile: true });
          const saved = await api.textEventually(c.admin, meta.id, (text) => text.split(sha(PNG)).length >= 3);
          assert.ok(saved.content.startsWith(`# ${mode} ${type}`));
          assert.equal((saved.content.match(/!\[one-image\]/g) ?? []).length, 1);
        });
      });
  test('E09', ['E09', 'E10', 'E11', 'E22', 'R07'], 'two Yjs peers keep same-name uploads separate while text moves the anchor', async () => {
    const meta = await newPage('Two peers');
    const first = await browser.page(c.admin, meta, 'Source');
    const second = await browser.page(c.editor.cookie, meta, 'Source');
    const held = [];
    let release;

    const barrier = new Promise((resolve) => {
      release = resolve;
    });

    try {
      await first.route('**/api/spaces/*/assets', async (route) => {
        held.push(route.request().postDataBuffer());
        await barrier;
        await route.continue();
      });
      await filesEvent(first, '.cm-content', [file('same.bin', 'first-file'), file('same.bin', 'second-file')]);
      const progress = first.getByTestId('attachment-upload');

      if ((await progress.count()) !== 2) throw new Prerequisite('two named local attachment-upload items are absent');
      assert.ok(!(await api.page(c.admin, meta.id)).content.includes('Uploading'));
      await second.locator('.cm-content').click();
      await second.keyboard.press('ControlOrMeta+End');
      await second.keyboard.type(' Remote text.', { delay: 20 });
      await first.waitForFunction(() => document.querySelector('.cm-content')?.textContent?.includes('Remote text.'));
      release();
      await first.waitForFunction(() => (document.querySelector('.cm-content')?.textContent?.match(/\/a\//g) ?? []).length === 3);
      await second.waitForFunction(() => (document.querySelector('.cm-content')?.textContent?.match(/\/a\//g) ?? []).length === 3);
      const p = await api.page(c.admin, meta.id);
      assert.ok(p.content.includes(sha('first-file')));
      assert.ok(p.content.includes(sha('second-file')));
      assert.ok(p.content.indexOf(sha('first-file')) < p.content.indexOf(sha('second-file')));
      assert.ok(p.content.includes('Remote text.'));
      assert.ok(!/base64|blob:|Uploading|upload-id/.test(p.content));
      c.note({ held: held.length, hashes: [sha('first-file'), sha('second-file')] });
    } finally {
      release();
      await first.unrouteAll({ behavior: 'wait' });
      await browser.release(first);
      await browser.release(second);
    }
  });

  for (const action of ['cancel', 'navigate', 'remote-delete'])
    test(`E12.${action}`, ['E12', 'E14', 'E16', 'E23'], `${action} while upload waits cannot insert late text`, async () => {
      const meta = await api.create(c.admin, c.space, `Pending ${action}`, `# Pending ${action}\n\nAnchor end.`);
      const page = await browser.page(c.admin, meta, 'Source');
      let release;

      const barrier = new Promise((resolve) => {
        release = resolve;
      });

      let peer;

      try {
        await page.route('**/api/spaces/*/assets', async (route) => {
          await barrier;
          await route.continue();
        });
        await page.locator('.cm-content').click();
        await page.keyboard.press('ControlOrMeta+End');
        await filesEvent(page, '.cm-content', [file('late.bin', 'late bytes')], 'paste');

        if (!(await page.getByTestId('attachment-upload').count())) throw new Prerequisite('local pending upload item is absent');

        if (action === 'cancel') await page.getByTestId('attachment-upload').getByRole('button', { name: 'Cancel', exact: true }).click();

        if (action === 'navigate') await page.goto(`${c.stack.base}/s/${c.space}/p/${c.page.id}`);

        if (action === 'remote-delete') {
          peer = await browser.page(c.editor.cookie, meta, 'Source');
          await peer.locator('.cm-content').click();
          await peer.keyboard.press('ControlOrMeta+End');
          await peer.keyboard.press('Backspace');
          await api.textEventually(c.admin, meta.id, (text) => text.endsWith('Anchor end'));
        }

        release();
        await page.unrouteAll({ behavior: 'wait' });
        await page.waitForLoadState('networkidle');
        assert.ok(!(await api.page(c.admin, meta.id)).content.includes('late.bin'));
        assert.ok(!(await api.page(c.admin, c.page.id)).content.includes('late.bin'));
      } finally {
        release();
        await page.unrouteAll({ behavior: 'wait' });

        if (peer) await browser.release(peer);
        await browser.release(page);
      }
    });
  test('E17', ['E17', 'E18', 'E19', 'E24'], 'failed upload has accessible Retry and Remove; offline file bytes stay local', async () => {
    const meta = await newPage('Retry');
    await browser.withPage(c.admin, meta, 'Source', async (page) => {
      await page.route('**/api/spaces/*/assets', (route) =>
        route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Storage unavailable"}' }),
      );
      await filesEvent(page, '.cm-content', [file('retry.bin', 'retry bytes')]);
      const item = page.getByTestId('attachment-upload');

      if (!(await item.count())) throw new Prerequisite('local retry upload item is absent');
      await item.getByRole('button', { name: 'Retry', exact: true }).waitFor();
      await item.getByRole('button', { name: 'Remove', exact: true }).click();
      assert.ok(!(await api.page(c.admin, meta.id)).content.includes('retry.bin'));
      await page.context().setOffline(true);
      await filesEvent(page, '.cm-content', [file('offline.bin', 'offline bytes')]);
      await page.getByText('Connect to upload files', { exact: true }).waitFor();
      await page.context().setOffline(false);
      assert.ok(!(await api.page(c.admin, meta.id)).content.includes('offline.bin'));
    });
  });
}
