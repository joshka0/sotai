import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { afterEach, describe, expect, it, vi } from 'vitest';

const renderer = vi.hoisted(() => vi.fn());

vi.mock('../export/pdf.js', () => ({ rasterizeSvg: renderer }));

vi.mock('./css.js', () => ({ printThemeCss: () => '' }));

import { registerThemeOg } from './og.js';

const apps: ReturnType<typeof Fastify>[] = [];

afterEach(async () => { await Promise.all(apps.splice(0).map(app => app.close())); renderer.mockReset(); });

async function app() {
  const server = Fastify(); apps.push(server); registerThemeOg(server);
  await server.register(fastifyStatic, { root: path.resolve('web/public') });

  return server;
}

describe('Open Graph render lifetime', () => {
  it.each(['reject', 'empty'] as const)('caches %s failure and serves a static PNG without another render', async failure => {
    if (failure === 'reject') renderer.mockRejectedValue(new Error('browser unavailable'));
    else renderer.mockResolvedValue(null);
    const server = await app();
    const first = await Promise.all([server.inject('/og/default.png'), server.inject('/og/default.png')]);
    const next = await server.inject('/og/default.png');

    for (const response of [...first, next]) {
      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('image/png');
      expect(response.rawPayload.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(response.rawPayload).toEqual(next.rawPayload);
    }

    expect(renderer).toHaveBeenCalledTimes(1);
  });
  it('keeps the demo image static and does not launch Chromium for it', async () => {
    renderer.mockResolvedValue(Buffer.from('generated'));
    const server = await app();
    const response = await server.inject('/og/og-demo.png');
    expect(response.rawPayload).toEqual(fs.readFileSync('web/public/og/og-demo.png'));
    expect(renderer).not.toHaveBeenCalled();
  });
});
