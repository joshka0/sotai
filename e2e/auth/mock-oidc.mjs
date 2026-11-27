import http from 'node:http';
import { generateKeyPairSync, randomUUID, sign, createHash } from 'node:crypto';

// Local OIDC provider. Faults affect only the ID token. The same authorize,
// code exchange, JWKS, and userinfo paths run for valid and invalid tokens.
const issuer = 'http://127.0.0.1:8088';

const primary = generateKeyPairSync('rsa', { modulusLength: 2048 });

const wrong = generateKeyPairSync('rsa', { modulusLength: 2048 });

const jwk = { ...primary.publicKey.export({ format: 'jwk' }), kid: 'gate-key', alg: 'RS256', use: 'sig' };

let identity = { email: 'sso@example.com', tenant: 'gate-tenant', mode: 'valid' };

let stats = { authorizationRequests: 0, tokenRequests: 0, mode: 'valid' };

const codes = new Map();

const accessTokens = new Map();

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function jwt(claims, key) {
  const input = `${encode({ alg: 'RS256', typ: 'JWT', kid: jwk.kid })}.${encode(claims)}`;

  return `${input}.${sign('RSA-SHA256', Buffer.from(input), key).toString('base64url')}`;
}

const modes = ['valid', 'signature', 'issuer', 'audience', 'nonce', 'expiry'];

// `oid` is the Entra object id. It is opt-in: only a /control body that carries
// `oid` puts it into the tokens. A body without it keeps the claims unchanged.
const objectId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function user(info) {
  return {
    sub: `${info.tenant}:${info.email}`,
    email: info.email,
    email_verified: true,
    name: 'OIDC Gate User',
    preferred_username: info.email,
    tid: info.tenant,
    ...(info.oid === undefined ? {} : { oid: info.oid }),
  };
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, issuer);

    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };

    let raw = '';

    for await (const part of req) raw += part;

    if (url.pathname === '/control' && req.method === 'POST') {
      try {
        const next = JSON.parse(raw);

        if (
          !modes.includes(next.mode) ||
          !['gate-tenant', 'other-tenant'].includes(next.tenant) ||
          !next.email?.endsWith('@example.com') ||
          (next.oid !== undefined && !objectId.test(next.oid))
        )
          return json(400, { error: 'invalid_fixture' });
        identity = next;
        stats = { authorizationRequests: 0, tokenRequests: 0, mode: next.mode };

        return json(200, { ok: true });
      } catch {
        return json(400, { error: 'invalid_json' });
      }
    }

    if (url.pathname === '/stats') return json(200, stats);

    if (url.pathname === '/.well-known/openid-configuration')
      return json(200, {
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

    if (url.pathname === '/jwks') return json(200, { keys: [jwk] });

    if (url.pathname === '/authorize') {
      const q = url.searchParams;

      if (q.get('client_id') !== 'gate-client' || q.get('response_type') !== 'code') return json(400, { error: 'invalid_client' });
      const redirect = new URL(q.get('redirect_uri'));

      if (redirect.origin !== 'http://127.0.0.1:4880' || !redirect.pathname.startsWith('/api/auth/')) return json(400, { error: 'invalid_redirect' });
      const code = randomUUID();
      codes.set(code, { ...identity, nonce: q.get('nonce'), redirect: redirect.href, challenge: q.get('code_challenge') });
      stats.authorizationRequests++;
      redirect.searchParams.set('code', code);

      if (q.has('state')) redirect.searchParams.set('state', q.get('state'));
      res.writeHead(302, { location: redirect.href });

      return res.end();
    }

    if (url.pathname === '/token' && req.method === 'POST') {
      const q = new URLSearchParams(raw);
      const info = codes.get(q.get('code'));
      codes.delete(q.get('code'));

      if (!info || q.get('redirect_uri') !== info.redirect) return json(400, { error: 'invalid_grant' });
      const basic = req.headers.authorization?.startsWith('Basic ') ? Buffer.from(req.headers.authorization.slice(6), 'base64').toString().split(':') : [];

      if ((q.get('client_id') ?? basic[0]) !== 'gate-client' || (q.get('client_secret') ?? basic[1]) !== 'local-fixture-client-secret')
        return json(401, { error: 'invalid_client' });

      if (
        info.challenge &&
        createHash('sha256')
          .update(q.get('code_verifier') ?? '')
          .digest('base64url') !== info.challenge
      )
        return json(400, { error: 'invalid_grant' });
      const now = Math.floor(Date.now() / 1000);
      const claims = { ...user(info), iss: issuer, aud: 'gate-client', iat: now, exp: now + 300, nonce: info.nonce };

      if (info.mode === 'issuer') claims.iss = `${issuer}/wrong-issuer`;

      if (info.mode === 'audience') claims.aud = 'wrong-client';

      if (info.mode === 'nonce') claims.nonce = 'wrong-nonce';

      if (info.mode === 'expiry') {
        claims.iat = now - 7200;
        claims.exp = now - 3600;
      }

      stats.tokenRequests++;
      const access = randomUUID();
      accessTokens.set(access, user(info));

      return json(200, {
        token_type: 'Bearer',
        access_token: access,
        expires_in: 300,
        id_token: jwt(claims, info.mode === 'signature' ? wrong.privateKey : primary.privateKey),
      });
    }

    if (url.pathname === '/userinfo') {
      const info = accessTokens.get(req.headers.authorization?.replace(/^Bearer /, ''));

      return info ? json(200, info) : json(401, { error: 'invalid_token' });
    }

    return json(404, { error: 'not_found' });
  })
  .listen(8088, '0.0.0.0');
