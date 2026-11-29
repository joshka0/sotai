import { seedStarterSpace } from '../starterSpace.js';
import { seedSpaceHome } from '../spaceHome.js';
import { agentSubtreeGate, assertAgentWriteAllowed, assertNoAgentInSubtree } from './agentWrite.js';
import { isAgentPath } from '../agentPath.js';
import { rewriteLinksAfterMove, rebaseMovedLinks } from '../content/relink.js';
import { conflict } from '../errors.js';
import { assertDemoAgentRootIntact, assertNotDemoAccount } from '../demo.js';
import * as sidecars from '../propsSidecar.js';
import { trashFolder } from '../trash/folders.js';
import { trashAuthority } from './trash.js';
import { translitSlug } from '../translit.js';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { CreatePageBody, PageMeta, SavedPageMeta, User } from '../../shared/contracts.js';
import { createdMeta, savedMeta } from '../content/savedPage.js';
import type * as T from '../authz/types.js';
import * as storage from '../storage.js';
import * as collab from '../collab.js';
import { decodeClientState } from '../content/offlineCreate.js';
import * as content from '../content/pageContent.js';
import { announceAssigned, recordAssignments } from '../tasks/assignments.js';
import { moveContentPaths, moveTreeFiles, type ContentMove } from '../content/moveContent.js';
import { query, queryOne } from '../db/pool.js';
import * as store from './store.js';
import { admitIndexedTree } from './registration.js';

export async function createSpace(actor: T.Actor, user: User, name: string, template?: 'starter') {
    return store.transaction(async () => {
        const nat = await store.fresh('node');
        await store.apply(actor, { $: 'CreateSpace' });
        const space = await storage.createSpace(name, user.id);
        await store.bind('node', space.slug, nat);
        await store.saveNode({ id: space.slug, parent: 'instance', type: 'space', space: space.slug, path: '', name, deleted: false });

        // The starter brings its own home; every other new space gets the template home.
        if (template === 'starter') await seedStarterSpace(actor, space.slug);
        else await seedSpaceHome(actor, space.slug, space.name);

        return { ...space, id: space.slug, myRole: 'admin' as const };
    });
}

function childPath(node: store.Node): string {
    if (node.type !== 'page')
        return node.path;

    return node.path.replace(/(?:\.excalidraw\.svg|\.table\.md|\.form\.md|\.[^/.]+)$/, '');
}

export async function parentFor(body: {
    parent?: string;
    space: string;
    parentPath: string;
}, actor?: T.Actor): Promise<store.Node> {
    if (body.parent) {
        const parent = await store.node(body.parent);

        if (parent && !parent.deleted)
            return parent;
        store.missing();
    }

    const parent = (await store.current()).nodes.find(n => !n.deleted && n.space === body.space && childPath(n) === body.parentPath && n.type !== 'instance');

    if (parent)
        return parent;

    if (!actor)
        store.missing();
    const rel = storage.normalizeDirParam(body.parentPath);

    if (!rel)
        store.missing();
    const base = path.posix.dirname(rel);
    const above = await parentFor({ space: body.space, parentPath: base === '.' ? '' : base }, actor);

    if (above.type === 'page') return above;
    const nat = await store.fresh('node'), id = randomUUID();
    await store.apply(actor, { $: 'CreateFolder', parent: await store.id('node', above.id) });
    const node: store.Node = { id, parent: above.id, type: 'folder', space: body.space, path: rel, name: path.posix.basename(rel), deleted: false };
    await store.bind('node', id, nat);
    await store.saveNode(node);

    return node;
}

/**
 * Creates a folder. With `restricted`, the same authorization transaction also restricts it as the creator
 * (INTENT rule 137, ADR 0047 "My notes"): the folder is never readable through its parent's grants, and rule 22
 * makes the creator its manager. A token cannot restrict, so a token's request with `restricted` fails as a whole.
 */
export async function createFolder(actor: T.Actor, parentId: string, name: string, restricted = false) {
    return store.transaction(async () => {
        const nat = await store.fresh('node');
        await store.apply(actor, { $: 'CreateFolder', parent: await store.id('node', parentId) });

        if (restricted) await store.apply(actor, { $: 'Restrict', resource: nat });
        const parent = (await store.node(parentId))!;
        await assertAgentWriteAllowed(actor, parent.space!, childPath(parent));
        const id = randomUUID();
        const rel = path.posix.join(childPath(parent), `${translitSlug(name) || 'folder'}-${id.slice(0, 8)}`);
        await store.bind('node', id, nat);
        await store.saveNode({ id, parent: parentId, type: 'folder', space: parent.space, path: rel, name, deleted: false });

        return { id };
    });
}

