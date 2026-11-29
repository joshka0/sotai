import { createServer } from 'vite';

const target = `http://127.0.0.1:${process.env.MALLEABLE_API_PORT}`;

const server = await createServer({
  configFile: 'web/vite.config.ts',
  server: {
    host: '127.0.0.1', port: Number(process.env.MALLEABLE_WEB_PORT), strictPort: true, hmr: false,
    proxy: Object.fromEntries(['/api', '/files', '/theme.css', '/theme-assets/', '/collab', '/events'].map(prefix => [prefix, { target, ws: true }])),
  },
});

await server.listen();
