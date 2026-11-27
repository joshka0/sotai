import { OPENUI_FENCE_LANG, openuiCatalogue } from '../../shared/assistantOpenui.js';

/**
 * ADR 0048: the prompt section that teaches the model interactive answers. It
 * is on only when the instance sets ASSISTANT_INTERACTIVE_ANSWERS and the run
 * is a signed-in run; a public-site run never gets it.
 */
export function interactiveAnswersEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return ['1', 'true', 'yes', 'on'].includes((env.ASSISTANT_INTERACTIVE_ANSWERS ?? '').trim().toLowerCase());
}

/** `Table(columns: string[], rows: string[][])`-style lines, from the shared catalogue so prompt and parser agree. */
function signatures(): string[] {
  return Object.values(openuiCatalogue.components).map((component) => {
    const shape = (component.props as unknown as { shape: Record<string, { safeParse(v: unknown): { success: boolean } }> }).shape;
    const args = Object.keys(shape).map((key) => (shape[key].safeParse(undefined).success ? `${key}?` : key));

    return `- \`${component.name}(${args.join(', ')})\` — ${component.description}`;
  });
}

let cached: string | null = null;

export function interactiveAnswersSection(): string {
  cached ??= [
    '## Interactive answers',
    '',
    `When a table, a bar chart or a choice shows the answer better than text, add ONE fenced block with the info string \`${OPENUI_FENCE_LANG}\` to your normal Markdown answer. Keep the explanation in Markdown outside the block. Most answers need no block.`,
    '',
    'Inside the block write OpenUI Lang:',
    '- one statement per line: `name = Component(arg1, arg2)`; arguments are positional, in the order below;',
    '- the first line is `root = Answer([...])`, and every other name must be used by root or by a name root uses;',
    '- strings in double quotes, numbers bare, lists in `[...]`;',
    '- `$name = "value"` declares state: a Choice writes it, and a Text can show it, e.g. `Text("Selected: " + $space)`.',
    '',
    'Components (use no others):',
    ...signatures(),
    '',
    'Rules:',
    '- Never write HTML, Markdown, script or CSS inside the block: it shows as plain text.',
    '- Put only facts from your tools or the conversation into the block, as in a Markdown answer.',
    '- Nothing in the block can fetch data or change anything: no Query, Mutation or actions.',
    '- PageLink takes an absolute http(s) URL. The reader confirms before it opens.',
    '',
    'Example:',
    '',
    `\`\`\`${OPENUI_FENCE_LANG}`,
    'root = Answer([h, chart, tbl])',
    'h = Heading("Open tasks by space")',
    'chart = BarChart("Open tasks", ["Engineering", "Support"], [12, 7])',
    'tbl = Table(["Space", "Open"], [["Engineering", "12"], ["Support", "7"]])',
    '```',
  ].join('\n');

  return cached;
}
