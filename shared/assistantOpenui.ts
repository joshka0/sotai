import { createLibrary, defineComponent } from '@openuidev/lang-core';
import { z } from 'zod';

// ---------- Interactive Ask AI answers (ADR 0048), 12.11.2026 — the orchestrator's contract ----------
// An assistant answer may hold one or more ```openui fences. The text inside
// one fence is a "program" in OpenUI Lang. It is model output: data, never
// code. Only the shared frame module (web/src/app/ui/openui/) parses and draws
// it, inside a sandboxed frame. No component here takes HTML, style, script,
// or a URL that the frame would load.

export { OPENUI_FENCE_LANG } from './assistantAnswerSegments.js';

/** The exact @openuidev/lang-core version; the server prompt and the frame parser must agree. */
export const OPENUI_LANG_CORE_VERSION = '1.1.0';

export const OPENUI_LIMITS = {
  /** A larger program shows as a code block. */
  maxProgramBytes: 32 * 1024,
  maxTableRows: 200,
  maxChartBars: 50,
  maxDepth: 8,
  /** Bridge: a larger message from the frame is dropped. */
  maxMessageBytes: 4 * 1024,
  /** Bridge: the frame is ignored after this many messages. */
  maxMessagesPerFrame: 200,
  /** The frame's height never exceeds this (px). */
  maxFrameHeight: 2000,
} as const;

/** The component that every program's `root` must be. */
export const OPENUI_ROOT = 'Answer';

const component = <T extends z.ZodObject>(name: string, description: string, props: T) =>
  // `component` is the renderer's concern; the catalogue carries names, props and descriptions only.
  defineComponent({ name, description, props, component: name });

/**
 * The catalogue: the only components a program may use. Prop order is the
 * positional argument order in OpenUI Lang. Strings render as text only.
 */
export const openuiCatalogue = createLibrary({
  root: OPENUI_ROOT,
  components: [
    component('Answer', 'Root of the interactive part of an answer. Children show top to bottom.', z.object({ children: z.array(z.any()) })),
    component('Heading', 'A short section heading.', z.object({ text: z.string() })),
    component('Text', 'One paragraph of plain text. No Markdown, no HTML.', z.object({ text: z.string() })),
    component(
      'Table',
      `A table. Each row has one string per column. At most ${OPENUI_LIMITS.maxTableRows} rows show.`,
      z.object({ columns: z.array(z.string()), rows: z.array(z.array(z.string())) }),
    ),
    component(
      'BarChart',
      `A horizontal bar chart of labelled numbers. At most ${OPENUI_LIMITS.maxChartBars} bars show.`,
      z.object({ title: z.string(), labels: z.array(z.string()), values: z.array(z.number()) }),
    ),
    component(
      'Choice',
      'A row of options. The picked option is stored in the $variable given as value, and other components may show it.',
      z.object({ label: z.string(), options: z.array(z.string()), value: z.string().optional() }),
    ),
    component(
      'PageLink',
      'A link to a page or an http(s) address. The reader confirms before it opens in a new tab. Use absolute URLs.',
      z.object({ title: z.string(), url: z.string() }),
    ),
  ],
});

/** The component names, for checks that a program uses nothing else. */
export const OPENUI_COMPONENTS = Object.keys(openuiCatalogue.components);

// Splitting an answer: shared/assistantAnswerSegments.ts (no lang-core, so the chat bundle can use it).
export { splitAnswer, type AnswerSegment } from './assistantAnswerSegments.js';

// ---------- The bridge ----------

/** Application → frame. */
export const openuiRenderMessageSchema = z.object({
  method: z.literal('render'),
  program: z.string().max(OPENUI_LIMITS.maxProgramBytes),
  theme: z.enum(['light', 'dark']),
});

export type OpenuiRenderMessage = z.infer<typeof openuiRenderMessageSchema>;

/** Frame → application. No method returns data. Extra keys are ignored. */
export const openuiFrameMessageSchema = z.discriminatedUnion('method', [
  z.object({ id: z.number().int(), method: z.literal('ready'), params: z.object({}).optional() }),
  z.object({ id: z.number().int(), method: z.literal('resize'), params: z.object({ height: z.number().nonnegative() }) }),
  z.object({ id: z.number().int(), method: z.literal('openLink'), params: z.object({ url: z.string().max(2048) }) }),
  /** The program could not be drawn; the application shows the fence as code. */
  z.object({ id: z.number().int(), method: z.literal('failed'), params: z.object({ reason: z.string().max(200) }) }),
]);

export type OpenuiFrameMessage = z.infer<typeof openuiFrameMessageSchema>;

/** True only for an absolute http(s) URL; everything else is refused by the application. */
export function isOpenableAnswerUrl(url: string): boolean {
  try {
    const u = new URL(url);

    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}
