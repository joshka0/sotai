import path from 'node:path';
import { defineConfig } from 'vite';

const root = path.resolve(import.meta.dirname, '../../..');

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: path.join(root, 'node_modules/.vite-offline-open-blocked'),
  // The same alias web/vite.config.ts defines, so the real modules resolve.
  resolve: { alias: { '@shared': path.join(root, 'shared') } },
  server: { fs: { allow: [root] } },
  logLevel: 'warn',
});
