import type { ExcalidrawElement } from '@excalidraw/element/types';
import { deleteBoardElements, type BoardDeleteResult } from './boardDelete';

export type BoardEraserSelection =
  | { type: 'selected'; ids: readonly string[]; blocked: boolean }
  | { type: 'invalid' };

export function updateBoardEraserTargets(source: readonly ExcalidrawElement[], previous: readonly string[],
  hits: readonly string[], restore: boolean): BoardEraserSelection {
  if (new Set(source.map(element => element.id)).size !== source.length ||
      source.some(element => !Number.isSafeInteger(element.version) || element.version < 0)) return { type: 'invalid' };
  const live = source.filter(element => !element.isDeleted);
  const byId = new Map(live.map(element => [element.id, element]));
  const groups = new Map<string, string[]>();
  const labels = new Map<string, string[]>();
  const children = new Map<string, string[]>();

  const add = (map: Map<string, string[]>, key: string, id: string) => {
    const values = map.get(key) ?? [];
    values.push(id);
    map.set(key, values);
  };

  for (const element of live) {
    for (const group of element.groupIds ?? []) add(groups, group, element.id);

    if (element.type === 'text' && element.containerId) add(labels, element.containerId, element.id);

    if (element.frameId) add(children, element.frameId, element.id);
  }

  const selected = new Set(previous.filter(id => byId.has(id)));
  const processed = new Set<string>();
  let blocked = false;

  for (const hit of hits) {
    if (processed.has(hit) || !byId.has(hit)) continue;
    const pending = [hit];
    const related = new Set<string>();
    const expandedGroups = new Set<string>();
    let locked = false;

    while (pending.length) {
      const id = pending.pop();

      if (!id || related.has(id)) continue;
      const element = byId.get(id);

      if (!element) continue;
      related.add(id);

      if (element.locked) { locked = true; continue; }

      const group = element.groupIds?.at(-1);

      if (group && !expandedGroups.has(group)) {
        expandedGroups.add(group);

        for (const member of groups.get(group) ?? []) pending.push(member);
      }

      if (element.type === 'text' && element.containerId) pending.push(element.containerId);

      for (const label of labels.get(id) ?? []) pending.push(label);

      if (element.type === 'frame' || element.type === 'magicframe') {
        for (const child of children.get(id) ?? []) pending.push(child);
      }
    }

    if (locked) { blocked = true; continue; }

    for (const id of related) {
      processed.add(id);

      if (restore) selected.delete(id); else selected.add(id);
    }
  }

  return { type: 'selected', ids: live.filter(element => selected.has(element.id)).map(element => element.id), blocked };
}

export function eraseBoardElements(source: readonly ExcalidrawElement[], ids: readonly string[]): BoardDeleteResult {
  const targets = updateBoardEraserTargets(source, [], ids, false);

  if (targets.type === 'invalid') return { type: 'invalid', reason: 'invalid-scene' };

  if (targets.blocked) return { type: 'invalid', reason: 'invalid-selection' };

  return deleteBoardElements(source, targets.ids);
}
