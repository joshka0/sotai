import { z } from "zod";
import * as storage from "../storage.js";
import * as collab from "../collab.js";
import { type PageViewer } from "../authorization/visibility.js";
import { decodeScenePayload, extractScenePayload, renderSceneSvg, selfcheckWhiteboardSvg, type ExcalidrawElement, type ExcalidrawScene } from "../confluenceWhiteboard.js";
import { buildSceneFromSketch } from "../boardSketch.js";


// ---------------------------------------------------------------------------
// AI assistant (Cursor SDK) — sotai_create_board/sotai_update_board/sotai_read_page(board) helpers.
// ---------------------------------------------------------------------------

/** `scene` argument of sotai_create_board/sotai_update_board — a full raw Excalidraw scene, for the model that wants manual control instead of the `sketch` DSL (see boardSketch.ts). Deliberately loose (arbitrary per-element objects): this is cast straight into ExcalidrawElement[], the same way an imported/pasted excalidraw file would be. */
export const excalidrawSceneInputSchema = z.object({
  elements: z.array(z.record(z.string(), z.unknown())),
  appState: z.record(z.string(), z.unknown()).optional(),
  files: z.record(z.string(), z.unknown()).optional(),
});

export type ExcalidrawSceneInput = z.infer<typeof excalidrawSceneInputSchema>;


export function sceneFromRawInput(input: ExcalidrawSceneInput): ExcalidrawScene {
  return {
    type: 'excalidraw',
    version: 2,
    source: 'sotai-ai-board',
    elements: input.elements as unknown as ExcalidrawElement[],
    appState: { viewBackgroundColor: '#ffffff', gridSize: null, ...(input.appState ?? {}) },
    files: (input.files ?? {}) as Record<string, unknown>,
  };
}


/**
 * Builds+selfchecks the scene from whichever of sketch/scene was given;
 * throws (never returns a half-built scene) on any problem, for the caller to
 * turn into one errorResult. Returns the SCENE (not svg) — round 29:
 * sotai_create_board/sotai_update_board/sotai_board_ops all write through collab.editBoardScene,
 * which needs the scene object itself, not a rendered svg string.
 */
export function buildAndCheckBoardScene(sketch: unknown, scene: ExcalidrawSceneInput | undefined): ExcalidrawScene {
  const excalidrawScene = sketch !== undefined ? buildSceneFromSketch(sketch as Parameters<typeof buildSceneFromSketch>[0]) : sceneFromRawInput(scene!);
  const svg = renderSceneSvg(excalidrawScene);
  selfcheckWhiteboardSvg(svg);

  return excalidrawScene;
}


/**
 * Groups sorted `pos` values into chains where each item sits within
 * `threshold` px of its immediate neighbor in the sort order — the "40px
 * cluster" sotai_read_page's board `layout.rows`/`layout.cols` use to group shapes
 * that are roughly on the same visual row/column without requiring exact
 * alignment.
 */
export function clusterByAxis(items: { id: string; pos: number }[], threshold = 40): string[][] {
  const sorted = [...items].sort((a, b) => a.pos - b.pos);
  const clusters: string[][] = [];
  let current: { id: string; pos: number }[] = [];

  for (const item of sorted) {
    if (current.length && item.pos - current[current.length - 1].pos > threshold) {
      clusters.push(current.map((c) => c.id));
      current = [];
    }

    current.push(item);
  }

  if (current.length) clusters.push(current.map((c) => c.id));

  return clusters;
}


/**
 * sotai_read_page's board branch (and sotai_board_ops's result) return this instead of
 * the raw scene — a compact layout summary an agent can actually reason
 * about: each shape's geometry/label, each arrow's endpoints/label, any
 * free-standing text/frame, plus a row/column clustering and overall bounds.
 * Raw points/bindings/style are omitted — not useful to a model, and exactly
 * what sotai_board_ops's ids (shape/arrow ids from this summary) are meant to
 * replace manual scene surgery with.
 */
