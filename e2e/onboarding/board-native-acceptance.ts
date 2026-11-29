import assert from 'node:assert/strict';
import { deflateSync, inflateSync } from 'node:zlib';
import { expect as check, type Page } from '@playwright/test';
import { z } from 'zod';
import { Actor, createSpace } from './api.ts';
import { Gate } from './gate.ts';
import { save } from '../theme/evidence.ts';
import { followDocumentLink } from './root-observation.ts';
import { signInScreen } from './sign-in.ts';

const elementSchema = z.object({
  id: z.string(),
  type: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  isDeleted: z.boolean().optional(),
});

function svg(elements: object[] = []) {
  const scene = { type: 'excalidraw', version: 2, source: 'acceptance', elements, files: {}, appState: { viewBackgroundColor: '#ffffff' } };
  const encoded = deflateSync(Buffer.from(JSON.stringify(scene))).toString('latin1');
  const payload = Buffer.from(JSON.stringify({ version: '1', encoding: 'bstring', compressed: true, encoded }), 'latin1').toString('base64');

  return `<svg xmlns="http://www.w3.org/2000/svg"><metadata><!-- payload-start -->${payload}<!-- payload-end --></metadata></svg>`;
}

async function stored(actor: Actor, id: string) {
  const source = z.string().parse((await actor.json(`/api/pages/${id}`)).svg);
  const payload = /<!-- payload-start -->([\s\S]+?)<!-- payload-end -->/.exec(source)?.[1];
  assert.ok(payload, 'server board scene payload');

  const wrapper = z
    .object({ encoded: z.string(), compressed: z.literal(true), encoding: z.literal('bstring') })
    .parse(JSON.parse(Buffer.from(payload, 'base64').toString('latin1')));

  return z
    .object({ elements: z.array(elementSchema) })
    .parse(JSON.parse(inflateSync(Buffer.from(wrapper.encoded, 'latin1')).toString()))
    .elements.filter((e) => !e.isDeleted);
}

async function draw(page: Page, tool = 'Rectangle') {
  const choice = page.getByRole('button', { name: tool, exact: true });
  await choice.click();
  await check(choice).toHaveAttribute('aria-pressed', 'true');
  const canvas = page.getByLabel('Board preview', { exact: true });
  const box = await canvas.boundingBox();
  assert.ok(box && box.width > 200 && box.height > 200, 'measured native canvas');
  await page.mouse.move(box.x + 80, box.y + 80);
  await page.mouse.down();
  await page.mouse.move(box.x + 180, box.y + 160, { steps: 6 });
  await page.mouse.up();
}

