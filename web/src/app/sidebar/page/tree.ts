import { SaveStored, ScrollToRow, ClearReveal } from './command';
import { LoadStarredPage } from './rowCommands';
import { type Model, type Scope, type Stored } from './model';
import { ancestorIds } from '../treeRevealStore';
import { indexTree, merged } from './selectors';
import { type Commands } from './types';

type Key = Parameters<typeof SaveStored>[0]['key'];

const save = (stored: Stored, key: Key): Commands[number] => SaveStored({ space: stored.space, key, json: JSON.stringify(stored[key]) });

/** Opens or closes one node of the tree, or of the `.agent` section. */
export const withNode = (model: Model, id: string, scope: Scope, open: boolean | 'toggle'): { model: Model; commands: Commands } => {
  const stored = model.stored;

  if (!stored) return { model, commands: [] };
  const key: Key = scope === 'agent' ? 'agentExpanded' : 'expanded';
  const list = stored[key];
  const has = list.includes(id);
  const wanted = open === 'toggle' ? !has : open;

  if (wanted === has) return { model, commands: [] };
  const next: Stored = { ...stored, [key]: wanted ? [...list, id] : list.filter(item => item !== id) };

  return { model: { ...model, stored: next }, commands: [save(next, key)] };
};

export const withStored = (model: Model, patch: Partial<Stored>, key: Key): { model: Model; commands: Commands } => {
  if (!model.stored) return { model, commands: [] };
  const next = { ...model.stored, ...patch };

  return { model: { ...model, stored: next }, commands: [save(next, key)] };
};

/** Lays this device's pages into the server tree. The only writer of `shown`. */
export const withTree = (model: Model): Model => {
  const shown = merged(model.tree, model);

  return shown === model.shown ? model : { ...model, shown };
};

/** A reveal request waits until the tree holds the page: then it opens the ancestors, scrolls to the row and clears itself. */
export const serveReveal = (model: Model): { model: Model; commands: Commands } => {
  const request = model.reveal;

  if (!request || request.space !== model.context.space || !model.shown || !model.stored) return { model, commands: [] };
  const ancestors = ancestorIds(model.shown.tree, request.pageId);

  if (!ancestors) return { model, commands: [] };
  let next = model;
  const commands: Array<Commands[number]> = [];

  for (const id of ancestors) {
    const opened = withNode(next, id, 'tree', true);
    next = opened.model;
    commands.push(...opened.commands);
  }

  return { model: { ...next, reveal: null }, commands: [...commands, ScrollToRow({ id: request.pageId }), ClearReveal()] };
};

/** Starred pages the open tree does not hold are asked for one by one. */
export const loadMissingStarred = (model: Model): { model: Model; commands: Commands } => {
  const stars = model.stars;

  if (!stars || !model.shown) return { model, commands: [] };
  const known = indexTree(model.shown.tree);
  const missing = stars.pages.filter(id => !known.has(id) && !(id in model.starredPages));

  if (missing.length === 0) return { model, commands: [] };
  const starredPages = { ...model.starredPages };

  for (const id of missing) starredPages[id] = { _tag: 'Loading' };

  return { model: { ...model, starredPages }, commands: missing.map(id => LoadStarredPage({ id })) };
};
