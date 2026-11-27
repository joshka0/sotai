import { createServer } from 'vite';

const target = `http://127.0.0.1:${process.env.FOLDKIT_TEST_API_PORT ?? '24870'}`;

const server = await createServer({
  configFile: 'web/vite.config.ts',
  plugins: [{ name: 'independent-acceptance-shell', configureServer(server) {
    server.middlewares.use('/test-shell', async (_request, response) => {
      response.setHeader('Content-Type', 'text/html');
      response.end(await server.transformIndexHtml('/test-shell', '<!doctype html><html lang="en"><body></body></html>'));
    });
  } }],
  server: { hmr: false, host: '127.0.0.1', port: Number(process.env.FOLDKIT_TEST_PORT ?? 24871), strictPort: true,
    proxy: Object.fromEntries(['/api', '/files', '/theme.css', '/theme-assets/', '/collab', '/events'].map(prefix => [prefix, { target, ws: true }])) },
});

await server.listen();