export function nativeBoardAcceptance(g: Gate) {
  let space: string;
  let viewer: Actor;
  const route = (id: string) => `/s/${space}/p/${id}/native-board`;

  const create = async (label: string) => {
    const id = z.string().parse((await g.admin.json('/api/pages', 'POST', { parent: space, title: label, kind: 'board' })).id);
    await g.admin.json(`/api/pages/${id}`, 'PUT', { svg: svg() });

    return id;
  };

  const fresh = async () => {
    const r = await g.http.signIn(g.admin.email);
    assert.equal(r.status, 200);

    return new Actor(g.http, g.http.cookieOf(r.headers), g.admin.email, g.admin.id);
  };

  const open = async (page: Page, id: string) => {
    await g.browser.goto(page, route(id));
    await check(page.getByLabel('Board preview', { exact: true })).toBeVisible();
  };

  g.phase('Foldkit native board acceptance', async () => {
    await g.fresh('foldkit-native-board');
    g.admin = await g.http.firstAdmin();
    space = await createSpace(g.admin, 'Native board workspace');
    viewer = await g.inviteUser('board.viewer@example.com', [{ node: space, role: 'viewer' }]);
  });

  for (const [label, width, height] of [
    ['desktop', 1440, 900],
    ['iPad-width', 1024, 768],
  ] as const) {
    g.test('A5', `BRD-163/164/234/235/264 native pointer edit, undo, redo and server reload ${label}`, async () => {
      const id = await create(`Native shape ${label}`);
      await g.withPage(await fresh(), async (page) => {
        await page.setViewportSize({ width, height });
        let rooms = 0;
        let events = 0;
        page.on('websocket', (socket) => {
          const path = new URL(socket.url()).pathname;

          if (path === `/collab/${id}`) rooms++;

          if (path === '/events') events++;
        });
        await open(page, id);
        await check(page.locator('.excalidraw')).toHaveCount(0);
        await check(page.getByRole('toolbar', { name: 'Board tools' })).toHaveCount(0);
        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        await draw(page, 'Diamond');
        await check
          .poll(async () => (await stored(g.admin, id)).map((e) => ({ type: e.type, width: e.width, height: e.height })), { timeout: 15000 })
          .toEqual([{ type: 'diamond', width: 100, height: 80 }]);
        const before = await stored(g.admin, id);
        await page.getByRole('toolbar', { name: 'Board tools' }).getByRole('button', { name: 'Undo', exact: true }).click();
        await check.poll(async () => (await stored(g.admin, id)).length, { timeout: 15000 }).toBe(0);
        await page.getByRole('toolbar', { name: 'Board tools' }).getByRole('button', { name: 'Redo', exact: true }).click();
        await check.poll(() => stored(g.admin, id), { timeout: 15000 }).toEqual(before);
        assert.equal(rooms, 1);
        assert.equal(events, 1);
        await g.browser.shot(page, `native-board-edit-${label}`);
        await page.reload();
        await check(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
        assert.deepEqual(await stored(g.admin, id), before);

        const pixels = await page.getByLabel('Board preview', { exact: true }).evaluate((canvas) => {
          if (!(canvas instanceof HTMLCanvasElement)) throw new Error('native canvas prerequisite');
          const c = canvas.getContext('2d');

          if (!c) throw new Error('2d context prerequisite');
          const bytes = c.getImageData(0, 0, canvas.width, canvas.height).data;
          let dark = 0;

          for (let n = 0; n < bytes.length; n += 4) if (bytes[n + 3] && bytes[n] < 200 && bytes[n + 1] < 200 && bytes[n + 2] < 200) dark++;

          return dark;
        });

        assert.ok(pixels > 30, 'reopened board draws the stored shape');
        save(g.c.folder, `native-board-${label}.json`, { width, height, before, roomsBeforeReload: rooms - 1, darkPixels: pixels });
      });
    });
    g.test('A5', `BRD-258 native viewer cannot expose edit tools or write by pointer ${label}`, async () => {
      const id = await create(`Native viewer ${label}`);
      const before = await stored(g.admin, id);
      await g.withPage(viewer, async (page) => {
        await page.setViewportSize({ width, height });
        await open(page, id);
        await check(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
        await check(page.getByRole('toolbar', { name: 'Board tools' })).toHaveCount(0);
        const box = await page.getByLabel('Board preview', { exact: true }).boundingBox();
        assert.ok(box);
        await page.mouse.move(box.x + 40, box.y + 40);
        await page.mouse.down();
        await page.mouse.move(box.x + 150, box.y + 150);
        await page.mouse.up();
        await page.keyboard.press('ControlOrMeta+z');
        assert.deepEqual(await stored(g.admin, id), before);
        await g.browser.shot(page, `native-board-viewer-${label}`);
      });
    });
    g.test('A5', `BRD-236 native route departure and expired session withdraw active gestures ${label}`, async () => {
      const id = await create(`Native withdrawal ${label}`);
      await g.withPage(await fresh(), async (page) => {
        await page.setViewportSize({ width, height });
        let closed = 0;
        page.on('websocket', (socket) => {
          if (new URL(socket.url()).pathname === `/collab/${id}`) socket.on('close', () => closed++);
        });
        await open(page, id);
        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        await page.getByRole('button', { name: 'Ellipse', exact: true }).click();
        const canvas = await page.getByLabel('Board preview', { exact: true }).elementHandle();
        assert.ok(canvas);
        const box = await canvas.boundingBox();
        assert.ok(box);
        await page.mouse.move(box.x + 30, box.y + 30);
        await page.mouse.down();
        await (
          await followDocumentLink(page, `/s/${space}`)
        ).evaluate((el) => {
          if (!(el instanceof HTMLAnchorElement)) throw new Error('link prerequisite');
          el.click();
        });
        await check(page.getByLabel('Board preview', { exact: true })).toHaveCount(0);
        await page.mouse.up();
        await check.poll(() => closed).toBe(1);
        assert.equal(await canvas.evaluate((el) => el.isConnected), false);
        assert.deepEqual(await stored(g.admin, id), []);
        await open(page, id);
        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        const reply = await page.request.post(g.browser.url('/api/auth/sign-out'), { data: {}, headers: { Origin: g.stack.base } });
        assert.equal(reply.status(), 200);
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await check(signInScreen(page)).toBeVisible();
        await check(page.getByLabel('Board preview', { exact: true })).toHaveCount(0);
        await check.poll(() => closed).toBe(2);
        assert.deepEqual(await stored(g.admin, id), []);
        await g.browser.shot(page, `native-board-withdrawn-${label}`);
      });
    });
  }

  g.test('A5', 'BRD-232/239/247 native Undo keeps a real peer move and announces the skipped creation', async () => {
    const id = await create('Native peer conflict');
    await g.withPage(await fresh(), async (owner) => {
      await open(owner, id);
      await owner.getByRole('button', { name: 'Edit', exact: true }).click();
      await draw(owner);
      await check.poll(async () => (await stored(g.admin, id)).length, { timeout: 15000 }).toBe(1);
      const original = (await stored(g.admin, id))[0];
      await g.withPage(await fresh(), async (peer) => {
        await open(peer, id);
        await peer.getByRole('button', { name: 'Edit', exact: true }).click();
        const box = await peer.getByLabel('Board preview', { exact: true }).boundingBox();
        assert.ok(box);
        await peer.mouse.move(box.x + box.width / 2 - 50, box.y + box.height / 2);
        await peer.mouse.down();
        await peer.mouse.move(box.x + box.width / 2 - 20, box.y + box.height / 2 + 20, { steps: 6 });
        await peer.mouse.up();
        await check.poll(async () => (await stored(g.admin, id))[0]?.x, { timeout: 15000 }).toBe(original.x + 30);
        const changed = await stored(g.admin, id);
        await owner.getByRole('toolbar', { name: 'Board tools' }).getByRole('button', { name: 'Undo', exact: true }).click();
        const notice = owner.getByText('Some elements were not restored because someone else changed them.', { exact: true });
        await check(notice).toBeVisible();
        await check(notice).toHaveAttribute('aria-live', 'polite');
        assert.deepEqual(await stored(g.admin, id), changed);
        await g.browser.shot(owner, 'native-board-peer-undo-skipped');
        save(g.c.folder, 'native-board-peer-undo-skipped.json', { original, changed });
      });
    });
  });
}