export function boardSceneSummary(scene: ExcalidrawScene): Record<string, unknown> {
  const byId = new Map(scene.elements.filter((e) => !e.isDeleted).map((e) => [e.id, e]));

  const boundTextOf = (el: ExcalidrawElement): ExcalidrawElement | undefined => {
    const ref = (el.boundElements ?? []).find((b) => b.type === 'text');

    return ref ? byId.get(ref.id) : undefined;
  };

  const labelOf = (el: ExcalidrawElement): string => {
    const t = boundTextOf(el);

    return t ? (t.originalText ?? t.text ?? '') : '';
  };

  const shapeTypes = new Set(['rectangle', 'ellipse', 'diamond']);

  const shapes = [...byId.values()]
    .filter((e) => shapeTypes.has(e.type))
    .map((e) => ({ id: e.id, type: e.type, label: labelOf(e), x: e.x, y: e.y, w: e.width, h: e.height, cx: e.x + e.width / 2, cy: e.y + e.height / 2 }));

  const arrows = [...byId.values()]
    .filter((e) => e.type === 'arrow')
    .map((e) => ({ id: e.id, from: e.startBinding?.elementId ?? null, to: e.endBinding?.elementId ?? null, label: labelOf(e), elbowed: !!e.elbowed }));

  const texts = [...byId.values()]
    .filter((e) => e.type === 'text' && !e.containerId)
    .map((e) => ({ id: e.id, text: e.originalText ?? e.text ?? '', x: e.x, y: e.y, w: e.width, h: e.height }));

  const frames = [...byId.values()]
    .filter((e) => e.type === 'frame')
    .map((e) => ({ id: e.id, label: e.name ?? '', x: e.x, y: e.y, w: e.width, h: e.height }));

  const visible = [...byId.values()].filter((e) => !e.containerId);
  const minX = visible.length ? Math.min(...visible.map((e) => e.x)) : 0;
  const minY = visible.length ? Math.min(...visible.map((e) => e.y)) : 0;
  const maxX = visible.length ? Math.max(...visible.map((e) => e.x + e.width)) : 0;
  const maxY = visible.length ? Math.max(...visible.map((e) => e.y + e.height)) : 0;

  const posById = new Map(shapes.map((s) => [s.id, s]));
  const rows = clusterByAxis(shapes.map((s) => ({ id: s.id, pos: s.cy }))).map((ids) => [...ids].sort((a, b) => posById.get(a)!.x - posById.get(b)!.x));
  const cols = clusterByAxis(shapes.map((s) => ({ id: s.id, pos: s.cx }))).map((ids) => [...ids].sort((a, b) => posById.get(a)!.y - posById.get(b)!.y));

  return {
    shapes,
    arrows,
    texts,
    frames,
    layout: { rows, cols },
    bounds: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
  };
}


/**
 * The current scene of a board page, live room first (round 29: a live collab room is authoritative,
 * exactly the doc branch's collab.isDocLive/getLiveText), else decoded from the file's embedded payload.
 * `scene` is null with a `note` when the file carries no readable payload.
 */
export async function loadBoardScene(id: string): Promise<{ scene: ExcalidrawScene | null; note?: string }> {
  const live = collab.getLiveBoardScene(id);

  if (live) return { scene: live };
  const svg = await storage.readBoardSvg(id);
  const payload = extractScenePayload(svg);

  if (!payload) return { scene: null, note: 'no embedded excalidraw scene payload found' };

  try {
    return { scene: decodeScenePayload(payload) };
  } catch (err) {
    return { scene: null, note: `failed to decode scene payload: ${err instanceof Error ? err.message : String(err)}` };
  }
}



/** A board as plain markdown for `sotai_fetch`: its labelled shapes, the arrows between them and the free texts. No geometry — a reader of prose has no use for it. */
export function boardAsText(summary: ReturnType<typeof boardSceneSummary>): string {
  const shapes = summary.shapes as { id: string; type: string; label: string }[];
  const arrows = summary.arrows as { from: string | null; to: string | null; label: string }[];
  const texts = summary.texts as { text: string }[];
  const frames = summary.frames as { label: string }[];
  const labelById = new Map(shapes.map((sh) => [sh.id, sh.label || `(unlabelled ${sh.type})`]));
  const lines: string[] = [];

  if (frames.some((f) => f.label)) lines.push('## Frames', ...frames.filter((f) => f.label).map((f) => `- ${f.label}`), '');

  if (shapes.length) lines.push('## Shapes', ...shapes.map((sh) => `- ${labelById.get(sh.id)}`), '');

  if (arrows.length) {
    lines.push(
      '## Connections',
      ...arrows.map((a) => `- ${a.from ? (labelById.get(a.from) ?? a.from) : '?'} -> ${a.to ? (labelById.get(a.to) ?? a.to) : '?'}${a.label ? ` (${a.label})` : ''}`),
      '',
    );
  }

  if (texts.length) lines.push('## Texts', ...texts.map((t) => `- ${t.text.replace(/\r?\n/g, ' ')}`), '');

  return lines.length ? lines.join('\n').trimEnd() : '(empty board)';
}

