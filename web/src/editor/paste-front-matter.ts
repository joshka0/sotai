/**
 * A page pasted with its front matter (`---` … `---`, as Obsidian or a Sotai export copies it) into Live edit.
 * The block is not body text: only the body after it is inserted, and a toast offers the block's properties for the
 * page. **Add to page** merges them into the page's properties (the properties API, the pasted value wins);
 * dismissing the toast adds nothing. A block that is not YAML is pasted with the text, as before, and Source mode
 * pastes everything as text.
 */
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { api } from '../app/api';
import { splitFrontMatter } from './front-matter';
import { t } from './i18n';
import { liveModeFacet, pageContextFacet } from './live-preview';
import { showToast } from './toast';

/** Writes `added` into the page's properties; every other key stays as it is. */
async function addToPage(pageId: string, added: Record<string, unknown>): Promise<void> {
  const current = await api.getPageProperties(pageId);

  if (!current.canEdit) throw new Error(t('pasteProps.noRights'));
  const writable = Object.fromEntries(Object.entries(added).filter(([key]) => !current.readOnly.includes(key)));
  await api.updatePageProperties(pageId, { properties: { ...current.properties, ...writable }, etag: current.etag });
}

export function pasteFrontMatter(): Extension {
  return EditorView.domEventHandlers({
    paste(event, view) {
      if (!view.state.facet(liveModeFacet) || (event.clipboardData?.files.length ?? 0) > 0) return false;
      const block = splitFrontMatter(event.clipboardData?.getData('text/plain') ?? '');

      if (!block) return false;
      event.preventDefault();
      const { from, to } = view.state.selection.main;
      view.dispatch({
        changes: { from, to, insert: block.body },
        selection: { anchor: from + block.body.length },
        userEvent: 'input.paste',
        scrollIntoView: true,
      });
      const { pageId } = view.state.facet(pageContextFacet);
      showToast(view, t('pasteProps.offer', { keys: Object.keys(block.properties).join(', ') }), {
        label: t('pasteProps.add'),
        onClick: () => {
          addToPage(pageId, block.properties).then(
            () => showToast(view, t('pasteProps.added')),
            (err) => showToast(view, t('pasteProps.failed', { message: err instanceof Error ? err.message : String(err) })),
          );
        },
      });

      return true;
    },
  });
}
