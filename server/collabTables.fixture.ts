import * as Y from "yjs";
import * as collab from "./collab.js";
import type { TableColumn, TableDoc, TableRow } from "../shared/contracts.js";

export const COLUMNS: TableColumn[] = [
  { id: 'week', name: 'Week', type: 'select', options: [{ value: 'W8', color: 'blue' }, { value: 'W9', color: 'green' }] },
  { id: 'owner', name: 'Owner', type: 'text' },
  { id: 'goal', name: 'Goal', type: 'longtext' },
  { id: 'done', name: 'Done', type: 'checkbox' },
  { id: 'status', name: 'Status', type: 'status', options: [{ value: 'TODO', color: 'gray' }, { value: 'DONE', color: 'green' }] },
];

export function row(id: string, week: string, owner: string, goal: string, done: boolean, status: string): TableRow {
  return { id, values: { week, owner, goal, done, status } };
}

export function fixtureDoc(id = '01jcxyz8q0w3m4e5r6'): TableDoc {
  return {
    meta: { id, version: 1, rowIds: 'column' },
    head: '# Weekly Plan\n\nIntro prose.\n\n',
    tail: '\nTrailing prose.\n',
    columns: COLUMNS.map((c) => ({ ...c })),
    views: [
      {
        id: 'all',
        name: 'All records',
        columns: { hidden: [], order: [], width: {} },
        sort: [],
        filter: { op: 'and', rules: [] },
        frozen: 0,
        rowHeight: 'short',
      },
    ],
    rows: [
      row('r0000001', 'W8', 'sk', 'Ship the thing', false, 'TODO'),
      row('r0000002', 'W8', 'va', 'Review the other thing', false, 'TODO'),
      row('r0000003', 'W9', 'sk', 'Plan next week', true, 'DONE'),
    ],
  };
}

export function seededYDoc(doc: TableDoc = fixtureDoc()): Y.Doc {
  const ydoc = new Y.Doc();
  ydoc.transact(() => {
    collab.seedTableYDoc(ydoc, doc);
    collab.tableRoots(ydoc).meta.set('seeded', true);
  });

  return ydoc;
}

export function fork(base: Y.Doc): Y.Doc {
  const d = new Y.Doc();
  Y.applyUpdate(d, Y.encodeStateAsUpdate(base));

  return d;
}

export function sync(a: Y.Doc, b: Y.Doc): void {
  const fromA = Y.encodeStateAsUpdate(a);
  const fromB = Y.encodeStateAsUpdate(b);
  Y.applyUpdate(a, fromB);
  Y.applyUpdate(b, fromA);
}

export function rowById(doc: TableDoc, id: string): TableRow {
  const r = doc.rows.find((x) => x.id === id);

  if (!r) throw new Error(`no row ${id}`);

  return r;
}

export const CLIENT_A = 'client-a';

export const CLIENT_B = 'client-b';

export function buildRowLike(id: string, owner: string): Y.Map<unknown> {
  const m = new Y.Map<unknown>();
  m.set('id', id);
  m.set('week', 'W9');
  m.set('owner', owner);
  m.set('goal', new Y.Text());
  m.set('done', false);
  m.set('status', 'TODO');

  return m;
}
