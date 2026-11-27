// ADR 0048: splits an assistant answer into Markdown and ```openui program
// segments. Free of @openuidev/lang-core so the chat bundle can import it.

/** The info string of the fence: ```openui */
export const OPENUI_FENCE_LANG = 'openui';

export type AnswerSegment =
  | { kind: 'markdown'; text: string }
  /** `complete` is false while the closing fence has not arrived (a streaming answer). */
  | { kind: 'openui'; program: string; complete: boolean };

// `openui-lang` is accepted too: the OpenUI docs use it, so a model may write it.
const FENCE_OPEN = /^(?<indent> {0,3})(?<fence>`{3,})[ \t]*openui(?:-lang)?[ \t]*$/;

/**
 * Splits an answer into Markdown and `openui` program segments. A fence is a
 * line of three or more backticks followed only by `openui`; it closes with
 * a backtick line at least as long. Other fences stay inside Markdown.
 * Pure: the same text always gives the same segments.
 */
export function splitAnswer(text: string): AnswerSegment[] {
  const lines = text.split('\n');
  const out: AnswerSegment[] = [];
  let md: string[] = [];
  let otherFence: string | null = null;

  const flushMarkdown = () => {
    if (md.length > 0 && md.join('\n').trim() !== '') out.push({ kind: 'markdown', text: md.join('\n') });
    md = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (otherFence !== null) {
      md.push(line);

      if (new RegExp(`^ {0,3}${otherFence}\`*[ \\t]*$`).test(line)) otherFence = null;
      continue;
    }

    const open = FENCE_OPEN.exec(line);

    if (!open) {
      const any = /^ {0,3}(`{3,}|~{3,})/.exec(line);

      if (any) otherFence = any[1];
      md.push(line);
      continue;
    }

    const fence = open.groups!.fence;
    const close = new RegExp(`^ {0,3}${fence}\`*[ \\t]*$`);
    const body: string[] = [];
    let j = i + 1;

    while (j < lines.length && !close.test(lines[j])) body.push(lines[j++]);
    flushMarkdown();
    out.push({ kind: 'openui', program: body.join('\n'), complete: j < lines.length });
    i = j;
  }

  flushMarkdown();

  return out;
}

