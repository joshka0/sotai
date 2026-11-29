// Local identity and Confluence fixtures, served in the gate process.
// The OIDC issuer follows e2e/auth/mock-oidc.mjs (valid tokens only). The
// Confluence server answers the REST paths the import job reads.

import http from 'node:http';
import { generateKeyPairSync, randomUUID, sign, createHash } from 'node:crypto';
import { once } from 'node:events';

export const OIDC = { client: 'gate-client', secret: 'local-fixture-client-secret', tenant: 'gate-tenant' };

async function listen(server: http.Server, port: number) {
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');

  return {
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

async function body(req: http.IncomingMessage) {
  let raw = '';

  for await (const part of req) raw += part;

  return raw;
}

function json(res: http.ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(value));
}

export async function startOidc(port: number, appOrigin: string) {
  const issuer = `http://127.0.0.1:${port}`;
  const key = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...key.publicKey.export({ format: 'jwk' }), kid: 'gate-key', alg: 'RS256', use: 'sig' };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

  const jwt = (claims: object) => {
    const input = `${encode({ alg: 'RS256', typ: 'JWT', kid: jwk.kid })}.${encode(claims)}`;

    return `${input}.${sign('RSA-SHA256', Buffer.from(input), key.privateKey).toString('base64url')}`;
  };

  const state = { email: '', name: '', tokenRequests: 0 };
  const codes = new Map<string, { email: string; name: string; nonce: string | null; redirect: string; challenge: string | null }>();
  const access = new Map<string, object>();

  const user = (email: string, name: string) => ({
    sub: `${OIDC.tenant}:${email}`,
    email,
    email_verified: true,
    name,
    preferred_username: email,
    tid: OIDC.tenant,
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', issuer);
    const raw = await body(req);

    if (url.pathname === '/.well-known/openid-configuration')
      return json(res, 200, {
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        userinfo_endpoint: `${issuer}/userinfo`,
        jwks_uri: `${issuer}/jwks`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        scopes_supported: ['openid', 'profile', 'email'],
        token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'],
        code_challenge_methods_supported: ['S256'],
      });

    if (url.pathname === '/jwks') return json(res, 200, { keys: [jwk] });

    if (url.pathname === '/authorize') {
      const q = url.searchParams;
      const redirect = new URL(q.get('redirect_uri') ?? 'about:blank');

      if (q.get('client_id') !== OIDC.client || redirect.origin !== appOrigin || !state.email) return json(res, 400, { error: 'invalid_request' });
      const code = randomUUID();
      codes.set(code, { email: state.email, name: state.name, nonce: q.get('nonce'), redirect: redirect.href, challenge: q.get('code_challenge') });
      redirect.searchParams.set('code', code);

      if (q.has('state')) redirect.searchParams.set('state', q.get('state')!);
      res.writeHead(302, { location: redirect.href });

      return res.end();
    }

    if (url.pathname === '/token' && req.method === 'POST') {
      const q = new URLSearchParams(raw);
      const info = codes.get(q.get('code') ?? '');
      codes.delete(q.get('code') ?? '');

      if (!info || q.get('redirect_uri') !== info.redirect) return json(res, 400, { error: 'invalid_grant' });
      const basic = req.headers.authorization?.startsWith('Basic ') ? Buffer.from(req.headers.authorization.slice(6), 'base64').toString().split(':') : [];

      if ((q.get('client_id') ?? basic[0]) !== OIDC.client || (q.get('client_secret') ?? basic[1]) !== OIDC.secret)
        return json(res, 401, { error: 'invalid_client' });

      if (
        info.challenge &&
        createHash('sha256')
          .update(q.get('code_verifier') ?? '')
          .digest('base64url') !== info.challenge
      )
        return json(res, 400, { error: 'invalid_grant' });
      const now = Math.floor(Date.now() / 1000);
      state.tokenRequests++;
      const token = randomUUID();
      access.set(token, user(info.email, info.name));

      return json(res, 200, {
        token_type: 'Bearer',
        access_token: token,
        expires_in: 300,
        id_token: jwt({ ...user(info.email, info.name), iss: issuer, aud: OIDC.client, iat: now, exp: now + 300, nonce: info.nonce }),
      });
    }

    if (url.pathname === '/userinfo') {
      const info = access.get(req.headers.authorization?.replace(/^Bearer /, '') ?? '');

      return info ? json(res, 200, info) : json(res, 401, { error: 'invalid_token' });
    }

    return json(res, 404, { error: 'not_found' });
  });

  const handle = await listen(server, port);

  return {
    ...handle,
    issuer,
    state,
    as(email: string, name: string) {
      state.email = email;
      state.name = name;
    },
  };
}

type MockPage = { title: string; children: string[]; status?: number };

// Three trees: a clean import, a partial one with a page that fails, and one whose root is refused.
export const CONFLUENCE_PAGES: Record<string, MockPage> = {
  1001: { title: 'Gate import root', children: ['1002', '1003'] },
  1002: { title: 'Gate import child', children: [] },
  1003: { title: 'Gate import second', children: [] },
  2001: { title: 'Gate partial root', children: ['2002', '2003'] },
  2002: { title: 'Gate partial fine', children: [] },
  2003: { title: 'Gate partial broken', children: [], status: 500 },
  3001: { title: 'Gate refused root', children: [], status: 401 },
};

export const CONFLUENCE_TOKEN = 'gate-confluence-fixture-token';

export async function startConfluence(port: number) {
  const base = `http://127.0.0.1:${port}`;
  const seen = { requests: 0, authorized: 0, paths: [] as string[] };
  const parentOf = (id: string) => Object.entries(CONFLUENCE_PAGES).find(([, page]) => page.children.includes(id))?.[0];

  const server = http.createServer(async (req, res) => {
    await body(req);
    const url = new URL(req.url ?? '/', base);
    seen.requests++;
    seen.paths.push(url.pathname);

    if (req.headers.authorization !== `Bearer ${CONFLUENCE_TOKEN}`) return json(res, 401, { message: 'unauthorized' });
    seen.authorized++;
    const match = /^\/wiki\/rest\/api\/content\/(\d+)(\/child\/(page|attachment))?$/.exec(url.pathname);
    const page = match ? CONFLUENCE_PAGES[match[1]] : undefined;

    if (!match || !page) return json(res, 404, { message: 'not found' });

    if (page.status === 401) return json(res, 401, { message: 'unauthorized' });

    if (match[3] === 'page')
      return json(res, 200, { results: page.children.map((id) => ({ id, title: CONFLUENCE_PAGES[id].title })), size: page.children.length });

    if (match[3] === 'attachment') return json(res, 200, { results: [], size: 0 });

    if (page.status) return json(res, page.status, { message: 'fixture failure' });
    const parent = parentOf(match[1]);
    const html = `<p>${page.title} body sentinel.</p>`;

    return json(res, 200, {
      id: match[1],
      title: page.title,
      ancestors: parent ? [{ id: parent }] : [],
      version: { number: 1 },
      body: { export_view: { value: html }, storage: { value: html } },
    });
  });

  const handle = await listen(server, port);

  return {
    ...handle,
    seen,
    url: (id: string) => `${base}/wiki/spaces/GATE/pages/${id}/${encodeURIComponent(CONFLUENCE_PAGES[id].title.replaceAll(' ', '+'))}`,
  };
}
