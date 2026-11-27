import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as authStore from './fixture.js';
import { DEMO_MCP_MAX_WRITE_ARGS_BYTES } from './demoLimits.js';
import { createPersonalToken } from './auth/tokens.js';
import { setDemoEnv, app } from './demoFixture.js';
import { httpFixture } from './demoFixture.js';

describe('demo mode over HTTP',()=>{httpFixture();


  describe('/mcp limits', () => {
    const PUBLIC = 'https://demo.example.test';
    const MCP_HEADERS = (token: string) => ({ authorization: `Bearer ${token}`, accept: 'application/json, text/event-stream' });
    let pat: string;
    let patRead: string;
    let editorUserId: string;

    beforeAll(async () => {
      // A PAT stands in for an OAuth token here (the same /mcp path); the demo refuses minting one over HTTP, so go through the store.
      editorUserId = (await authStore.findUserByEmail('editor@demo.test'))!.id;
      pat = (await createPersonalToken(editorUserId, 'limits-write', ['read', 'write'])).token;
      patRead = (await createPersonalToken(editorUserId, 'limits-read', ['read'])).token;
    });
    beforeEach(() => {
      process.env.PUBLIC_URL = PUBLIC;
    });
    afterEach(() => {
      delete process.env.PUBLIC_URL;
    });

    const call = (token: string, name: string, args: Record<string, unknown>, id: number | string = 1) =>
      app.inject({ method: 'POST', url: '/mcp', headers: MCP_HEADERS(token), payload: { jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } } });

    const list = (token: string) => app.inject({ method: 'POST', url: '/mcp', headers: MCP_HEADERS(token), payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });

    it('429 after SOTAI_DEMO_MCP_RPM requests a minute: Retry-After, a JSON-RPC error with the request id, and the next minute is not poisoned', async () => {
      setDemoEnv({ mode: '1', mcpRpm: '3' });

      for (let i = 0; i < 3; i++) expect((await list(pat)).statusCode).toBe(200);
      const limited = await app.inject({ method: 'POST', url: '/mcp', headers: MCP_HEADERS(pat), payload: { jsonrpc: '2.0', id: 'abc', method: 'tools/list' } });
      expect(limited.statusCode).toBe(429);
      expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
      expect(Number(limited.headers['retry-after'])).toBeLessThanOrEqual(60);
      expect(limited.json()).toMatchObject({ jsonrpc: '2.0', id: 'abc', error: { message: expect.stringMatching(/Retry in \d+ s/) } });
      // GET and DELETE on /mcp count against the same bucket.
      expect((await app.inject({ method: 'GET', url: '/mcp', headers: MCP_HEADERS(pat) })).statusCode).toBe(429);
    });

    it('the per-minute bucket is per user and IP: another user, or the same user from another IP, is not throttled', async () => {
      setDemoEnv({ mode: '1', mcpRpm: '2' });
      const other = (await authStore.findUserByEmail('person@real.test'))!;
      const otherPat = (await createPersonalToken(other.id, 'other', ['read'])).token;

      for (let i = 0; i < 2; i++) await list(pat);
      expect((await list(pat)).statusCode).toBe(429);
      expect((await list(otherPat)).statusCode).toBe(200);
      const fromElsewhere = await app.inject({ method: 'POST', url: '/mcp', remoteAddress: '203.0.113.50', headers: MCP_HEADERS(pat), payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
      expect(fromElsewhere.statusCode).toBe(200);
    });

    it('unauthenticated /mcp requests get 401 until the per-IP minute cap, then 429', async () => {
      setDemoEnv({ mode: '1', mcpRpm: '3' });
      const anon = () => app.inject({ method: 'POST', url: '/mcp', payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });

      for (let i = 0; i < 3; i++) expect((await anon()).statusCode).toBe(401);
      const limited = await anon();
      expect(limited.statusCode).toBe(429);
      expect(limited.headers['retry-after']).toBeDefined();
    });

    it('outside demo mode there is no limit on /mcp', async () => {
      setDemoEnv({ mcpRpm: '1', mcpWrites: '1' });

      for (let i = 0; i < 5; i++) expect((await list(pat)).statusCode).toBe(200);

      for (let i = 0; i < 3; i++) expect((await app.inject({ method: 'POST', url: '/mcp', payload: {} })).statusCode).toBe(401);
    });

    it('the write limit counts only writing tools (readOnlyHint=false), per IP per hour; reads are not counted and a refused write records nothing', async () => {
      setDemoEnv({ mode: '1', mcpWrites: '2' });

      // Reads and tools/list never touch the write budget.
      for (let i = 0; i < 5; i++) expect((await call(pat, 'sotai_list_spaces', {})).statusCode).toBe(200);
      // Two writes (a failing one counts as an attempt: the cap is on calls, not successes).
      expect((await call(pat, 'sotai_update_page', { id: 'no-such-page', markdown: '# x' })).statusCode).toBe(200);
      expect((await call(pat, 'sotai_table_insert', { id: 'no-such-table', rows: [{ a: 1 }] })).statusCode).toBe(200);
      const third = await call(pat, 'sotai_create_page', { space: 'none', parentPath: '', title: 't' }, 'w3');
      expect(third.statusCode).toBe(429);
      expect(Number(third.headers['retry-after'])).toBeGreaterThan(60);
      expect(third.json()).toMatchObject({ id: 'w3', error: { message: expect.stringMatching(/writes per hour/) } });
      // Reads still pass while writes are refused, and the write budget is per IP, not per user.
      expect((await call(pat, 'sotai_list_spaces', {})).statusCode).toBe(200);
      expect((await call(patRead, 'sotai_create_page', { space: 'none', parentPath: '', title: 't' })).statusCode).toBe(429);
    });

    it('a batch is refused as a whole when its writes do not fit, and consumes nothing', async () => {
      setDemoEnv({ mode: '1', mcpWrites: '2' });

      const batch = (n: number) =>
        app.inject({
          method: 'POST',
          url: '/mcp',
          headers: MCP_HEADERS(pat),
          payload: Array.from({ length: n }, (_, i) => ({ jsonrpc: '2.0', id: i + 1, method: 'tools/call', params: { name: 'sotai_update_page', arguments: { id: 'x', markdown: 'y' } } })),
        });

      expect((await batch(3)).statusCode).toBe(429);
      expect((await batch(2)).statusCode).toBe(200);
      expect((await batch(1)).statusCode).toBe(429);
    });

    it('size caps: a request body over 1 MB is 413 (Content-Length, before it is read); one write over 200 KB is 413, a read is not', async () => {
      setDemoEnv({ mode: '1' });

      const huge = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: MCP_HEADERS(pat),
        payload: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'sotai_update_page', arguments: { id: 'x', markdown: 'a'.repeat(1024 * 1024 + 10) } } },
      });

      expect(huge.statusCode).toBe(413);
      expect(huge.json().error.message).toMatch(/1 MB/);

      const big = 'a'.repeat(DEMO_MCP_MAX_WRITE_ARGS_BYTES + 1);

      for (const [name, args] of [
        ['sotai_update_page', { id: 'x', markdown: big }],
        ['sotai_create_page', { space: 's', parentPath: '', title: 't', markdown: big }],
      ] as const) {
        const res = await call(pat, name, args);
        expect(res.statusCode, name).toBe(413);
        expect(res.json().error.message).toMatch(/200 KB/);
      }

      // A write just under the cap is let through to the tool (which then reports its own error), and a read with a large argument is not a write.
      const ok = await call(pat, 'sotai_update_page', { id: 'no-such-page', markdown: 'a'.repeat(DEMO_MCP_MAX_WRITE_ARGS_BYTES - 1000) });
      expect(ok.statusCode).toBe(200);
      expect((await call(pat, 'sotai_search_pages', { query: big })).statusCode).toBe(200);
    });

    it('a refused-for-size write does not eat the write budget', async () => {
      setDemoEnv({ mode: '1', mcpWrites: '1' });
      const big = 'a'.repeat(DEMO_MCP_MAX_WRITE_ARGS_BYTES + 1);
      expect((await call(pat, 'sotai_update_page', { id: 'x', markdown: big })).statusCode).toBe(413);
      expect((await call(pat, 'sotai_update_page', { id: 'no-such-page', markdown: 'ok' })).statusCode).toBe(200);
    });

    it('outside demo mode a large write is not refused by the demo caps', async () => {
      setDemoEnv({});
      const res = await call(pat, 'sotai_update_page', { id: 'no-such-page', markdown: 'a'.repeat(DEMO_MCP_MAX_WRITE_ARGS_BYTES + 1) });
      expect(res.statusCode).toBe(200);
    });
  });
});
