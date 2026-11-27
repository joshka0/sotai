/**
 * Architecture diagram candidate: check it, then render it as a Markdown
 * Mermaid `architecture-beta` block plus a source list.
 *
 * An agent fills the candidate (nodes, edges, groups, a source for every
 * node). It never writes Mermaid. This unit rejects a bad candidate with
 * errors precise enough for the agent to repair it, and it writes the Mermaid
 * text from fixed templates, so candidate text never becomes diagram syntax.
 *
 * Pure: no clock, I/O or randomness. It only checks the shape of each source;
 * it does not check that the file or page exists.
 */
import { architectureIcon } from './diagramIcons.js';

export const ARCH_LIMITS = { nodes: 60, edges: 120, groups: 12, groupDepth: 3, label: 60, source: 200 } as const;

export const ARCH_SIDES = ['L', 'R', 'T', 'B'] as const;

export type ArchSide = (typeof ARCH_SIDES)[number];

export interface ArchGroup {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  readonly parent?: string;
}

export interface ArchNode {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  readonly group?: string;
  /** A `https://` URL, or `path` / `path:line` in the repository. */
  readonly source: string;
}

export interface ArchEdge {
  readonly from: string;
  readonly to: string;
  /** Side of `from` the line leaves. Default `R`. */
  readonly fromSide?: ArchSide;
  /** Side of `to` the line enters. Default `L`. */
  readonly toSide?: ArchSide;
  /** Draw an arrow head at `to`. Default false. */
  readonly arrow?: boolean;
}

export interface ArchDiagram {
  readonly groups: readonly ArchGroup[];
  readonly nodes: readonly ArchNode[];
  readonly edges: readonly ArchEdge[];
}

export interface ArchError {
  /** JSON path of the problem, for example `nodes[2].icon`. */
  readonly at: string;
  readonly message: string;
}

export type ArchResult =
  | { readonly ok: true; readonly diagram: ArchDiagram; readonly markdown: string }
  | { readonly ok: false; readonly errors: readonly ArchError[] };

const ID = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;

/** Words the Mermaid architecture grammar reads as keywords. */
const RESERVED_IDS: ReadonlySet<string> = new Set(['group', 'service', 'junction', 'in', 'architecture', 'beta']);

/** Characters that end or change a Mermaid label or line. */
const LABEL_FORBIDDEN = /[\[\]()"`<>{}\\|:]|[\u0000-\u001f\u007f]/;

const SOURCE_URL = /^https:\/\/[^\s]+$/;

const SOURCE_PATH = /^(?!\/)(?!.*\.\.)[A-Za-z0-9_@.\-/]+(:[1-9][0-9]*)?$/;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function checkId(errors: ArchError[], at: string, value: unknown): value is string {
  if (typeof value !== 'string' || !ID.test(value)) {
    errors.push({ at, message: 'id must be 1-32 letters, digits or underscores, starting with a letter' });

    return false;
  }

  if (RESERVED_IDS.has(value.toLowerCase())) {
    errors.push({ at, message: `id "${value}" is a Mermaid keyword; choose another` });

    return false;
  }

  return true;
}

function checkLabel(errors: ArchError[], at: string, value: unknown): value is string {
  if (typeof value !== 'string' || value.trim() === '') {
    errors.push({ at, message: 'label must be a non-empty string' });

    return false;
  }

  if (value.length > ARCH_LIMITS.label) {
    errors.push({ at, message: `label has ${value.length} characters; the limit is ${ARCH_LIMITS.label}` });

    return false;
  }

  if (LABEL_FORBIDDEN.test(value)) {
    errors.push({ at, message: 'label must not contain brackets, parentheses, quotes, backticks, < > { } \\ | : or control characters' });

    return false;
  }

  return true;
}

function checkIcon(errors: ArchError[], at: string, value: unknown): value is string {
  if (typeof value !== 'string' || architectureIcon(value) === null) {
    errors.push({ at, message: `icon ${JSON.stringify(value)} is not in the icon table (plain names, azure:<name>, or aws:<name> where installed)` });

    return false;
  }

  return true;
}

function checkSource(errors: ArchError[], at: string, value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > ARCH_LIMITS.source || !(SOURCE_URL.test(value) || SOURCE_PATH.test(value))) {
    errors.push({ at, message: 'source must be an https:// URL or a repository path like src/app.ts or src/app.ts:42 (no leading /, no ..)' });

    return false;
  }

  return true;
}

function checkSide(errors: ArchError[], at: string, value: unknown): void {
  if (value !== undefined && !ARCH_SIDES.includes(value as ArchSide)) errors.push({ at, message: `side must be one of ${ARCH_SIDES.join(', ')}` });
}

function listOf(errors: ArchError[], at: string, value: unknown, max: number): readonly unknown[] {
  if (value === undefined) return [];

  if (!Array.isArray(value)) {
    errors.push({ at, message: 'must be an array' });

    return [];
  }

  if (value.length > max) errors.push({ at, message: `has ${value.length} items; the limit is ${max}` });

  return value.slice(0, max);
}

