/** Admit files written by the current command through the kernel. Call inside the domain transaction. */
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import * as storage from '../storage.js';
import type * as T from '../authz/types.js';
import * as S from './store.js';

export async function registerSpace(actor: T.Actor, slug: string, name: string): Promise<void> {
  const nat = await S.fresh('node');
  await S.apply(actor, { $: 'CreateSpace' });
  await S.bind('node', slug, nat);
  await S.saveNode({ id: slug, parent: 'instance', type: 'space', space: slug, path: '', name, deleted: false });
}

export function childrenPath(node: S.Node): string {
  return node.type === 'page' ? node.path.replace(/(?:\.excalidraw\.svg|\.table\.md|\.form\.md|\.[^/.]+)$/, '') : node.path;
}

export async function admitIndexedTree(actor: T.Actor, space: string, selected?: ReadonlySet<string>, directories: readonly string[] = []): Promise<void> {
  const root = await S.node(space);
  if (!root || root.deleted) S.missing();
  const entries = await storage.listEntries(space);
  const byPath = new Map(entries.map(e => [e.relPath, e]));
  const parents = new Map<string, string>([['', space]]);
  const admitting = new Set<string>();
  async function parentAt(rel: string): Promise<string> {
    if (parents.has(rel)) return parents.get(rel)!;
    // A page and its same-named directory form one subtree.
    const page = entries.find(e => childrenPath({ ...root!, type: 'page', path: e.relPath }) === rel);
    if (page) { await admitPage(page.relPath); parents.set(rel, page.id); return page.id; }
    const existing = (await S.current()).nodes.find(n => !n.deleted && n.space === space && n.type === 'folder' && n.path === rel);
    if (existing) { parents.set(rel, existing.id); return existing.id; }
    const parent = await parentAt(path.posix.dirname(rel) === '.' ? '' : path.posix.dirname(rel));
    // The kernel permits child pages, but no folder below a page.
    if ((await S.node(parent))!.type === 'page') { parents.set(rel, parent); return parent; }
    const nat = await S.fresh('node');
    await S.apply(actor, { $: 'CreateFolder', parent: await S.id('node', parent) });
    const id = randomUUID();
    await S.bind('node', id, nat);
    await S.saveNode({ id, parent, type: 'folder', space, path: rel, name: path.posix.basename(rel), deleted: false });
    parents.set(rel, id); return id;
  }
  async function admitPage(rel: string): Promise<void> {
    const entry = byPath.get(rel)!;
    if (admitting.has(entry.id)) throw new Error(`cyclic resource path: ${rel}`);
    admitting.add(entry.id);
    try {
      const parent = await parentAt(entry.dirPath);
      const existing = await S.node(entry.id);
      if (existing?.deleted) throw new Error(`deleted resource id in file: ${rel}`);
      if (existing) {
        if (existing.space !== space || existing.type !== 'page') throw new Error(`resource id belongs to another node: ${rel}`);
        if (existing.parent !== parent) await S.apply(actor, { $: 'MoveResource', id: await S.id('node', entry.id), destination: await S.id('node', parent) });
        await S.saveNode({ ...existing, parent, path: rel, name: entry.title });
      } else {
        const nat = await S.fresh('node');
        await S.apply(actor, { $: 'CreatePage', parent: await S.id('node', parent) });
        await S.bind('node', entry.id, nat);
        await S.saveNode({ id: entry.id, parent, type: 'page', space, path: rel, name: entry.title, deleted: false });
      }
    } finally { admitting.delete(entry.id); }
  }
  for (const entry of entries) if (!selected || selected.has(entry.id)) await admitPage(entry.relPath);
  for (const directory of directories) await parentAt(directory);
}

/** Register a fresh folder at a path whose bytes are written in this transaction. */
export async function registerFolder(actor: T.Actor, parent: string, space: string, rel: string): Promise<string> {
  const nat = await S.fresh('node'), id = randomUUID();
  await S.apply(actor, { $: 'CreateFolder', parent: await S.id('node', parent) });
  await S.bind('node', id, nat);
  await S.saveNode({ id, parent, type: 'folder', space, path: rel, name: path.posix.basename(rel), deleted: false });
  return id;
}
