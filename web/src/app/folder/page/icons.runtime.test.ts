// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ClipboardList, Database, FileText, FileType2, Folder, LayoutDashboard, Presentation, Sheet, Table2, type LucideIcon } from 'lucide-react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import i18next from 'i18next';
import { client, node } from './acceptance.steps';
import { json, serve, startFolder } from './runtime.steps';

const handles: ReturnType<typeof startFolder>[] = [];

beforeEach(async () => { await i18next.changeLanguage('en'); });

afterEach(() => { for (const handle of handles.splice(0)) handle.dispose(); vi.unstubAllGlobals(); });

/** The drawn shapes of an svg: one line per child, its tag and its sorted attributes. */
const shapes = (svg: Element) => [...svg.children].map(child => `${child.tagName.toLowerCase()} ${[...child.attributes].map(a => `${a.name}=${a.value}`).sort().join(' ')}`);

const lucide = (Icon: LucideIcon) => {
  const holder = document.createElement('div'); holder.innerHTML = renderToStaticMarkup(createElement(Icon));

  return shapes(holder.querySelector('svg')!);
};

// The React listing drew these glyphs: the oracle for what each kind of entry must show.
const expected: ReadonlyArray<readonly [string, string, LucideIcon]> = [
  ['Quarterly plan', 'page', FileText], ['Roadmap', 'board', LayoutDashboard], ['Budget', 'table', Table2], ['Intake', 'form', ClipboardList],
  ['Spec', 'pdf', FileType2], ['People', 'base', Database], ['Contract', 'docx', FileText], ['Ledger', 'xlsx', Sheet], ['Pitch', 'pptx', Presentation], ['Archive', 'folder', Folder],
];

test('FV-09 every kind of entry draws the glyph the React listing drew, and office formats keep their own', async () => {
  const kinds = [
    node({ id: 'k1', path: 'k/plan.md', title: 'Quarterly plan', order: 1 }),
    node({ id: 'k2', path: 'k/roadmap.excalidraw.svg', kind: 'board', title: 'Roadmap', order: 2 }),
    node({ id: 'k3', path: 'k/budget.table.md', kind: 'table', title: 'Budget', order: 3 }),
    node({ id: 'k4', path: 'k/intake.form.md', kind: 'form', title: 'Intake', order: 4 }),
    node({ id: 'k5', path: 'k/spec.pdf', kind: 'pdf', title: 'Spec', order: 5 }),
    node({ id: 'k6', path: 'k/people.base', kind: 'base', title: 'People', order: 6 }),
    node({ id: 'k7', path: 'k/contract.docx', kind: 'office', title: 'Contract', order: 7 }),
    node({ id: 'k8', path: 'k/ledger.xlsx', kind: 'office', title: 'Ledger', order: 8 }),
    node({ id: 'k9', path: 'k/pitch.pptx', kind: 'office', title: 'Pitch', order: 9 }),
    node({ id: 'dir:k/archive', path: 'k/archive', kind: 'folder', title: 'Archive', order: 10 }),
  ];

  serve({ 'GET /api/spaces/eng/tree': () => json({ tree: [node({ id: 'dir:k', path: 'k', kind: 'folder', title: 'Kinds', children: kinds })] }) });
  handles.push(startFolder(client(), { space: 'eng', path: 'k' }));
  await screen.findByRole('heading', { level: 1, name: 'Kinds' });
  const drawn = new Map<string, string[]>();

  for (const [name, kind, Icon] of expected) {
    const svg = screen.getByRole('button', { name }).querySelector('svg');
    expect(svg, `${kind} row has an icon`).not.toBeNull();
    expect(shapes(svg!), `${kind} row icon`).toEqual(lucide(Icon));
    drawn.set(kind, shapes(svg!));
  }

  expect(new Set(['xlsx', 'pptx', 'pdf', 'folder', 'table', 'board'].map(kind => drawn.get(kind)!.join('|'))).size).toBe(6);
});
