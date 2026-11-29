/** Project readable node ids to live spaces without granting a role on the space. */
export function guestSpaceSlugs(
  nodes: ReadonlyArray<{ id: string; type: string; space: string | null; path: string; deleted: boolean }>,
  readable: ReadonlySet<string>,
): string[] {
  const spaces = new Set(nodes.filter(node => node.type === 'space' && !node.deleted).map(node => node.id));

  return [...new Set(nodes.flatMap(node => !node.deleted && node.space !== null && spaces.has(node.space)
    && (node.type === 'page' || node.type === 'folder') && readable.has(node.id)
    && node.path !== '.agent' && !node.path.startsWith('.agent/') ? [node.space] : []))];
}

const nodeRoles = ['viewer', 'commenter', 'editor', 'manager'] as const;

/**
 * A guest's entries in a space: the top-level nodes of their guest tree, in tree order, each with the role the
 * kernel's recheck gives (1 viewer .. 4 manager) and, for a folder, the kernel's Create check. A node the recheck
 * gives no role is left out; the tree builder never shows one, so this only guards a race between the two reads.
 */
export function guestEntries(
  top: ReadonlyArray<{ id: string; kind: string; path: string; title: string }>,
  roleOf: (id: string) => number,
  mayCreate: (id: string) => boolean,
): Array<{ id: string; kind: 'folder' | 'page'; path: string; title: string; role: (typeof nodeRoles)[number]; canCreate: boolean }> {
  return top.flatMap(node => {
    const role = nodeRoles[roleOf(node.id) - 1];

    if (!role) return [];
    const kind = node.kind === 'folder' ? 'folder' as const : 'page' as const;

    return [{ id: node.id, kind, path: node.path, title: node.title, role, canCreate: kind === 'folder' && mayCreate(node.id) }];
  });
}
