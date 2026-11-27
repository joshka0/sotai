import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { expect as check, type Page } from '@playwright/test';
import { z } from 'zod';
import { Gate } from './gate.ts';
import { Actor, createSpace } from './api.ts';
import { followDocumentLink } from './root-observation.ts';
import { save } from '../theme/evidence.ts';
import { frame, rectangle, textElement } from '../../web/src/diagrams/board.acceptance.steps.ts';
import { signInScreen } from './sign-in.ts';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

const fileId = '0123456789abcdef0123456789abcdef01234567';

function fixture() {
  return {
    type: 'excalidraw',
    version: 2,
    source: 'acceptance',
    elements: [
      { ...frame('frame'), name: 'Frame 🧭', width: 200, height: 160 },
      rectangle('clipped', { x: 150, y: 40, width: 180, height: 80, backgroundColor: '#ff0000', fillStyle: 'solid', frameId: 'frame' }),
      textElement('unicode', { x: 350, y: 0, width: 200, height: 50, text: 'Café 🧭\n文書', originalText: 'Café 🧭\n文書' }),
      { ...rectangle('image'), type: 'image', x: 0, y: 240, width: 80, height: 40, fileId, status: 'saved', scale: [1, 1], crop: null },
    ],
    files: { [fileId]: { id: fileId, mimeType: 'image/png', dataURL: png, created: 1 } },
    appState: { viewBackgroundColor: '#ffffff' },
  };
}

function source() {
  const encoded = deflateSync(Buffer.from(JSON.stringify(fixture()))).toString('latin1');
  const payload = Buffer.from(JSON.stringify({ version: '1', encoding: 'bstring', compressed: true, encoded }), 'latin1').toString('base64');

  return `<svg xmlns="http://www.w3.org/2000/svg"><metadata><!-- payload-start -->${payload}<!-- payload-end --></metadata></svg>`;
}

function decoded(svg: string): unknown {
  const payload = /<!-- payload-start -->([\s\S]+?)<!-- payload-end -->/.exec(svg)?.[1];
  assert.ok(payload, 'editable SVG prerequisite');

  const wrapper = z
    .object({ encoded: z.string(), compressed: z.literal(true), encoding: z.literal('bstring') })
    .parse(JSON.parse(Buffer.from(payload, 'base64').toString('latin1')));

  return JSON.parse(inflateSync(Buffer.from(wrapper.encoded, 'latin1')).toString('utf8'));
}

async function pixels(page: Page) {
  return page.getByLabel('Board preview', { exact: true }).evaluate((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error('native canvas prerequisite');

    return canvas.toDataURL();
  });
}

