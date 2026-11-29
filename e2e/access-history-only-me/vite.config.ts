import { defineConfig, mergeConfig } from 'vite';
import app from '../../web/vite.config.ts';

// Keep this gate away from the development server and other acceptance gates.
export default mergeConfig(app, defineConfig({ server: { port: 4899, host: '127.0.0.1', strictPort: true, proxy: Object.fromEntries(['/api', '/theme.css', '/theme-assets/', '/files', '/oauth/', '/.well-known/', '/mcp', '^/a/'].map(key => [key, 'http://127.0.0.1:4898'])) } }));
