// Spike (malleable UI): the malleable cue's pure rules (JOS-39). No DOM, no I/O.
//
// While the person hovers or focuses the header chip, the controls the agent can drive now get an outline. A control
// names its message in `data-msg` (`<tool>` or `<tool>:<args JSON>`, a click) or `data-msg-tag` (`<tool>`, typing); a
// tool name is `<screen>.<Tag>`. The root reads the drawn marks, keeps those its screens admit, and this file turns
// them into plain CSS, so no code changes the DOM.
import { Option, Predicate, Schema } from 'effect';

const JsonText = Schema.fromJsonString(Schema.Json);

/** The id of the header chip; the outline rule is scoped to its hover and keyboard focus. */
export const CHIP_ID = 'sotai-agent-chip';

const TOOL_NAME = /^[a-z]+\.[A-Za-z]+$/;

export type Marks = Readonly<{ clicks: ReadonlyArray<string>; typing: ReadonlyArray<string> }>;

/** A click mark as a call: its tool name and its arguments. Null for a mark that is not `<tool>` or `<tool>:<JSON object>`. */
export const splitMark = (mark: string): Readonly<{ name: string; args: unknown }> | null => {
  const colon = mark.indexOf(':');
  const name = colon === -1 ? mark : mark.slice(0, colon);

  if (!TOOL_NAME.test(name)) return null;

  if (colon === -1) return { name, args: {} };
  const args = Option.getOrNull(Schema.decodeUnknownOption(JsonText)(mark.slice(colon + 1)));

  return args !== null && Predicate.isObject(args) && !Array.isArray(args) ? { name, args } : null;
};

/** A CSS string literal holding `value` exactly: backslash, quote and line breaks are escaped, so nothing ends it early. */
const cssString = (value: string): string =>
  `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\a ').replace(/\r/g, '\\d ')}"`;

/**
 * The stylesheet that outlines exactly the given marks while the chip is hovered or has keyboard focus. A click mark
 * matches its control's whole `data-msg`; a typing mark matches `data-msg-tag` and must be a plain tool name. Empty for
 * no marks. The outline takes no layout space and covers no control.
 */
export const outlineCss = (marks: Marks): string => {
  const selectors = [
    ...[...new Set(marks.clicks)].flatMap(mark => splitMark(mark) ? [`[data-msg=${cssString(mark)}]`] : []),
    ...[...new Set(marks.typing)].flatMap(tag => TOOL_NAME.test(tag) ? [`[data-msg-tag=${cssString(tag)}]`] : []),
  ];

  if (selectors.length === 0) return '';
  const scope = `body:has(#${CHIP_ID}:hover, #${CHIP_ID}:focus-visible)`;

  return `${selectors.map(selector => `${scope} ${selector}`).join(',\n')} {\n  outline: 2px dashed var(--color-accent);\n  outline-offset: 2px;\n}`;
};

/** The first sentence of a tool description: up to the first ". " or line break, trimmed. */
export const firstSentence = (description: string): string => {
  const text = description.trim();
  const end = text.search(/\.\s|\n/);

  return end === -1 ? text : text.slice(0, text[end] === '.' ? end + 1 : end).trim();
};