export function boardExportAcceptance(g: Gate) {
  let space: string;
  let peer: Actor;
  const route = (id: string) => `/s/${space}/p/${id}/native-board`;

  const create = async (name: string) => {
    const id = z.string().parse((await g.admin.json('/api/pages', 'POST', { parent: space, title: name, kind: 'board' })).id);
    await g.admin.json(`/api/pages/${id}`, 'PUT', { svg: source() });

    return id;
  };

  const fresh = async () => {
    const r = await g.http.signIn(g.admin.email);
    assert.equal(r.status, 200);

    return new Actor(g.http, g.http.cookieOf(r.headers), g.admin.email, g.admin.id);
  };

  const open = async (page: Page, id: string) => {
    await g.browser.goto(page, route(id));
    await check(page.getByRole('button', { name: 'Download SVG', exact: true })).toBeEnabled();
  };

  g.phase('Foldkit board exports and camera acceptance', async () => {
    await g.fresh('foldkit-board-export');
    g.admin = await g.http.firstAdmin();
    space = await createSpace(g.admin, 'Board export workspace');
    peer = await g.inviteUser('board.peer@example.com', [{ node: space, role: 'editor' }]);
  });

  for (const [label, width, height] of [
    ['desktop', 1440, 900],
    ['iPad-width', 1024, 768],
  ] as const) {
    g.test('A5', `BRD-081/122/126/163/164 native image picker, resizing and arrow history ${label}`, async () => {
      const id = await create(`Board insertion ${label}`);

      const read = async () =>
        z
          .object({
            elements: z.array(z.object({ id: z.string(), type: z.string(), fileId: z.string().nullable().optional(), isDeleted: z.boolean().optional() })),
            files: z.record(z.string(), z.object({ dataURL: z.string() })),
          })
          .parse(decoded(z.string().parse((await g.admin.json(`/api/pages/${id}`)).svg)));

      await g.withPage(await fresh(), async (page) => {
        await page.setViewportSize({ width, height });
        await open(page, id);
        await page.getByRole('button', { name: 'Edit', exact: true }).click();

        const large = await page.evaluate(() => {
          const canvas = document.createElement('canvas');
          canvas.width = 2000;
          canvas.height = 1000;
          const context = canvas.getContext('2d');

          if (!context) throw new Error('fixture canvas prerequisite');
          context.fillStyle = '#1255aa';
          context.fillRect(0, 0, 2000, 1000);

          return canvas.toDataURL('image/png').split(',')[1];
        });

        const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Add images', exact: true }).click()]);
        await picker.setFiles({ name: 'large-neutral-image.png', mimeType: 'image/png', buffer: Buffer.from(large, 'base64') });
        await check.poll(async () => (await read()).elements.filter((e) => e.type === 'image' && !e.isDeleted).length, { timeout: 15000 }).toBe(2);
        const inserted = await read();
        const image = inserted.elements.find((e) => e.type === 'image' && e.id !== 'image' && !e.isDeleted);
        assert.ok(image?.fileId);
        const resized = Buffer.from(inserted.files[image.fileId].dataURL.split(',')[1], 'base64');
        assert.equal(resized.readUInt32BE(16), 1440);
        assert.equal(resized.readUInt32BE(20), 720);
        assert.equal(inserted.files[fileId].dataURL, png);
        const tools = page.getByRole('toolbar', { name: 'Board tools' });
        await tools.getByRole('button', { name: 'Arrow', exact: true }).click();
        const box = await page.getByLabel('Board preview', { exact: true }).boundingBox();
        assert.ok(box);
        await page.mouse.move(box.x + 50, box.y + 80);
        await page.mouse.down();
        await page.mouse.move(box.x + 180, box.y + 160, { steps: 5 });
        await page.mouse.up();
        await check.poll(async () => (await read()).elements.filter((e) => e.type === 'arrow' && !e.isDeleted).length, { timeout: 15000 }).toBe(1);
        await tools.getByRole('button', { name: 'Undo', exact: true }).click();
        await check.poll(async () => (await read()).elements.filter((e) => e.type === 'arrow' && !e.isDeleted).length, { timeout: 15000 }).toBe(0);
        await tools.getByRole('button', { name: 'Undo', exact: true }).click();
        await check.poll(async () => (await read()).elements.filter((e) => e.type === 'image' && !e.isDeleted).length, { timeout: 15000 }).toBe(1);
        await tools.getByRole('button', { name: 'Redo', exact: true }).click();
        await check.poll(async () => (await read()).elements.filter((e) => e.type === 'image' && !e.isDeleted).length, { timeout: 15000 }).toBe(2);
        save(g.c.folder, `native-insertion-${label}.json`, await read());
        await g.browser.shot(page, `native-insertion-${label}`);
      });
    });
    g.test('A5', `BRD-120/171/173/174/175/176/179/270 native SVG and PNG downloads preserve the corpus ${label}`, async () => {
      const id = await create(`Board export ${label}`);
      const metadata = await g.admin.json(`/api/pages/${id}`);
      const before = decoded(z.string().parse(metadata.svg));

      const basename = z
        .string()
        .parse(metadata.path)
        .split('/')
        .at(-1)
        ?.replace(/\.excalidraw\.svg$/, '');

      assert.ok(basename);
      await g.withPage(await fresh(), async (page) => {
        await page.setViewportSize({ width, height });
        await open(page, id);
        const exports: Record<string, Buffer> = {};

        for (const [format, caption] of [
          ['svg', 'Download SVG'],
          ['png', 'Download PNG'],
        ] as const) {
          const waiting = page.waitForEvent('download');
          await page.getByRole('button', { name: caption, exact: true }).click();
          const download = await waiting;
          assert.equal(download.suggestedFilename(), `${basename}.${format}`);
          assert.equal(await download.failure(), null);
          const file = path.join(g.c.folder, `native-board-${label}.${format}`);
          await download.saveAs(file);
          exports[format] = fs.readFileSync(file);
        }

        const exported = z
          .object({
            elements: z.array(z.object({ id: z.string(), originalText: z.string().optional(), frameId: z.string().nullable().optional() })),
            files: z.record(z.string(), z.unknown()),
          })
          .parse(decoded(exports.svg.toString()));

        assert.deepEqual(new Set(exported.elements.map((e) => e.id)), new Set(['frame', 'clipped', 'unicode', 'image']));
        assert.equal(exported.elements.find((e) => e.id === 'unicode')?.originalText, 'Café 🧭\n文書');
        assert.equal(exported.elements.find((e) => e.id === 'clipped')?.frameId, 'frame');
        assert.ok(exported.files[fileId]);
        assert.ok(exports.png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));

        const raster = await page.evaluate(
          async ({ svg, image }) => {
            const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
            const clip = xml.querySelector('clipPath rect');

            if (!clip) throw new Error('frame clip prerequisite');
            const bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0));
            const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
            const canvas = document.createElement('canvas');
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            const context = canvas.getContext('2d');

            if (!context) throw new Error('PNG context prerequisite');
            context.drawImage(bitmap, 0, 0);
            const x = Math.round((Number(clip.getAttribute('x')) + Number(clip.getAttribute('width')) + 20) * 2);
            const y = Math.round((Number(clip.getAttribute('y')) + 80) * 2);
            const outside = [...context.getImageData(x, y, 1, 1).data];
            const corner = [...context.getImageData(0, 0, 1, 1).data];

            return {
              width: bitmap.width,
              height: bitmap.height,
              svgWidth: Number(xml.documentElement.getAttribute('width')),
              svgHeight: Number(xml.documentElement.getAttribute('height')),
              outside,
              corner,
              titles: [...xml.querySelectorAll('text')].map((n) => n.textContent),
            };
          },
          { svg: exports.svg.toString(), image: exports.png.toString('base64') },
        );

        assert.equal(raster.width, Math.ceil(raster.svgWidth * 2));
        assert.equal(raster.height, Math.ceil(raster.svgHeight * 2));
        assert.deepEqual(raster.outside, [255, 255, 255, 255]);
        assert.deepEqual(raster.corner, [255, 255, 255, 255]);
        assert.ok(raster.titles.includes('Frame 🧭'));
        assert.deepEqual(decoded(z.string().parse((await g.admin.json(`/api/pages/${id}`)).svg)), before);
        save(g.c.folder, `native-export-${label}.json`, raster);
        await g.browser.shot(page, `native-export-${label}`);
      });
    });
    g.test('A5', `BRD-036/049/050/093 native pan, zoom, Fit and real peer presence leave durable content unchanged ${label}`, async () => {
      const id = await create(`Board camera ${label}`);
      const before = decoded(z.string().parse((await g.admin.json(`/api/pages/${id}`)).svg));
      await g.withPage(await fresh(), async (owner) => {
        await owner.setViewportSize({ width, height });
        await open(owner, id);
        await owner.getByRole('button', { name: 'Reset zoom', exact: true }).click();
        await owner.getByRole('button', { name: 'Zoom in', exact: true }).click();
        await check(owner.getByRole('button', { name: 'Reset zoom', exact: true })).toHaveText('110%');
        const canvas = owner.getByLabel('Board preview', { exact: true });
        await canvas.hover();
        await owner.mouse.wheel(100, 80);
        await owner.getByRole('button', { name: 'Fit to screen', exact: true }).click();
        await owner.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        const initial = await pixels(owner);
        await g.withPage(peer, async (other) => {
          await open(other, id);
          const box = await other.getByLabel('Board preview', { exact: true }).boundingBox();
          assert.ok(box);
          await other.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await check.poll(() => pixels(owner)).not.toBe(initial);
          assert.deepEqual(decoded(z.string().parse((await g.admin.json(`/api/pages/${id}`)).svg)), before);
          await g.browser.shot(owner, `native-camera-presence-${label}`);
        });
        await check.poll(() => pixels(owner)).toBe(initial);
      });
    });
  }

  g.test('A5', 'BRD-064/180 an expired real session suppresses a PNG encoding completion held across withdrawal', async () => {
    const id = await create('Board held export');
    await g.withPage(await fresh(), async (page) => {
      await page.addInitScript(() => {
        const encode = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
          encode.call(
            this,
            (blob) => {
              Object.defineProperty(window, '__finishNativeBoardPng', { configurable: true, value: () => callback(blob) });
            },
            ...args,
          );
        };
      });
      await open(page, id);
      const downloads: string[] = [];
      page.on('download', (download) => downloads.push(download.suggestedFilename()));
      await page.getByRole('button', { name: 'Download PNG', exact: true }).click();
      await check.poll(() => page.evaluate(() => typeof Reflect.get(window, '__finishNativeBoardPng'))).toBe('function');
      const reply = await page.request.post(g.browser.url('/api/auth/sign-out'), { data: {}, headers: { Origin: g.stack.base } });
      assert.equal(reply.status(), 200);
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await check(signInScreen(page)).toBeVisible();
      await page.evaluate(async () => {
        const finish: unknown = Reflect.get(window, '__finishNativeBoardPng');

        if (typeof finish !== 'function') throw new Error('PNG callback prerequisite');
        finish();
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      });
      assert.deepEqual(downloads, []);
      await check(page.getByLabel('Board preview', { exact: true })).toHaveCount(0);
      await g.browser.shot(page, 'native-export-after-session-withdrawal');
    });
  });
}
