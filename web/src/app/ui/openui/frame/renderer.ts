// Runs ONLY inside the sandboxed answer frame (ADR 0048): origin "null", a meta
// CSP with connect-src 'none'. It is bundled by web/vite-plugins/openuiFrame.ts
// and inlined into the frame's srcdoc; nothing on the application page imports it.
//
// The program is model output. It is parsed against the shared catalogue and
// drawn with DOM calls and textContent only: no innerHTML, no eval, no URL that
// the frame loads. Query, Mutation and actions have no tool provider, so they
// never run (G07).
import { createParser, createStore, evaluate, type ElementNode, type EvaluationContext } from '@openuidev/lang-core';
import { OPENUI_LIMITS, OPENUI_ROOT, openuiCatalogue, openuiRenderMessageSchema, type OpenuiFrameMessage } from '@shared/assistantOpenui';

type Outgoing = OpenuiFrameMessage extends infer M ? (M extends { id: number } ? Omit<M, 'id'> : never) : never;

let seq = 0;

const send = (message: Outgoing) => {
  // The parent is the application page. From an opaque origin the frame cannot
  // name a target origin; the message carries nothing the program did not hold.
  parent.postMessage({ id: ++seq, ...message }, '*');
};

const parser = createParser(openuiCatalogue.toJSONSchema(), OPENUI_ROOT);

const store = createStore();

/** Draws the current program again; set once the program has rendered. */
let redraw = () => {};

const ctx: EvaluationContext = { getState: (name) => store.get(name), resolveRef: () => undefined };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);

  if (className) node.className = className;

  if (text !== undefined) node.textContent = text;

  return node;
};

const isElement = (v: unknown): v is ElementNode => !!v && typeof v === 'object' && (v as ElementNode).type === 'element';

const isAst = (v: unknown): v is { k: string } => !!v && typeof v === 'object' && typeof (v as { k?: unknown }).k === 'string';

/** A prop's current value: AST nodes ($variables, operators) are evaluated against the store. */
function value(v: unknown): unknown {
  if (isAst(v)) {
    try {
      return evaluate(v as never, ctx);
    } catch {
      return null;
    }
  }

  if (Array.isArray(v)) return v.map(value);

  return v;
}

const text = (v: unknown): string => {
  const x = value(v);

  return typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean' ? String(x) : '';
};

const list = (v: unknown): unknown[] => {
  const x = value(v);

  return Array.isArray(x) ? x : [];
};

function draw(node: unknown, depth: number): Node {
  if (!isElement(node) || depth > OPENUI_LIMITS.maxDepth) return document.createTextNode('');
  const p = node.props;

  switch (node.typeName) {
    case 'Answer': {
      const box = el('div', 'answer');

      for (const child of list(p.children)) box.append(draw(child, depth + 1));

      return box;
    }

    case 'Heading':
      return el('h3', 'heading', text(p.text));
    case 'Text':
      return el('p', 'text', text(p.text));
    case 'Table': {
      const wrap = el('div', 'table-wrap');
      const table = el('table');
      const head = el('tr');

      for (const c of list(p.columns)) head.append(el('th', undefined, text(c)));
      table.append(el('thead'), el('tbody'));
      table.tHead!.append(head);
      const rows = list(p.rows);

      for (const r of rows.slice(0, OPENUI_LIMITS.maxTableRows)) {
        const tr = el('tr');

        for (const c of Array.isArray(r) ? r : []) tr.append(el('td', undefined, text(c)));
        table.tBodies[0].append(tr);
      }

      wrap.append(table);

      if (rows.length > OPENUI_LIMITS.maxTableRows) wrap.append(el('p', 'note', `${rows.length - OPENUI_LIMITS.maxTableRows} more rows not shown`));

      return wrap;
    }

    case 'BarChart': {
      const fig = el('figure', 'chart');
      fig.append(el('figcaption', undefined, text(p.title)));
      const labels = list(p.labels).slice(0, OPENUI_LIMITS.maxChartBars);
      const values = list(p.values).map((x) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0));
      const max = Math.max(1, ...values.slice(0, labels.length));
      labels.forEach((label, i) => {
        const row = el('div', 'bar-row');
        const bar = el('span', 'bar');
        bar.style.width = `${(100 * (values[i] ?? 0)) / max}%`;
        const track = el('span', 'bar-track');
        track.append(bar);
        row.append(el('span', 'bar-label', text(label)), track, el('span', 'bar-value', String(values[i] ?? 0)));
        fig.append(row);
      });

      return fig;
    }

    case 'Choice': {
      const group = el('div', 'choice');
      group.setAttribute('role', 'group');
      const label = text(p.label);
      group.setAttribute('aria-label', label);
      group.append(el('span', 'choice-label', label));
      const raw = p.value as { k?: string; n?: string } | undefined;
      const bound = raw?.k === 'StateRef' && typeof raw.n === 'string' ? raw.n : null;
      const current = text(p.value);

      for (const option of list(p.options)) {
        const o = text(option);
        const b = el('button', o === current ? 'on' : undefined, o);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(o === current));
        b.onclick = () => {
          if (bound) store.set(bound, o);
          redraw();
        };

        group.append(b);
      }

      return group;
    }

    case 'PageLink': {
      const b = el('button', 'link', text(p.title));
      b.type = 'button';
      // The application decides: it shows the full URL and opens only http(s) after a click.
      b.onclick = () => send({ method: 'openLink', params: { url: text(p.url).slice(0, 2048) } });

      return b;
    }

    default:
      return document.createTextNode('');
  }
}

function fail(reason: string) {
  document.body.dataset.state = 'failed';
  send({ method: 'failed', params: { reason } });
}

let rendered = false;

addEventListener('message', (event) => {
  // Only the application page may feed the frame, and only once.
  if (event.source !== parent || rendered) return;
  const parsed = openuiRenderMessageSchema.safeParse(event.data);

  if (!parsed.success) return;
  rendered = true;
  const { program, theme } = parsed.data;
  document.documentElement.dataset.theme = theme;
  let root: ElementNode | null;

  try {
    const result = parser.parse(program);

    // The fence is closed, so a truncated program is broken model output, not a stream in progress (G12).
    if (result.meta.incomplete) return fail('incomplete');
    root = result.root;
    store.initialize(result.stateDeclarations, {});
  } catch {
    return fail('parse');
  }

  if (!root) return fail('empty');
  const out = document.getElementById('answer')!;
  redraw = () => out.replaceChildren(draw(root, 0));
  redraw();

  if (!out.textContent?.trim() && !out.querySelector('button')) return fail('empty');
  document.body.dataset.state = 'rendered';
  const report = () => send({ method: 'resize', params: { height: Math.ceil(document.documentElement.scrollHeight) } });
  new ResizeObserver(report).observe(document.body);
  report();
});

send({ method: 'ready' });
