


/** Confluence stores node text as an embedded ADF document, JSON-encoded. */
export function adf(...paragraphs: string[]): string {
  return JSON.stringify({
    version: 1,
    type: 'doc',
    content: paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
  });
}


export const LONG_STICKY_TEXT = 'A sticky note with a fairly long text that surely does not fit one line';

