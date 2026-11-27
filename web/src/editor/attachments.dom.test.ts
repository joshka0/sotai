// @vitest-environment jsdom
/**
 * A file pasted while the caret is on the protected page title is attached
 * below the title, not dropped by the title guard after its upload.
 */
import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { livePreview, livePreviewConfig } from './live-preview';
import { markdownEditorExtensions } from './markdown-setup';
import { protectPageTitle } from './protected-title';
import { assetUploads } from './uploads';

const upload = vi.fn().mockResolvedValue({ sha256: 'de'.repeat(32), size: 3, filename: 'one.png', contentType: 'image/png', insertion: 'image', url: '/a/deadbeef/one.png' });

const views: EditorView[] = [];

function mount(doc: string, caret: number, live: boolean): EditorView {
  const view = new EditorView({
    state: EditorState.create({
      doc,
      selection: EditorSelection.cursor(caret),
      extensions: [markdownEditorExtensions(), livePreview, livePreviewConfig(live, { space: 'eng', pagePath: 'a.md', pageId: 'P1' }), protectPageTitle(), assetUploads(upload)],
    }),
    parent: document.body,
  });

  views.push(view);

  return view;
}

function pasteFile(view: EditorView, file: File): void {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files: [file], types: ['Files'], getData: () => '' } });
  view.contentDOM.dispatchEvent(event);
}

afterEach(() => {
  for (const view of views.splice(0)) view.destroy();
  document.body.replaceChildren();
  upload.mockClear();
});

describe.each([['live', true], ['source', false]] as const)('a file pasted on the page title (%s mode)', (_name, live) => {
  it.each([0, 4, 7])('is inserted below the title from caret %i', async (caret) => {
    const view = mount('# Title\n\nBody', caret, live);
    pasteFile(view, new File([new Uint8Array([1, 2, 3])], 'one.png', { type: 'image/png' }));
    await vi.waitFor(() => expect(view.state.doc.toString()).toBe('# Title\n![one](/a/deadbeef/one.png)\n\nBody'));
  });
});
