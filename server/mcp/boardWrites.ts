import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import * as storage from "../storage.js";
import * as collab from "../collab.js";
import { createPage as createAuthorizedPage } from "../authorization/resources.js";
import { actorFor as authorizationActor } from "../authorization/identity.js";
import { recordAudit } from "../audit.js";
import { decodeScenePayload, extractScenePayload, renderSceneSvg, selfcheckWhiteboardSvg, type ExcalidrawScene } from "../confluenceWhiteboard.js";
import { boardSketchSchema } from "../boardSketch.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { applyBoardOps, boardOpSchema, type BoardOp } from "../boardOps.js";
import { WRITE_ADDITIVE, WRITE_OVERWRITES } from './metadata.js';
import { boardSceneSummary, buildAndCheckBoardScene, excalidrawSceneInputSchema } from './boardScene.js';
import { errorResult, structuredResult } from './results.js';
import { checkAgentWriteAllowed, checkPageRole, checkSpaceRole } from './authorization.js';



export function registerBoardWrites(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_create_board',
    {
      outputSchema: outputSchemas.page,
      annotations: WRITE_ADDITIVE,
      title: 'Create a whiteboard (board) page',
      description:
        'Creates a new Excalidraw whiteboard page. Prefer `sketch` — a compact {background?, nodes, edges} DSL (nodes: rectangle/ellipse/diamond/text/frame with x/y/label/color; edges: from/to/label with orthogonal routing by default) — over `scene`, a full raw Excalidraw JSON `{elements, appState?, files?}`, unless you need manual control over exact element geometry. Provide exactly one of sketch/scene. The scene is selfchecked (dangling bindings, bound text overflowing its container, an element sticking out of its frame all reject the call with a clear error) before anything is written. Requires a write-scoped token.',
      inputSchema: {
        space: z.string().describe('Space slug'),
        parentPath: z.string().describe('Parent directory path relative to the space root; "" for the space root'),
        title: z.string().min(1).describe('Board title'),
        sketch: boardSketchSchema.optional().describe('Preferred. {background?, nodes: [{id,type,label?,x,y,w?,h?,color?,background?,fontSize?,frame?,link?,align?,valign?,overflow?}], edges: [{id?,from,to,label?,elbowed?,start?,end?,color?,fromSide?,toSide?}]}'),
        scene: excalidrawSceneInputSchema.optional().describe('Full raw Excalidraw scene {elements, appState?, files?} for manual control.'),
      },
    },
    async ({ space, parentPath, title, sketch, scene }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');

      if ((sketch === undefined) === (scene === undefined)) return errorResult('provide exactly one of sketch or scene');
      const err = await checkSpaceRole(actor, space, 'editor');

      if (err) return errorResult(err);
      const agentErr = await checkAgentWriteAllowed(actor.user, space, parentPath);

      if (agentErr) return errorResult(agentErr);

      let excalidrawScene: ExcalidrawScene;

      try {
        excalidrawScene = buildAndCheckBoardScene(sketch, scene);
      } catch (buildErr) {
        return errorResult(`invalid board scene: ${buildErr instanceof Error ? buildErr.message : String(buildErr)}`);
      }

      const meta = (await createAuthorizedPage(await authorizationActor(actor.user), { space, parentPath, title, kind: 'board' })).meta;
      // Freshly created (no live room can possibly exist for a page id that
      // didn't exist a moment ago) — editBoardScene falls straight through to
      // storage.writeBoardSvg, same write it always did.
      const result = await collab.editBoardScene(meta.id, excalidrawScene);
      recordAudit(actor.user.id, 'page.created', meta.id, { source: 'mcp', tool: 'sotai_create_board' });

      return structuredResult(result);
    },
  );


  server.registerTool(
    'sotai_update_board',
    {
      outputSchema: outputSchemas.page,
      annotations: WRITE_OVERWRITES,
      title: "Replace a whiteboard's content",
      description:
        "Replaces an existing board page's whole scene. Prefer `sketch` over `scene` — see sotai_create_board's description for the DSL shape and the selfcheck this goes through before writing. Provide exactly one of sketch/scene. Requires a write-scoped token.",
      inputSchema: {
        id: z.string().describe('Board page id'),
        sketch: boardSketchSchema.optional().describe('Preferred — see sotai_create_board.'),
        scene: excalidrawSceneInputSchema.optional().describe('Full raw Excalidraw scene {elements, appState?, files?} for manual control.'),
      },
    },
    async ({ id, sketch, scene }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');

      if ((sketch === undefined) === (scene === undefined)) return errorResult('provide exactly one of sketch or scene');
      const { entry, error } = await checkPageRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');

      if (entry.kind !== 'board') return errorResult('page is not a board');

      let excalidrawScene: ExcalidrawScene;

      try {
        excalidrawScene = buildAndCheckBoardScene(sketch, scene);
      } catch (buildErr) {
        return errorResult(`invalid board scene: ${buildErr instanceof Error ? buildErr.message : String(buildErr)}`);
      }

      let result;

      try {
        // Round 29: through the live Y.Doc when a room is open — every open
        // tab sees the agent's update immediately — else straight to disk.
        result = await collab.editBoardScene(id, excalidrawScene);
      } catch (writeErr) {
        return errorResult(writeErr instanceof Error ? writeErr.message : 'failed to update board');
      }

      recordAudit(actor.user.id, 'page.updated', id, { source: 'mcp', tool: 'sotai_update_board' });

      return structuredResult(result);
    },
  );


  server.registerTool(
    'sotai_board_ops',
    {
      outputSchema: outputSchemas.sotai_board_ops,
      annotations: { ...WRITE_OVERWRITES, idempotentHint: false }, // relative moves/resizes are not idempotent
      title: "Adjust an existing board's layout",
      description:
        'Adjust an EXISTING board without regenerating it: align/distribute/move/resize/snap/auto_layout by element ids from sotai_read_page. Keeps every element, label and arrow binding, reroutes arrows. Prefer this over sotai_update_board for "make it neat", "align", "tidy up" requests. ' +
        'Ops (applied in order): {op:"align",ids,edge:"left"|"centerX"|"right"|"top"|"centerY"|"bottom"} aligns to the first id\'s edge (or the average for center*); ' +
        '{op:"distribute",ids,axis:"x"|"y",gap?} spaces elements evenly along an axis (or by a fixed gap from the first); ' +
        '{op:"move",ids,dx,dy} shifts elements; {op:"resize",ids,w?,h?} sets a uniform size (bound text is kept fitting); ' +
        '{op:"snap",ids?,grid?=20} rounds x/y/w/h to a grid (all shapes if ids omitted); ' +
        '{op:"auto_layout",direction?="LR"|"TB",colGap?=260,rowGap?=140,ids?} lays a connected graph out in layers by longest path from its sources (unconnected shapes get their own row below; shapes inside a frame are skipped). ' +
        'Requires a write-scoped token.',
      inputSchema: {
        id: z.string().describe('Board page id'),
        ops: z.array(boardOpSchema).min(1).describe('Operations to apply in order — see the tool description for each op\'s shape.'),
      },
    },
    async ({ id, ops }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const { entry, error } = await checkPageRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');

      if (entry.kind !== 'board') return errorResult('page is not a board');

      // Round 29: operate on whatever every open tab is currently looking at
      // when a room is live, instead of the possibly-stale on-disk file.
      let decoded = collab.getLiveBoardScene(id);

      if (!decoded) {
        const svg = await storage.readBoardSvg(id);
        const payload = extractScenePayload(svg);

        if (!payload) return errorResult('no embedded excalidraw scene payload found on this board');

        try {
          decoded = decodeScenePayload(payload);
        } catch (err) {
          return errorResult(`failed to decode scene payload: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      let opResult: { scene: ExcalidrawScene; summary: string };

      try {
        opResult = applyBoardOps(decoded, ops as BoardOp[]);
        selfcheckWhiteboardSvg(renderSceneSvg(opResult.scene));
      } catch (opErr) {
        return errorResult(`sotai_board_ops failed: ${opErr instanceof Error ? opErr.message : String(opErr)}`);
      }

      try {
        await collab.editBoardScene(id, opResult.scene);
      } catch (writeErr) {
        return errorResult(writeErr instanceof Error ? writeErr.message : 'failed to update board');
      }

      recordAudit(actor.user.id, 'page.updated', id, { source: 'mcp', tool: 'sotai_board_ops' });

      return structuredResult({ summary: opResult.summary, elements: boardSceneSummary(opResult.scene) });
    },
  );
}
