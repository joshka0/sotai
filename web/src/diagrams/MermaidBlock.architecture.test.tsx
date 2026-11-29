// @vitest-environment jsdom
/**
 * Architecture diagrams on a page (ADR 0031): Mermaid `architecture-beta` blocks draw the fixed icon table, an unknown
 * icon name draws an empty tile, diagram text never reaches the icon markup, and other diagram types are left alone.
 * The export draws the same table (server/export/peleExport.gate.ts, check 5a).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { renderAsync } from 'pele/lazy';
import { MermaidBlock } from './MermaidBlock';
import { architectureIcon } from '@shared/diagramIcons';

const ARCHITECTURE = `architecture-beta
  group platform(cloud)[Platform]
  service api(server)[Orders API] in platform
  service db(database)[Orders DB] in platform
  service files(disk)[Invoices] in platform
  api:R -- L:db
  db:R -- L:files`;

/** Services whose icon name is not in the table, as `architecture-beta` lets an author write it. */
const UNKNOWN_NAMES = ['aws:s3', 'logos:aws-aurora', 'Cloud', '__proto__', 'constructor', 'toString', 'hasOwnProperty'];

const UNKNOWN = `architecture-beta\n${UNKNOWN_NAMES.map((name, n) => `  service s${n}(${name})[Service ${n}]`).join('\n')}`;

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

async function renderBlock(code: string): Promise<HTMLElement> {
  const { container } = render(<MermaidBlock code={code} />);
  await waitFor(() => expect(container.querySelector('.sotai-diagram:not([hidden]) svg')).not.toBeNull(), { timeout: 10_000 });

  return container.querySelector<HTMLElement>('.sotai-diagram')!;
}

/** The markup of every icon Pele placed, keyed by position: what the author's icon name resolved to. */
function iconDrawings(root: ParentNode): string[] {
  return [...root.querySelectorAll('svg.pele-icon')].map((icon) => icon.innerHTML);
}

/** Pele ids and references to them hold the per-render prefix, which differs between two renders of one source. */
function withoutIds(svg: string): string {
  return svg.replace(/(?<![\w-])(id|href)="[^"]*"/g, '').replace(/url\(#[^)]*\)/g, '');
}

describe('MermaidBlock: architecture-beta icons', () => {
  it('draws the shared table icon in every service and in the group, in the text colour so a theme switch recolours it', async () => {
    const diagram = await renderBlock(ARCHITECTURE);

    for (const name of ['cloud', 'server', 'database', 'disk']) {
      const slot = diagram.querySelector(`svg.pele-icon[data-icon="${name}"]`);
      expect(slot, `no tile for icon "${name}"`).not.toBeNull();
      // The export gate checks the same markup, so page and export draw one table. innerHTML on both sides: the same serialisation.
      const expected = document.createElement('div');
      expected.innerHTML = architectureIcon(name)!;
      expect(slot!.innerHTML, `the page does not draw the shared "${name}" icon`).toBe(expected.innerHTML);
      expect(slot!.querySelector('svg')!.getAttribute('stroke')).toBe('currentColor');
    }

    // A hard-coded colour would stay black on the dark theme.
    const colours = [...diagram.querySelectorAll('svg.pele-icon *')].flatMap((el) => [el.getAttribute('stroke'), el.getAttribute('fill')]);
    expect(colours.filter((c): c is string => c !== null && c !== 'none' && c !== 'currentColor')).toEqual([]);
  });

  it('draws an empty tile, and nothing else, for a name that is not in the table', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const diagram = await renderBlock(UNKNOWN);

    expect(diagram.querySelectorAll('.pele-service')).toHaveLength(UNKNOWN_NAMES.length);
    // Every tile has its icon slot, and every slot is empty: no inherited property, no fallback icon.
    expect(iconDrawings(diagram)).toEqual(UNKNOWN_NAMES.map(() => ''));
    expect(diagram.textContent).not.toMatch(/function|native code|\[object|undefined|null/);
    // The tile asks for no image and no network.
    expect(diagram.querySelector('img, image, script, foreignObject, [href], [src]')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('keeps a label that holds HTML as text and adds no element or event handler to the diagram', async () => {
    const diagram = await renderBlock(
      'architecture-beta\n  service api(server)[<img src=x onerror=alert(1)>]\n  service db(database)[</text><script>alert(1)</script>]',
    );

    expect(diagram.querySelector('img, script, foreignObject, style')).toBeNull();
    const handlers = [...diagram.querySelectorAll('*')].flatMap((el) => el.getAttributeNames().filter((attr) => attr.startsWith('on')));
    expect(handlers).toEqual([]);
  });
});

describe('MermaidBlock: diagrams that do not draw table icons', () => {
  // `fa:cloud` and `fa:fa-car` are Font Awesome names Pele asks the icon option about; the table must not answer them.
  const OTHER_DIAGRAMS: Record<string, string> = {
    flowchart: 'flowchart LR\n  A[fa:fa-car Car] --> B[fa:fa-database Orders DB]\n  C@{ icon: "fa:cloud", form: "square", label: "Cloud" }',
    sequence: 'sequenceDiagram\n  actor Customer\n  participant Shop\n  Customer->>Shop: Place order',
    er: 'erDiagram\n  CUSTOMER ||--o{ ORDER : places',
  };

  it.each(Object.entries(OTHER_DIAGRAMS))('renders a %s exactly as Pele does without the icons option', async (_type, code) => {
    const diagram = await renderBlock(code);

    const { svg } = await renderAsync(code, {
      idPrefix: 'reference',
      fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    });

    // Same serialisation on both sides: the page DOM writes `<path></path>`, Pele writes `<path/>`.
    const reference = document.createElement('div');
    reference.innerHTML = svg;
    expect(withoutIds(diagram.innerHTML)).toBe(withoutIds(reference.innerHTML));
  });
});
