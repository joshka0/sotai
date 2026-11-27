import assert from 'node:assert/strict';
import { createHash, createPrivateKey, createPublicKey, hkdfSync } from 'node:crypto';
import { decodeJwt, decodeProtectedHeader, generateKeyPair, jwtVerify, SignJWT, type JWTPayload } from 'jose';
import { z } from 'zod';
import { AgentGate, object, until } from './gate.ts';
import { audience } from './fake.ts';

const seed = Buffer.from(hkdfSync('sha256', Buffer.from('bedrock-gate-local-authentication-fixture-only'), Buffer.alloc(0), 'sotai run grant ed25519 v1', 32));

export const key = createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]), format: 'der', type: 'pkcs8' });

export const publicKey = createPublicKey(key);

const rawPublic = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);

export const kid = createHash('sha256').update(rawPublic).digest('base64url');

export const sign = (claims: JWTPayload) => new SignJWT(claims).setProtectedHeader({ alg: 'EdDSA', kid }).sign(key);

export function grants(g: AgentGate) {
  g.test('G01', 'wrong signing key and non-EdDSA grants are 401 after a valid active control', async () => {
    const { cap } = await g.active();
    const claims = decodeJwt(cap.grant), other = await generateKeyPair('EdDSA');
    await g.refused(await new SignJWT(claims).setProtectedHeader({ alg: 'EdDSA', kid }).sign(other.privateKey));
    await g.refused(await new SignJWT(claims).setProtectedHeader({ alg: 'HS256', kid }).sign(seed));
  });
  g.test('G02', 'valid-key wrong audience and expired grants are 401', async () => {
    const { cap } = await g.active(); const claims = decodeJwt(cap.grant);
    const control = await sign(claims);
    assert.equal((await g.mcp(control, 'sotai_read_page', { id: g.page })).isError, false, 'independently signed active grant control');
    await g.refused(await sign({ ...claims, aud: ['urn:example:other-service', `${g.stack.base}/other`] }));
    await g.refused(await sign({ ...claims, aud: [audience] }));
    const grant = await g.mcp(control, 'sotai_read_page', { id: g.page }); assert.equal(grant.isError, false, 'control remains live after audience rejection');
    await g.refused(await sign({ ...claims, exp: Math.floor(Date.now() / 1000) - 600 }));
  });
  g.test('G03', 'stopped, finished and mismatched-user grants fail immediately', async () => {
    const stopped = await g.active();
    await g.refused(await sign({ ...decodeJwt(stopped.cap.grant), sub: g.owner.id }));
    await g.stop(stopped.run); await g.refused(stopped.cap.grant); await g.finish(stopped.run, 'stopped');
    const finished = await g.active(); g.agent.release(); await g.finish(finished.run); await g.refused(finished.cap.grant);
  });
  g.test('G04', 'Ask hides every annotated write and refuses forged sotai_update_page', async () => {
    const { cap } = await g.active();
    const token = z.string().parse((await g.http.json('/api/me/tokens', 'POST', { name: 'Write inventory', scopes: ['read', 'write'] }, g.admin)).token);
    const inventory = z.array(z.object({ name: z.string(), annotations: z.object({ readOnlyHint: z.boolean() }).passthrough() }).passthrough()).parse((await g.mcp(token)).tools);
    assert.ok(inventory.some(t => t.name === 'sotai_update_page' && !t.annotations.readOnlyHint), 'write inventory positive control');

    for (const builtin of ['read_skill', 'report_unanswered_question']) assert.ok(!inventory.some(t => t.name === builtin), `${builtin} is grant-only`);

    for (const t of inventory.filter(t => !t.annotations.readOnlyHint)) assert.ok(!cap.tools.some(o => o.name === t.name), `Ask exposes ${t.name}`);
    const before = await g.http.json(`/api/pages/${g.page}`, 'GET', undefined, g.member);
    assert.equal((await g.mcp(cap.grant, 'sotai_update_page', { id: g.page, markdown: 'FORBIDDEN_WRITE' })).isError, true);
    assert.deepEqual(await g.http.json(`/api/pages/${g.page}`, 'GET', undefined, g.member), before);
  });
  g.test('G05', 'public grant confines reads and hides history and properties', async () => {
    const pub = await g.site(); const index = g.agent.requests.length; g.agent.hold();
    const run = await g.publicStart(pub.slug); const cap = await g.capture(index);
    assert.equal(decodeJwt(cap.grant).space, pub.slug);
    assert.equal((await g.mcp(cap.grant, 'sotai_read_page', { id: pub.page })).isError, false, 'public grant read control');

    for (const name of ['sotai_page_history', 'sotai_page_at_sha', 'sotai_list_properties', 'sotai_update_page']) {
      assert.ok(!cap.tools.some(t => t.name === name), `${name} absent publicly`);
      assert.equal((await g.mcp(cap.grant, name, { id: pub.page, space: pub.slug, sha: '0'.repeat(40) })).isError, true);
    }

    for (const id of [pub.hidden, g.hiddenPage]) {
      const result = await g.mcp(cap.grant, 'sotai_read_page', { id }); assert.equal(result.isError, true);
      assert.doesNotMatch(JSON.stringify(result), /PUBLIC_HIDDEN|HIDDEN_PAGE_SENTINEL/);
    }

    const spaces = await g.mcp(cap.grant, 'sotai_list_spaces'); assert.doesNotMatch(JSON.stringify(spaces), new RegExp(g.hiddenSpace));
    await g.refused(await sign({ ...decodeJwt(cap.grant), space: g.hiddenSpace }));
    g.agent.release(); await g.publicFinish(pub.slug, run);
  });
  g.test('G06', 'valid grant authenticates neither REST nor a private collaboration socket', async () => {
    const { cap } = await g.active();

    for (const route of ['/api/spaces', `/api/pages/${g.restricted}`, '/api/admin/assistant/runtime']) {
      const absent = await g.http.call(route); const grant = await g.http.call(route, 'GET', undefined, { token: cap.grant });
      assert.equal(absent.status, 401); assert.equal(grant.status, absent.status); assert.equal(grant.text, absent.text);
      assert.equal((await g.http.call(route, 'GET', undefined, { token: cap.grant, cookie: g.admin.cookie })).status, 401, 'grant cannot gain cookie authority');
    }

    assert.equal(await g.socket(undefined, g.admin.cookie), 101, 'session socket positive control');
    assert.equal(await g.socket(cap.grant), 401);
    assert.equal(await g.socket(cap.grant, g.admin.cookie), 401, 'socket does not replace bearer with cookie');
  });
  g.test('G07', 'disable the grant owner during a run; next MCP call is refused and run errors', async () => {
    const name = `disabled-${Date.now()}`; const user = await g.http.invite(g.admin, name);
    await g.http.json(`/api/nodes/${g.space}/grants/user/${user.id}`, 'PUT', { role: 'viewer' }, g.admin);
    const { run, cap } = await g.active({}, user);
    await g.http.json(`/api/users/${user.id}`, 'PATCH', { disabled: true }, g.admin);
    await g.refused(cap.grant);
    await until(() => cap.closed, 'disabled owner closes service request');
    await g.http.json(`/api/users/${user.id}`, 'PATCH', { disabled: false }, g.admin);
    // Disabling a user ends their sessions, so observe the run with a new session.
    const again = await g.http.actor('/api/auth/sign-in/email', { email: `${name}@example.com`, password: 'Bedrock-gate-invented-4829!' });
    assert.equal(again.id, user.id);
    const sub = await g.finish({ ...run, actor: again }, 'error'); assert.equal(sub.events.filter(e => e.type === 'error').length, 1);
  });
  g.test('G08', 'JWKS has the single derived current Ed25519 public key and validates the active grant', async () => {
    const response = await g.http.call('/.well-known/jwks.json'); assert.equal(response.status, 200);
    const keys = z.array(z.object({ kty: z.literal('OKP'), crv: z.literal('Ed25519'), x: z.string(), kid: z.string(), alg: z.literal('EdDSA').optional(), use: z.literal('sig').optional() }).passthrough()).parse(object(response.body).keys);

    for (const publicJwk of keys) for (const part of ['d', 'p', 'q', 'dp', 'dq', 'qi', 'k']) assert.ok(!(part in publicJwk), `private JWK field ${part}`);
    assert.equal(keys.length, 1); assert.equal(keys[0].kid, kid); assert.equal(keys[0].x, rawPublic.toString('base64url'));
    const { cap, run } = await g.active();
    assert.equal(decodeProtectedHeader(cap.grant).kid, kid);
    const verified = await jwtVerify(cap.grant, publicKey, { issuer: g.stack.base, audience: `${g.stack.base}/mcp`, algorithms: ['EdDSA'] });
    assert.deepEqual(z.array(z.string()).parse(verified.payload.aud).sort(), [audience, `${g.stack.base}/mcp`].sort());
    assert.equal(verified.payload.sub, g.member.id); assert.equal(verified.payload.run, run.runId); assert.equal(verified.payload.scp, 'read');
    assert.ok(!('space' in verified.payload)); assert.ok(z.number().parse(verified.payload.exp) > Date.now() / 1000);
  });
}