export async function createPage(actor: T.Actor, body: CreatePageBody & {
    parent?: string;
}, language?: string, seed?: {
    docBody?: string;
    boardSvg?: string;
    baseSource?: string;
}): Promise<{
    meta: SavedPageMeta;
    repeated: boolean;
}> {
    const created = await store.transaction(async () => {
        const actorKey = JSON.stringify(actor);

        if (body.retryKey) {
            const previous = await queryOne<{
                answer: PageMeta;
            }>('SELECT answer FROM authorization_retries WHERE actor=$1 AND key=$2', [actorKey, body.retryKey]);

            if (previous)
                return { meta: previous.answer, repeated: true };
        }

        if (!body.parent) await assertAgentWriteAllowed(actor, body.space, body.parentPath);
        const parent = await parentFor(body, actor);

        if (body.parent) await assertAgentWriteAllowed(actor, parent.space!, childPath(parent));
        const beforeIds = await storage.listEntryIds(body.space);
        const nat = await store.fresh('node');
        await store.apply(actor, { $: 'CreatePage', parent: await store.id('node', parent.id) });
        const clientState = body.ydocState !== undefined && (body.kind === 'doc' || body.kind === 'board') ? decodeClientState(body.kind, body.ydocState) : undefined;
        const meta = await storage.createPage({ ...body, space: parent.space!, parentPath: body.parent ? childPath(parent) : storage.normalizeDirParam(body.parentPath) }, { ...(seed ?? (body.kind === 'base' ? { baseSource: body.base } : clientState ? { docBody: clientState.docBody, boardSvg: clientState.boardSvg } : undefined)), ...(clientState ? { ydoc: clientState.snapshot } : {}) }, language);
        await store.bind('node', meta.id, nat);
        await store.saveNode({ id: meta.id, parent: parent.id, type: 'page', space: parent.space, path: meta.path, name: meta.title, deleted: false });

        if (body.properties) {
            // A task created with an assignee: the page can be read-checked only now that its node exists (ADR 0018, Amendment 2).
            const created = await content.readPageContentRow(meta.id);
            const notified = await recordAssignments(store.transactionClient()!, { pageId: meta.id, before: '', after: created?.body ?? '' });
            store.afterCommit(() => announceAssigned(notified));
        }

        const prefix = childPath({ ...parent, type: 'page', path: meta.path }) + '/';
        const paired = (await storage.listEntriesUnder(meta.space, prefix)).filter(e => !beforeIds.has(e.id)).map(e => e.id);

        if (paired.length)
            await admitIndexedTree(actor, meta.space, new Set(paired));

        if (body.retryKey)
            await query('INSERT INTO authorization_retries(actor,key,answer) VALUES ($1,$2,$3)', [actorKey, body.retryKey, JSON.stringify(meta)]);

        return { meta, repeated: false };
    });

    // The page answers as its index shows it once the transaction indexed it (ADR 0025 R6), a replay too.
    return { meta: await createdMeta(created.meta, created.repeated), repeated: created.repeated };
}

function descendants(nodes: store.Node[], id: string): store.Node[] {
    const out = nodes.filter(n => n.id === id);

    for (let i = 0; i < out.length; i++)
        out.push(...nodes.filter(n => n.parent === out[i].id));

    return out;
}

export async function remove(actor: T.Actor, id: string, user: User): Promise<void> {
    await store.transaction(async () => {
        const authority = await trashAuthority(id);
        // Before the delete takes effect: a deleted space no longer shows who manages it. A root that is itself under
        // `.agent` is left to the node gate in store.apply, which answers 404.
        const before = descendants((await store.current()).nodes.filter(n => !n.deleted), id);
        const agentGate = before[0] && !isAgentPath(before[0].path) ? await agentSubtreeGate(actor, before) : () => {};

        await store.apply(actor, { $: 'DeleteResource', id: await store.id('node', id) });
        agentGate();
        const nodes = descendants((await store.current()).nodes.filter(n => !n.deleted), id);
        const root = nodes[0];

        if (root.type === 'space') assertNotDemoAccount(user, 'Deleting a space');

        if (root.type === 'folder') assertDemoAgentRootIntact(user, root.path, 'Deleting the .agent folder');

        if (root.type === 'space')
            await storage.deleteSpace(id, user.id, authority);
        else if (root.type === 'page')
            await storage.deletePage(id, user.id, authority);
        else
            await trashFolder(root, user.id, authority);

        for (const n of nodes)
            await store.saveNode({ ...n, deleted: true });
    });
}

