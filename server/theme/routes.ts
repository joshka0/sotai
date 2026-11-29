import { registerThemeOg } from './og.js';
import type { FastifyInstance } from 'fastify';
import { activeTheme } from './index.js';
import { themeCss } from './css.js';

export function registerThemeRoutes(app: FastifyInstance): void {
  const { theme, assets } = activeTheme();
  registerThemeOg(app);
  app.get('/api/theme', (_request, reply) => reply.header('Cache-Control', 'no-cache').send(theme));
  app.get('/theme.css', (_request, reply) => reply.header('Cache-Control', 'no-cache').type('text/css').send(themeCss(theme)));

  for (const asset of new Map(assets.map((item) => [item.url, item])).values()) {
    app.get(asset.url, (_request, reply) => reply
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .header('Content-Security-Policy', "default-src 'none'; sandbox")
      .header('X-Content-Type-Options', 'nosniff').type(asset.type).send(asset.bytes));
  }
}
