import { badRequest } from "../errors.js";
import { translitSlug } from "../translit.js";
import { checkViewCount } from "../../shared/tables/index.js";
import type { TableView } from "../../shared/contracts.js";
import { applyPatch, enforceHardLimit, findView, loadDoc } from './core.js';


// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

export type NewViewInput = Omit<TableView, 'id'> & { id?: string };


export function viewIdFromName(name: string, existing: Set<string>): string {
  let base = translitSlug(name) || 'view';

  if (!existing.has(base)) return base;
  let n = 2;
  let candidate = `${base}-${n}`;

  while (existing.has(candidate)) candidate = `${base}-${n++}`;

  return candidate;
}


export async function addView(pageId: string, input: NewViewInput): Promise<TableView> {
  const doc = await loadDoc(pageId);
  enforceHardLimit(checkViewCount(doc.views.length + 1));
  const existingIds = new Set(doc.views.map((v) => v.id));
  const id = input.id && !existingIds.has(input.id) ? input.id : viewIdFromName(input.name, existingIds);
  const view: TableView = { ...input, id };
  await applyPatch(pageId, { type: 'addView', view });

  return view;
}


export async function updateView(pageId: string, viewId: string, patch: Partial<Omit<TableView, 'id'>>): Promise<TableView> {
  const doc = await loadDoc(pageId);
  const oldView = findView(doc, viewId);
  const newView: TableView = { ...oldView, ...patch, id: oldView.id };
  await applyPatch(pageId, { type: 'updateView', viewId, view: patch });

  return newView;
}


/** Spec §5: "The last view cannot be deleted." */
export async function deleteView(pageId: string, viewId: string): Promise<void> {
  const doc = await loadDoc(pageId);
  findView(doc, viewId); // 404 if unknown

  if (doc.views.length <= 1) throw badRequest('cannot delete the last view');
  await applyPatch(pageId, { type: 'deleteView', viewId });
}

