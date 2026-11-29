import http from 'node:http';

const page = {
  id: '1001',
  title: 'Public report specimen',
  ancestors: [],
  version: { number: 1 },
  body: { export_view: { value: '<p>Public report content sentinel.</p>' }, storage: { value: '<p>Public report content sentinel.</p>' } },
};

http
  .createServer((request, response) => {
    response.setHeader('Content-Type', 'application/json');

    if (request.headers.authorization !== `Bearer ${process.env.SOURCE_TOKEN}`) {
      response.writeHead(401);
      response.end('{"message":"unauthorized"}');

      return;
    }

    const route = new URL(request.url, 'http://source:4871').pathname;

    if (route === '/wiki/rest/api/content/1001') {
      response.end(JSON.stringify(page));

      return;
    }

    if (['/wiki/rest/api/content/1001/child/page', '/wiki/rest/api/content/1001/child/attachment'].includes(route)) {
      response.end('{"results":[],"size":0}');

      return;
    }

    response.writeHead(404);
    response.end('{"message":"not found"}');
  })
  .listen(4871, '0.0.0.0');
