/**
 * "Make heading": Excalidraw has no bold or mixed formatting inside one text
 * element, so a heading is faked the only way the format allows - by splitting
 * the first line of a free text block into its own, larger text element and
 * keeping the rest as the body underneath.
 *
 * The portable data and geometry live in `boardHeadingPlan.ts`.
 * `applyMakeHeading` is the function that talks to
 * the package: it measures with the package's own converter, builds the heading
 * element and writes both through `updateScene` as a single undo step.
 *
 * Choices worth knowing:
 *  - The heading keeps the source's font family and only grows in size. A
 *    different family (Nunito, Lilita One) would have to be loaded before it
 *    can be measured, and Lilita One has no Cyrillic; same family, larger
 *    size, is the heaviest "bold" the format offers that always renders.
 *  - The BODY keeps the source element's id (so reactions, arrow bindings and
 *    links stay on it); the heading is new.
 *  - Text bound to a container (a sticky's label) is not offered: a container
 *    has exactly one label, so the heading would have to leave the container.
 */
import { CaptureUpdateAction, convertToExcalidrawElements, newElementWith } from '@excalidraw/excalidraw';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import type { ExcalidrawElement, ExcalidrawTextElement } from '@excalidraw/excalidraw/element/types';
import { selectionIsIdle, type SelectionState } from './boardSelection';
import { planHeadingSplit, splitHeadingText, type MeasureText, type TextMetrics } from './boardHeadingPlan';

/**
 * The text element the "Make heading" button belongs to, or null. Exactly one free
 * text element is selected (not bound to a container), nothing is mid-gesture, and
 * its text has a heading line plus a body.
 */
export function headingTarget(
  elements: readonly ExcalidrawElement[],
  appState: SelectionState,
): ExcalidrawTextElement | null {
  if (!selectionIsIdle(appState)) return null;
  const selected = Object.keys(appState.selectedElementIds).filter((id) => appState.selectedElementIds[id]);

  if (selected.length !== 1) return null;
  const el = elements.find((e) => e.id === selected[0]);

  if (!el || el.isDeleted || el.type !== 'text') return null;
  const text = el as ExcalidrawTextElement;

  if (text.containerId) return null;

  return splitHeadingText(text.originalText) ? text : null;
}

/** Text size through the package's own converter, so the numbers match what the board will draw. */
function packageMeasurer(source: ExcalidrawTextElement): MeasureText {
  const cache = new Map<string, TextMetrics>();

  return (text, fontSize) => {
    const key = `${fontSize}\u0000${text}`;
    const hit = cache.get(key);

    if (hit) return hit;

    const [el] = convertToExcalidrawElements([
      { type: 'text', x: 0, y: 0, text, fontSize, fontFamily: source.fontFamily, lineHeight: source.lineHeight },
    ]);

    const metrics = { width: el.width, height: el.height };
    cache.set(key, metrics);

    return metrics;
  };
}

function newGroupId(): string {
  return `heading-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface MakeHeadingResult {
  headingId: string;
  bodyId: string;
  groupId: string;
}

/**
 * Splits the text element `sourceId` into heading + body (grouped), as ONE scene update
 * and ONE undo step, and selects the pair. Returns null when there is nothing to split.
 */
export function applyMakeHeading(api: ExcalidrawImperativeAPI, sourceId: string): MakeHeadingResult | null {
  const all = api.getSceneElementsIncludingDeleted();
  const source = all.find((e) => e.id === sourceId);

  if (!source || source.isDeleted || source.type !== 'text' || source.containerId) return null;
  const plan = planHeadingSplit(source, packageMeasurer(source));

  if (!plan) return null;

  const groupId = newGroupId();
  // A fresh element from the converter supplies id, seed and nonces; the style comes from the source.
  const [template] = convertToExcalidrawElements([{ type: 'text', x: 0, y: 0, text: plan.heading.text }]);

  if (!template || template.type !== 'text') return null;

  const heading: ExcalidrawTextElement = {
    ...template,
    strokeColor: source.strokeColor,
    backgroundColor: source.backgroundColor,
    fillStyle: source.fillStyle,
    strokeWidth: source.strokeWidth,
    strokeStyle: source.strokeStyle,
    roughness: source.roughness,
    opacity: source.opacity,
    roundness: source.roundness,
    frameId: source.frameId,
    fontFamily: source.fontFamily,
    textAlign: source.textAlign,
    verticalAlign: source.verticalAlign,
    lineHeight: source.lineHeight,
    autoResize: source.autoResize,
    containerId: null,
    ...plan.heading,
    angle: source.angle,
    groupIds: [groupId, ...source.groupIds],
  };

  const body = newElementWith(source, { ...plan.body, angle: source.angle, groupIds: [groupId, ...source.groupIds] });

  const next: ExcalidrawElement[] = [];

  for (const el of all) {
    if (el.id === sourceId) {
      next.push(heading, body);
    } else {
      next.push(el);
    }
  }

  api.updateScene({
    elements: next,
    appState: {
      selectedElementIds: { [heading.id]: true, [body.id]: true },
      selectedGroupIds: { [groupId]: true },
      editingGroupId: null,
    },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

  return { headingId: heading.id, bodyId: body.id, groupId };
}
