import { newElementWith, newTextElement, Scene, syncMovedIndices, updateBoundElements, type TextMetricsProvider } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { planHeadingSplit, type MeasureText, type TextMetrics } from './boardHeadingPlan';
import { withBoardTextMetrics } from './boardTextMetrics';

export type BoardHeadingSplit =
  | { type: 'changed'; elements: readonly ExcalidrawElement[]; changedIds: readonly string[]; selected: string }
  | { type: 'unchanged' }
  | { type: 'invalid'; reason: 'invalid-scene' | 'invalid-selection' | 'unsupported' };

export function splitBoardHeading(
  source: readonly ExcalidrawElement[], id: string,
  metrics: TextMetricsProvider, idleMetrics: TextMetricsProvider,
): BoardHeadingSplit {
  if (new Set(source.map(element => element.id)).size !== source.length ||
      source.some(element => !Number.isSafeInteger(element.version) || element.version < 0)) return { type: 'invalid', reason: 'invalid-scene' };
  const current = source.find(element => element.id === id);

  if (!current || current.isDeleted || current.locked || current.type !== 'text' || current.containerId) return { type: 'invalid', reason: 'invalid-selection' };

  if (![current.x, current.y, current.width, current.height, current.angle, current.fontSize, current.lineHeight]
    .every(Number.isFinite) || current.width < 0 || current.height <= 0 || current.fontSize <= 0 || current.lineHeight <= 0) return { type: 'invalid', reason: 'invalid-scene' };

  try {
    return withBoardTextMetrics(metrics, idleMetrics, source, () => {
      const cache = new Map<string, TextMetrics>();

      const measure: MeasureText = (text, fontSize) => {
        const key = `${fontSize}\u0000${text}`;
        const existing = cache.get(key);

        if (existing) return existing;
        const measured = newTextElement({ x: 0, y: 0, text, fontSize, fontFamily: current.fontFamily, lineHeight: current.lineHeight });
        const size = { width: measured.width, height: measured.height };
        cache.set(key, size);

        return size;
      };

      const plan = planHeadingSplit(current, measure);

      if (!plan) return { type: 'unchanged' };

      if ([plan.heading, plan.body].some(part => ![part.x, part.y, part.width, part.height,
        part.x + part.width, part.y + part.height, part.fontSize].every(Number.isFinite) ||
        part.width < 0 || part.height <= 0 || part.fontSize <= 0)) return { type: 'invalid', reason: 'invalid-scene' };

      if (!current.index) return { type: 'invalid', reason: 'unsupported' };
      const groupId = `heading-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

      if (source.some(element => element.groupIds.includes(groupId))) return { type: 'invalid', reason: 'invalid-scene' };
      const template = newTextElement({ x: 0, y: 0, text: plan.heading.text });

      if (source.some(element => element.id === template.id)) return { type: 'invalid', reason: 'invalid-scene' };

      const heading = {
        ...template,
        strokeColor: current.strokeColor, backgroundColor: current.backgroundColor, fillStyle: current.fillStyle,
        strokeWidth: current.strokeWidth, strokeStyle: current.strokeStyle, roughness: current.roughness,
        opacity: current.opacity, roundness: current.roundness, frameId: current.frameId,
        fontFamily: current.fontFamily, textAlign: current.textAlign, verticalAlign: current.verticalAlign,
        lineHeight: current.lineHeight, autoResize: current.autoResize, containerId: null,
        ...plan.heading, angle: current.angle, groupIds: [groupId, ...current.groupIds],
      };

      const body = newElementWith(current, { ...plan.body, angle: current.angle, groupIds: [groupId, ...current.groupIds] });

      if (!Number.isSafeInteger(body.version) || body.version <= current.version) return { type: 'invalid', reason: 'invalid-scene' };
      const expected = source.map(element => element.id === current.id ? body : element);
      const expectedById = new Map(expected.map(element => [element.id, element]));
      const position = expected.findIndex(element => element.id === current.id);
      const ordered = structuredClone(expected);
      const inserted = structuredClone(heading);
      ordered.splice(position, 0, inserted);
      syncMovedIndices(ordered, new Map([[inserted.id, inserted]]));

      if (!inserted.index || inserted.index >= current.index ||
          (position > 0 && inserted.index <= (expected[position - 1].index ?? '')) ||
          ordered.some(element => element.id !== inserted.id &&
            JSON.stringify(element) !== JSON.stringify(expectedById.get(element.id)))) return { type: 'invalid', reason: 'invalid-scene' };
      const orderedWithHeading = [...expected.slice(0, position), inserted, ...expected.slice(position)];
      const scene = new Scene(structuredClone(orderedWithHeading), { skipValidation: true });

      try {
        const before = new Map(scene.getElementsIncludingDeleted().map(element => [element.id, element.version]));
        const nextBody = scene.getNonDeletedElement(body.id);

        if (!nextBody || nextBody.type !== 'text') return { type: 'invalid', reason: 'invalid-scene' };
        updateBoundElements(nextBody, scene, { simultaneouslyUpdated: [nextBody] });
        const changedIds = new Set([inserted.id, body.id]);
        const after = scene.getElementsMapIncludingDeleted();

        const elements = orderedWithHeading.map(element => {
          const next = after.get(element.id);
          const priorVersion = before.get(element.id);

          if (!next || priorVersion === undefined) throw new Error('Missing board element');

          if (next.version === priorVersion) return element;
          const version = element.version + (next.version - priorVersion);

          if (!Number.isSafeInteger(version) || version <= element.version) throw new Error('Invalid board element version');
          changedIds.add(element.id);

          return { ...next, index: element.index, version };
        });

        return { type: 'changed', elements, changedIds: [...changedIds], selected: body.id };
      } finally {
        scene.destroy();
      }
    });
  } catch {
    return { type: 'invalid', reason: 'invalid-scene' };
  }
}
