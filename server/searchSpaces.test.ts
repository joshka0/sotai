/**
 * Search: a search without a space reads every space the caller can read and no other (failure list A1-A7, S14).
 * Real PostgreSQL, the real HTTP routes and the MCP tools: run it in a gate that has a database
 * (`npx vitest run server/searchSpaces.test.ts`).
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import type { SearchHit, User } from '../shared/contracts.js';
import { sessionCookieFor } from './auth/testSessions.js';
import { actorFor } from './authorization/identity.js';
import * as resources from './authorization/resources.js';
import { buildSotaiMcpServer, type McpActor } from './mcp.js';
import { searchPages, searchPublicSpace } from './search.js';
import { useSearchWorld } from './searchPrefix.fixture.js';
import * as storage from './fixture.js';

describe('search: every readable space (real PG)', () => {
  const w = useSearchWorld();

  describe('every readable space', () => {
    const get = async (user: User, url: string) => w.app.inject({ method: 'GET', url, headers: { cookie: await sessionCookieFor(user.id) } });
    const hitsOf = async (user: User, q: string, extra = ''): Promise<SearchHit[]> => (await get(user, `/api/search?q=${encodeURIComponent(q)}${extra}`)).json<{ hits: SearchHit[] }>().hits;

    it('A1/A4: a search without a space returns hits from every space the caller can read and from none they cannot, restricted pages included', async () => {
      const hits = await hitsOf(w.owner, 'karp');
      const spaces = new Set(hits.map((hit) => hit.space));
      expect(spaces).toEqual(new Set([w.spaceA, w.spaceB]));
      expect(hits.map((hit) => hit.title)).not.toContain('Karpenter confidential'); // space C: the owner has no role there
    });

    it('A4: asking for a space the caller cannot read is refused as before, and an anonymous caller gets 401', async () => {
      expect([403, 404]).toContain((await get(w.owner, `/api/search?q=karp&space=${w.spaceC}`)).statusCode);
      expect((await w.app.inject({ method: 'GET', url: '/api/search?q=karp', headers: { cookie: 'x=y' } })).statusCode).toBe(401);
    });

    it('A2: a person with a grant on one page of a space and no role in it finds that page and no other page of that space', async () => {
      const hits = await hitsOf(w.grantee, 'karp');
      expect(hits.map((hit) => hit.title)).toEqual(['Karpenter shared page']);
      expect(hits[0].space).toBe(w.spaceC);
    });

    it('A3: instance admins see .agent pages; a plain reader does not; the assistant (grantedOnly) sees only pages it is granted', async () => {
      const asAdmin = await searchPages('karp', { userId: w.instanceAdmin.id, isInstanceAdmin: true, space: w.spaceA });
      expect(asAdmin.map((hit) => hit.path)).toContain('.agent/rules.md');
      const asReader = await searchPages('karp', { userId: w.editor.id, isInstanceAdmin: false, space: w.spaceA });
      expect(asReader.map((hit) => hit.path)).toContain('karpenter.md');
      expect(asReader.map((hit) => hit.path)).not.toContain('.agent/rules.md');
      expect(asReader.map((hit) => hit.path)).not.toContain('secret.md'); // restricted to its admins
      const asAssistant = await searchPages('karp', { userId: w.grantee.id, grantedOnly: true });
      expect(asAssistant.every((hit) => hit.space === w.spaceC)).toBe(true);
    });

    it('A5: a deleted page and a deleted space never appear', async () => {
      const probe = await storage.createPage({ space: w.spaceB, parentPath: '', title: 'Karpenter doomed page', kind: 'doc' });
      expect((await hitsOf(w.owner, 'doomed')).map((hit) => hit.id)).toContain(probe.id);
      await resources.remove(await actorFor(w.owner), probe.id, w.owner);
      expect((await hitsOf(w.owner, 'doomed')).map((hit) => hit.id)).not.toContain(probe.id);

      const doomed = (await storage.createSpace(`Doomed Karp Space ${Date.now()}`, w.owner.id)).slug;
      await storage.setMembership(doomed, w.owner.id, 'admin');
      expect((await hitsOf(w.owner, 'doomed')).some((hit) => hit.space === doomed)).toBe(true);
      await resources.remove(await actorFor(w.owner), doomed, w.owner);
      expect((await hitsOf(w.owner, 'doomed')).some((hit) => hit.space === doomed)).toBe(false);
    });

    it('A6: the limit applies across spaces and the hits come in rank order, so a page of results is the head of the full list', async () => {
      const all = (await hitsOf(w.owner, 'karp', '&limit=100')).map((hit) => hit.id);
      expect(all.length).toBeGreaterThan(3);
      expect((await hitsOf(w.owner, 'karp', '&limit=3')).map((hit) => hit.id)).toEqual(all.slice(0, 3));
    });

    it('A7: the MCP search tools without a space read every space the token may read, and no other', async () => {
      const actor: McpActor = { user: w.owner, scopes: ['read'], tokenId: 'search-prefix' };
      const server = buildSotaiMcpServer(actor);
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: 'test', version: '1.0.0' });
      await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

      try {
        const result = await client.callTool({ name: 'sotai_search_pages', arguments: { query: 'karp' } });
        const hits = (result.structuredContent as { hits: SearchHit[] }).hits;
        expect(new Set(hits.map((hit) => hit.space))).toEqual(new Set([w.spaceA, w.spaceB]));
        const prefixed = await client.callTool({ name: 'sotai_search_pages', arguments: { query: 'karpenter in', space: w.spaceB } });
        expect((prefixed.structuredContent as { hits: SearchHit[] }).hits.map((hit) => hit.path)).toEqual(['b-karp.md']);
      } finally {
        await client.close();
      }
    });

    it('S14: the public site gets the same matching and the same access rule: no restricted, .agent or template page', async () => {
      await storage.setSpaceVisibility(w.spaceA, 'public');

      try {
        const found = (await searchPublicSpace('karp', w.spaceA)).map((hit) => hit.path);
        expect(found).toEqual(expect.arrayContaining(['karpenter.md', 'only-karpenter.md']));

        for (const hidden of ['secret.md', '.agent/rules.md', '_templates/karp.md']) expect(found, hidden).not.toContain(hidden);
        expect((await searchPublicSpace('kapenter', w.spaceA)).map((hit) => hit.path)).toContain('karpenter.md');
      } finally {
        await storage.setSpaceVisibility(w.spaceA, 'private');
      }
    });
  });
});