/** Check an unknown candidate. On success the result carries the diagram and its Markdown. */
export function checkArchDiagram(input: unknown): ArchResult {
  const errors: ArchError[] = [];

  if (!isRecord(input)) return { ok: false, errors: [{ at: '', message: 'candidate must be an object with nodes, edges and optional groups' }] };

  const groupIds = new Set<string>();
  const nodeIds = new Set<string>();
  const groups: ArchGroup[] = [];
  const nodes: ArchNode[] = [];
  const edges: ArchEdge[] = [];

  listOf(errors, 'groups', input.groups, ARCH_LIMITS.groups).forEach((raw, i) => {
    const at = `groups[${i}]`;

    if (!isRecord(raw)) return void errors.push({ at, message: 'must be an object' });
    const idOk = checkId(errors, `${at}.id`, raw.id);
    const labelOk = checkLabel(errors, `${at}.label`, raw.label);

    if (raw.icon !== undefined) checkIcon(errors, `${at}.icon`, raw.icon);

    if (idOk) {
      if (groupIds.has(raw.id as string)) errors.push({ at: `${at}.id`, message: `duplicate id "${raw.id as string}"` });
      groupIds.add(raw.id as string);
    }

    if (idOk && labelOk) {
      groups.push({
        id: raw.id as string,
        label: raw.label as string,
        ...(typeof raw.icon === 'string' ? { icon: raw.icon } : {}),
        ...(typeof raw.parent === 'string' ? { parent: raw.parent } : {}),
      });
    }
  });

  // Parents resolve against all groups, so a child may come before its parent.
  const parentOf = new Map(groups.map((g) => [g.id, g.parent]));
  groups.forEach((g, i) => {
    if (g.parent === undefined) return;

    if (!groupIds.has(g.parent)) return void errors.push({ at: `groups[${i}].parent`, message: `unknown group "${g.parent}"` });
    let depth = 2; // this group, its parent

    for (let p = parentOf.get(g.parent); p !== undefined && depth <= ARCH_LIMITS.groups; p = parentOf.get(p)) depth += 1;

    if (depth > ARCH_LIMITS.groupDepth) errors.push({ at: `groups[${i}].parent`, message: `groups nest ${depth} deep or form a cycle; the limit is ${ARCH_LIMITS.groupDepth}` });
  });

  listOf(errors, 'nodes', input.nodes, ARCH_LIMITS.nodes).forEach((raw, i) => {
    const at = `nodes[${i}]`;

    if (!isRecord(raw)) return void errors.push({ at, message: 'must be an object' });
    const idOk = checkId(errors, `${at}.id`, raw.id);
    const labelOk = checkLabel(errors, `${at}.label`, raw.label);
    const iconOk = checkIcon(errors, `${at}.icon`, raw.icon);
    const sourceOk = checkSource(errors, `${at}.source`, raw.source);

    if (raw.group !== undefined && !(typeof raw.group === 'string' && groupIds.has(raw.group))) errors.push({ at: `${at}.group`, message: `unknown group ${JSON.stringify(raw.group)}` });

    if (idOk) {
      const id = raw.id as string;

      if (nodeIds.has(id) || groupIds.has(id)) errors.push({ at: `${at}.id`, message: `duplicate id "${id}"` });
      nodeIds.add(id);
    }

    if (idOk && labelOk && iconOk && sourceOk) {
      nodes.push({ id: raw.id as string, label: raw.label as string, icon: raw.icon as string, source: raw.source as string, ...(typeof raw.group === 'string' ? { group: raw.group } : {}) });
    }
  });

  listOf(errors, 'edges', input.edges, ARCH_LIMITS.edges).forEach((raw, i) => {
    const at = `edges[${i}]`;

    if (!isRecord(raw)) return void errors.push({ at, message: 'must be an object' });

    for (const end of ['from', 'to'] as const) {
      if (typeof raw[end] !== 'string' || !nodeIds.has(raw[end])) errors.push({ at: `${at}.${end}`, message: `unknown node ${JSON.stringify(raw[end])}; edges join node ids, not groups` });
    }

    checkSide(errors, `${at}.fromSide`, raw.fromSide);
    checkSide(errors, `${at}.toSide`, raw.toSide);

    if (raw.arrow !== undefined && typeof raw.arrow !== 'boolean') errors.push({ at: `${at}.arrow`, message: 'must be true or false' });

    if (raw.from === raw.to) errors.push({ at, message: 'an edge must join two different nodes' });

    if (typeof raw.from === 'string' && typeof raw.to === 'string') {
      edges.push({
        from: raw.from,
        to: raw.to,
        ...(raw.fromSide !== undefined ? { fromSide: raw.fromSide as ArchSide } : {}),
        ...(raw.toSide !== undefined ? { toSide: raw.toSide as ArchSide } : {}),
        ...(raw.arrow === true ? { arrow: true } : {}),
      });
    }
  });

  if (nodes.length === 0 && errors.length === 0) errors.push({ at: 'nodes', message: 'needs at least one node' });

  if (errors.length > 0) return { ok: false, errors };

  const diagram: ArchDiagram = { groups, nodes, edges };

  return { ok: true, diagram, markdown: renderArchMarkdown(diagram) };
}

/** Mermaid text from a checked diagram. Every value was checked, so templates only join them. */
export function renderArchMermaid(d: ArchDiagram): string {
  const lines = ['architecture-beta'];

  for (const g of d.groups) lines.push(`    group ${g.id}${g.icon ? `(${g.icon})` : ''}[${g.label}]${g.parent ? ` in ${g.parent}` : ''}`);

  for (const n of d.nodes) lines.push(`    service ${n.id}(${n.icon})[${n.label}]${n.group ? ` in ${n.group}` : ''}`);

  for (const e of d.edges) lines.push(`    ${e.from}:${e.fromSide ?? 'R'} ${e.arrow ? '-->' : '--'} ${e.toSide ?? 'L'}:${e.to}`);

  return lines.join('\n');
}

/** A Mermaid fence followed by one list item per node and its source. */
export function renderArchMarkdown(d: ArchDiagram): string {
  const sources = d.nodes.map((n) => `- ${n.label}: ${n.source}`);

  return ['```mermaid', renderArchMermaid(d), '```', '', 'Sources', '', ...sources, ''].join('\n');
}
