import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { openuiFramePlugin } from '../../../web/vite-plugins/openuiFrame.ts';

const root = path.resolve(import.meta.dirname, '../../..');

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: path.join(root, 'node_modules/.vite-assistant-openui'),
  // React as in web/vite.config.ts, and the frame plugin the contract names, so the
  // real answerFrame.ts and AssistantMessageContent.tsx run unchanged.
  plugins: [react(), openuiFramePlugin()],
  // The same alias web/vite.config.ts defines.
  resolve: { alias: { '@shared': path.join(root, 'shared') } },
  server: { fs: { allow: [root] } },
  logLevel: 'warn',
});
