/**
 * Round 24 tests. The converter is a pure function, so the bulk of this file
 * runs offline against a SYNTHETIC whiteboard document written here — one
 * that deliberately contains every node type the prototype handles
 * (sticky / shape / text / connector+association / pathLabel / section /
 * smartLink / stamp), plus the two shapes that caused real bugs: a section
 * with ZEROED `geometry` whose real box lives in `legacyGeometry`, and a
 * connector whose endpoints must be recomputed from its anchors rather than
 * taken from the stale start/end in the export.
 *
 * No real board data lives in this repo: the real exports are not published
 * company content. The port itself was validated against them out-of-tree
 * (the produced scene is element-for-element identical to the Python
 * prototype's, same order, same appState) — what is pinned HERE is behaviour,
 * not one company's board.
 */
import { expect, it } from "vitest";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import { deleteTestSpace } from "../db/testSchema.js";
import * as storage from "../fixture.js";
import * as authStore from "../fixture.js";
import { decodeScenePayload, extractScenePayload } from "../confluenceWhiteboard.js";
import { getJob, resolveOrCreateTargetSpace, startImportJob } from "../confluenceImport.js";
import { startMockWhiteboardSite } from './common2.js';
import { makeDoc } from './common1.js';
import { pollUntil } from './fixture5.js';
import { sessionCaller } from '../confluenceImportCases/caller.js';




export function cases5_0():void {


  it('a whiteboard URL lands as a kind=board .excalidraw.svg page, and re-importing reuses the same page id', async () => {
    const user = await authStore.createUser({ email: `wb-e2e-${Date.now()}@sotai-test.local`, name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
    const mock = await startMockWhiteboardSite('42', 'Where do tasks go?', makeDoc());
    let slug: string | undefined;

    try {
      const resolved = await resolveOrCreateTargetSpace(`Whiteboard Import ${Date.now()}`, user.id);
      slug = resolved.slug;

      const source = {
        pageUrl: `${mock.base}/wiki/spaces/DOCS/whiteboard/42`,
        auth: { kind: 'basic' as const, token: 'mock-token', email: 'someone@example.com' },
        targetPath: '',
        includeChildren: true,
        targetSpace: resolved.slug,
      };

      const job = await startImportJob(source, sessionCaller(user), { name: user.name, email: user.email });
      await pollUntil(async () => (await getJob(job.id))?.status === 'done' || (await getJob(job.id))?.status === 'error');
      expect((await getJob(job.id))?.error).toBeNull();
      expect((await getJob(job.id))?.total).toBe(1);
      expect((await getJob(job.id))?.done).toBe(1);
      // pending contract additions -- see the round-24 report
      expect(((await getJob(job.id)) as unknown as { boards: number }).boards).toBe(1);
      expect(((await getJob(job.id)) as unknown as { warnings: string[] }).warnings.join(' ')).toContain('unicorn-xyz');

      const boards = (await storage.listEntries(resolved.slug)).filter((e) => e.kind === 'board');
      expect(boards.length).toBe(1);
      const board = boards[0];
      // translit-slug filename, same naming scheme every other Sotai board uses
      expect(board.relPath).toBe('where-do-tasks-go.excalidraw.svg');

      const svg = await storage.readBoardSvg(board.id);
      expect(svg.startsWith(`<!-- sotai-id: ${board.id} -->`)).toBe(true); // the id we chose, not a fresh one minted by the scan
      const scene = decodeScenePayload(extractScenePayload(svg)!);
      expect(scene.elements.some((e) => e.id === 'sticky-1')).toBe(true);

      // Re-import the same board: the path is already indexed, so the id must
      // be REUSED -- a fresh ulid here is a unique-constraint violation on the
      // next scan, exactly the bug the page importer already guards against.
      const job2 = await startImportJob(source, sessionCaller(user), { name: user.name, email: user.email });
      await pollUntil(async () => (await getJob(job2.id))?.status === 'done' || (await getJob(job2.id))?.status === 'error');
      expect((await getJob(job2.id))?.error).toBeNull();
      const boardsAfter = (await storage.listEntries(resolved.slug)).filter((e) => e.kind === 'board');
      expect(boardsAfter.length).toBe(1);
      expect(boardsAfter[0].id).toBe(board.id);
    } finally {
      await new Promise((r) => mock.server.close(r));

      if (slug) await deleteTestSpace(slug);
    }
  }, 40_000);


  it('honours targetPath, dropping the board next to the pages under that subdirectory', async () => {
    const user = await authStore.createUser({ email: `wb-path-${Date.now()}@sotai-test.local`, name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
    const mock = await startMockWhiteboardSite('7', 'Process diagram', { nodes: {}, edges: {} });
    let slug: string | undefined;

    try {
      const resolved = await resolveOrCreateTargetSpace(`Whiteboard Subdir ${Date.now()}`, user.id);
      slug = resolved.slug;

      const job = await startImportJob(
        {
          pageUrl: `${mock.base}/wiki/whiteboard/7`,
          auth: { kind: 'basic', token: 'mock-token', email: 'someone@example.com' },
          targetPath: 'docs/boards',
          includeChildren: true,
          targetSpace: resolved.slug,
        },
        sessionCaller(user),
        { name: user.name, email: user.email },
      );

      await pollUntil(async () => (await getJob(job.id))?.status === 'done' || (await getJob(job.id))?.status === 'error');
      expect((await getJob(job.id))?.error).toBeNull();
      const boards = (await storage.listEntries(resolved.slug)).filter((e) => e.kind === 'board');
      expect(boards.map((b) => b.relPath)).toEqual(['docs/boards/process-diagram.excalidraw.svg']);
    } finally {
      await new Promise((r) => mock.server.close(r));

      if (slug) await deleteTestSpace(slug);
    }
  }, 40_000);


  it('a failing board fetch fails the job with a readable message and never leaks the token', async () => {
    const user = await authStore.createUser({ email: `wb-fail-${Date.now()}@sotai-test.local`, name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);

    const server = http.createServer((_req, res) => {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ message: 'Current user not permitted to use Confluence' }));
    });

    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const { port } = server.address() as AddressInfo;
    let slug: string | undefined;

    try {
      const resolved = await resolveOrCreateTargetSpace(`Whiteboard Fail ${Date.now()}`, user.id);
      slug = resolved.slug;

      const job = await startImportJob(
        {
          pageUrl: `http://127.0.0.1:${port}/wiki/whiteboard/9`,
          auth: { kind: 'basic', token: 'super-secret-token', email: 'someone@example.com' },
          targetPath: '',
          includeChildren: true,
          targetSpace: resolved.slug,
        },
        sessionCaller(user),
        { name: user.name, email: user.email },
      );

      await pollUntil(async () => (await getJob(job.id))?.status === 'error');
      const error = (await getJob(job.id))?.error ?? '';
      expect(error).toContain('403');
      expect(error).not.toContain('super-secret-token');
    } finally {
      await new Promise((r) => server.close(r));

      if (slug) await deleteTestSpace(slug);
    }
  }, 40_000);
}