export async function move(actor: T.Actor, id: string, destination: string, user: User, directory?: string): Promise<void> {
    await store.transaction(async () => {
        await store.apply(actor, { $: 'MoveResource', id: await store.id('node', id), destination: await store.id('node', destination) });
        const nodes = descendants((await store.current()).nodes.filter(n => !n.deleted), id);
        const root = nodes[0], parent = (await store.node(destination))!;
        await assertAgentWriteAllowed(actor, parent.space!, directory ?? childPath(parent));
        await assertNoAgentInSubtree(actor, nodes);

        if (root.type === 'folder') assertDemoAgentRootIntact(user, root.path, 'Moving the .agent folder');
        const from = root.path, to = path.posix.join(directory ?? childPath(parent), path.posix.basename(from));

        if (root.space === parent.space && from === to) {
            await store.saveNode({ ...root, parent: destination });

            return;
        }

        const fromChildren = childPath(root), toChildren = childPath({ ...root, path: to });

        const occupied = (await store.current()).nodes.some(n => !n.deleted && n.space === parent.space &&
            !nodes.some(m => m.id === n.id) && (n.path === to || n.path === toChildren || n.path.startsWith(toChildren + '/')));

        if (occupied) throw conflict('move destination already exists');

        if (root.type === 'page' && root.space === parent.space) {
            await collab.movePage(id, directory ?? childPath(parent), { name:user.name,email:user.email });
        } else {
            const moves: ContentMove[] = [];
            const relinks: storage.SlugRenameMove[] = [];
            const { getBacklinks, getAssetLinkSources } = await import('../links.js');
            const assetLinkSources = await getAssetLinkSources(root.space!,fromChildren);

            for (const node of nodes.filter(n => n.type === 'page')) {
                const rel = node.id === id ? to : toChildren + node.path.slice(fromChildren.length);
                moves.push({pageId:node.id,space:parent.space!,path:rel});
                relinks.push({id:node.id,oldRelPath:node.path,newRelPath:rel,backlinks:await getBacklinks(node.id)});
            }

            await moveContentPaths(moves);
            await moveTreeFiles(root.space!,parent.space!,fromChildren,toChildren);

            if (root.space === parent.space) await rebaseMovedLinks({meta:{space:parent.space!},moved:relinks,movedDirs:[{from:fromChildren,to:toChildren}],assetLinkSources});
            else await rewriteLinksAfterMove(relinks);
        }

        for (const n of nodes) {
            const rel = n.id === id ? to : toChildren + n.path.slice(fromChildren.length);
            await store.saveNode({...n,parent:n.id===id?destination:n.parent,space:parent.space,path:rel});
        }
    });
}

/** Create a form under its existing table, with current kernel authority. */
export async function createFormFromTable(actor: T.Actor, tableId: string): Promise<SavedPageMeta> {
    const meta = await store.transaction(async () => {
        const parent = await store.node(tableId);

        if (!parent || parent.deleted)
            store.missing();
        const nat = await store.fresh('node');
        await store.apply(actor, { $: 'CreatePage', parent: await store.id('node', tableId) });
        const meta = await storage.createFormFromTable(tableId);
        await store.bind('node', meta.id, nat);
        await store.saveNode({ id: meta.id, parent: tableId, type: 'page', space: parent.space, path: meta.path, name: meta.title, deleted: false });

        return meta;
    });

    return savedMeta(meta.id, meta);
}

export async function movePageToPath(actor: T.Actor, id: string, parentPath: string, user: User): Promise<SavedPageMeta> {
    const moved = await moveToParentPath(actor, id, parentPath, user);

    // Read after the transaction, which indexed the moved pages once its queue was released (ADR 0025 R6).
    return savedMeta(id, moved);
}

/** movePageToPath's write: it joins an open transaction (an undo). Returns the page as the transaction left it. */
export async function moveToParentPath(actor: T.Actor, id: string, parentPath: string, user: User): Promise<PageMeta> {
    return store.transaction(async () => {
        const node = await store.node(id);

        if (!node || node.deleted)
            store.missing();
        await assertAgentWriteAllowed(actor, node.space!, parentPath);
        const parent = await parentFor({ space: node.space!, parentPath }, actor);
        await move(actor, id, parent.id, user, storage.normalizeDirParam(parentPath));

        return storage.toPageMeta(await storage.requireEntry(id));
    });
}

/** Copies allocate their root before writing and admit every copied descendant. */
export async function createWrittenPage(actor: T.Actor, space: string, parentPath: string, write: () => Promise<PageMeta>): Promise<SavedPageMeta> {
    const meta = await store.transaction(async () => {
        await assertAgentWriteAllowed(actor, space, parentPath);
        const parent = await parentFor({ space, parentPath }, actor);
        const before = new Set((await storage.listEntries(space)).map(e => e.id));
        const nat = await store.fresh('node');
        await store.apply(actor, { $: 'CreatePage', parent: await store.id('node', parent.id) });
        const meta = await write();
        await store.bind('node', meta.id, nat);
        await store.saveNode({ id: meta.id, parent: parent.id, type: 'page', space, path: meta.path, name: meta.title, deleted: false });
        await admitIndexedTree(actor, space, new Set((await storage.listEntries(space)).filter(e => !before.has(e.id)).map(e => e.id)));

        return meta;
    });

    return savedMeta(meta.id, meta);
}

/**
 * A slug rename is a structural write: it keeps the node's id and parent, so
 * its authorization event is a move to the same parent, committed in the same
 * transaction as the new paths, revs and versions (rules 12, 15).
 */
export async function renamePage(actor: T.Actor, id: string, slug: string, user: User): Promise<SavedPageMeta> {
    const renamed = await store.transaction(async () => {
        const node = await store.node(id);

        if (!node || node.deleted)
            store.missing();
        await store.apply(actor, { $: 'MoveResource', id: await store.id('node', id), destination: await store.id('node', node.parent!) });
        await assertNoAgentInSubtree(actor, descendants((await store.current()).nodes.filter(n => !n.deleted), id));

        return collab.renamePageSlug(id, slug);
    });

    return savedMeta(id, renamed);
}
