import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { API, success, key } from './protocol.mjs';

const PASSWORD = 'Private-gate-password-7342!';

export async function session(api, response) {
  success(response, 'sign-in');

  const cookie = api.secret(
    response.headers
      .getSetCookie()
      .map((v) => v.split(';')[0])
      .join('; '),
  );

  assert.ok(cookie);
  const { user } = success(await api.http('/api/auth/state', 'GET', undefined, { cookie }));

  return { ...user, cookie };
}

export async function invite(api, admin, label) {
  const email = `${label}-${key().slice(0, 8)}@example.com`;
  const i = success(await api.http('/api/invites', 'POST', { email, grants: [] }, { cookie: admin.cookie }));
  const token = new URL(i.url, api.base).pathname.split('/').at(-1);
  api.secret(token);
  const actor = await session(api, await api.http(`/api/invite/${token}/accept`, 'POST', { email, name: label, password: PASSWORD }));
  success(await api.http(`/api/space-creators/user/${actor.id}`, 'PUT', {}, { cookie: admin.cookie }), 'space creator fixture grant');

  return actor;
}

export async function pat(api, actor, scopes = ['read', 'write']) {
  const p = success(await api.http('/api/me/tokens', 'POST', { name: 'Ingest MCP fixture', scopes }, { cookie: actor.cookie }));
  api.secret(p.token);

  return p;
}

export async function oauth(api, actor, clientId, scope = 'read write') {
  const metadata = success(await api.http('/.well-known/oauth-authorization-server'));

  if (!clientId)
    clientId = success(
      await api.http(metadata.registration_endpoint, 'POST', {
        client_name: 'Ingest MCP client',
        redirect_uris: [`${api.base}/gate-callback`],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
    ).client_id;
  const verifier = api.secret(randomBytes(32).toString('base64url'));
  const state = key();

  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${api.base}/gate-callback`,
    response_type: 'code',
    scope,
    resource: `${api.base}/mcp`,
    state,
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  });

  const auth = await api.http(`${metadata.authorization_endpoint}?${query}`, 'GET', undefined, { cookie: actor.cookie });
  const consentURL = auth.headers.get('location') ?? auth.body?.url;
  assert.ok(consentURL, 'OAuth consent redirect');

  const approved = await api.http(
    '/api/auth/oauth2/consent',
    'POST',
    { accept: true, oauth_query: new URL(consentURL, api.base).search.slice(1) },
    { cookie: actor.cookie },
  );

  const redirect = approved.headers.get('location') ?? approved.body?.redirect_uri ?? approved.body?.url;
  const callback = new URL(redirect, api.base);
  assert.equal(callback.searchParams.get('state'), state);
  const code = api.secret(callback.searchParams.get('code'));
  assert.ok(code);

  const issued = success(
    await api.http(
      metadata.token_endpoint,
      'POST',
      new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        code,
        code_verifier: verifier,
        redirect_uri: `${api.base}/gate-callback`,
        resource: `${api.base}/mcp`,
      }),
    ),
    'OAuth exchange',
  );

  api.secret(issued.access_token);
  api.secret(issued.refresh_token);

  return { clientId, endpoint: metadata.token_endpoint, access: issued.access_token, refresh: issued.refresh_token };
}

export async function refresh(api, credential) {
  const issued = success(
    await api.http(
      credential.endpoint,
      'POST',
      new URLSearchParams({ grant_type: 'refresh_token', client_id: credential.clientId, refresh_token: credential.refresh, resource: `${api.base}/mcp` }),
    ),
    'OAuth refresh',
  );

  api.secret(issued.access_token);

  if (issued.refresh_token) api.secret(issued.refresh_token);

  return { ...credential, access: issued.access_token, refresh: issued.refresh_token ?? credential.refresh };
}

export async function target(api, actor, assetMode = 'flat') {
  const s = success(await api.http('/api/spaces', 'POST', { name: `Transfer ${key().slice(0, 8)}` }, { cookie: actor.cookie }));

  if (assetMode === 'tree')
    success(await api.http(`/api/spaces/${s.slug}/asset-mode`, 'PUT', { assetMode: 'repo' }, { cookie: actor.cookie }), 'tree asset mode');
  const p = success(await api.http('/api/pages', 'POST', { parent: s.id, title: 'Transfer specimen' }, { cookie: actor.cookie }));
  success(await api.http(`/api/pages/${p.id}`, 'PUT', { markdown: '# Specimen\n\nOriginal body.\n' }, { cookie: actor.cookie }));

  return { space: s.id, slug: s.slug, page: p.id };
}

export async function setup(stack, folder) {
  const api = new API(stack, folder);

  const admin = await session(
    api,
    await api.http('/api/auth/sign-up/email', 'POST', { email: 'admin@example.com', name: 'Gate administrator', password: PASSWORD }),
  );

  const owner = await invite(api, admin, 'Owner');
  const outsider = await invite(api, admin, 'Visitor');
  const destination = await target(api, owner);
  const token = await pat(api, owner);
  const oauthToken = await oauth(api, owner);

  for (const bearer of [token.token, oauthToken.access]) {
    const init = success(
      await api.rpc(bearer, 'initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'ingest-mcp-gate', version: '1' } }),
      'MCP positive control',
    );

    assert.ok(init.result?.serverInfo, 'MCP initialization must reach the real server');
  }

  const tools = await api.tools(token.token);
  const names = tools.map((t) => t.name);
  stack.redactions = api.secrets;

  return { api, stack, folder, admin, owner, outsider, target: destination, token: token.token, tokenId: token.id, oauth: oauthToken, tools, names };
}

export async function fresh(ctx, kind = 'pat', mode = 'flat') {
  const actor = await invite(ctx.api, ctx.admin, `Case${key().slice(0, 6)}`);
  const credential = kind === 'oauth' ? await oauth(ctx.api, actor) : await pat(ctx.api, actor);
  const token = kind === 'oauth' ? credential.access : credential.token;

  return { actor, token, tokenId: credential.id, target: await target(ctx.api, actor, mode) };
}

export const literal = (value) => `'${String(value).replaceAll("'", "''")}'`;
