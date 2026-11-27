/** Shared candidates and helpers for the archDiagram.*.pure.test.ts files. */
import { checkArchDiagram, type ArchError } from './archDiagram.pure';

export const node = (id: string, extra: Record<string, unknown> = {}) => ({ id, label: `Service ${id}`, icon: 'server', source: `src/${id}.ts:10`, ...extra });

export const valid = () => ({
  groups: [
    { id: 'platform', label: 'Platform', icon: 'cloud' },
    { id: 'data', label: 'Data tier', parent: 'platform' },
  ],
  nodes: [
    node('web', { label: 'Web app', icon: 'app', source: 'web/src/main.tsx' }),
    node('api', { label: 'Orders API', icon: 'api', group: 'platform', source: 'server/orders.ts:42' }),
    node('db', { label: 'Orders DB', icon: 'database', group: 'data', source: 'https://example.com/docs/orders-db?x=1' }),
  ],
  edges: [{ from: 'web', to: 'api' }, { from: 'api', to: 'db', fromSide: 'B', toSide: 'T', arrow: true }],
});

/** Run the checker and return its errors; fails the test if the candidate passed. */
export function errorsOf(input: unknown): readonly ArchError[] {
  const result = checkArchDiagram(input);

  if (result.ok) throw new Error(`expected errors, got Markdown:\n${result.markdown}`);

  return result.errors;
}

export const pathsOf = (input: unknown) => errorsOf(input).map((e) => e.at);

export const withNodes = (nodes: unknown[], rest: Record<string, unknown> = {}) => ({ nodes, ...rest });

export function markdownOf(input: unknown): string {
  const result = checkArchDiagram(input);

  if (!result.ok) throw new Error(`expected a pass, got ${JSON.stringify(result.errors)}`);

  return result.markdown;
}

/** The lines inside the Mermaid fence. */
export const mermaidOf = (markdown: string) => markdown.split('```mermaid\n')[1].split('\n```')[0].split('\n');
