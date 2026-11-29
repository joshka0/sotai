/**
 * `/task` (ADR 0018): a new task page in the space folder `Tasks/` and a
 * wikilink to it at the caret. The page is created through the ordinary
 * create-page API, which picks a free file name, so a title that already
 * exists in `Tasks/` gets a name of its own and never overwrites that page.
 * Whoever may not create pages there is refused by that API and nothing is
 * inserted. Only a page the server really created is linked.
 */
import type { EditorView } from '@codemirror/view';
import { api } from '../app/api';
import { TASKS_FOLDER, taskTitle } from '../app/tasks/taskNames';
import { editorServicesFacet } from './editor-services';
import { t } from './i18n';
import { pageContextFacet } from './live-preview';
import { relativePath } from './paths';
import { showToast } from './toast';

/** The properties a new task page is created with. */
export const NEW_TASK_PROPERTIES = { state: 'Todo' } as const;

/**
 * `[[../Tasks/fix-login|Fix login]]` for the page at `path` (from the space root, as the server returns it), written
 * relative to the page that holds the link. A `../` target is looked up from that page's folder only, so a
 * `Tasks/` folder beside the host never takes the link from the page just created.
 */
export function taskWikilink(hostPath: string, path: string, title: string): string {
  return `[[${relativePath(hostPath, path).replace(/\.md$/i, '')}|${title}]]`;
}

/**
 * Asks for the title in a dialog (the selected text is prefilled), creates the
 * task page and puts its wikilink where `[from, to)` was: the typed `/task`
 * trigger, or the selected text. `selected` is that text, or '' for a trigger.
 */
export function insertTaskPage(view: EditorView, from: number, to: number, selected: string): void {
  const replaced = view.state.sliceDoc(from, to);

  if (selected === '') view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from } });
  view.state.facet(editorServicesFacet).askTaskTitle({
    initial: taskTitle(selected),
    onSubmit: (title) => void createAndLink(view, from, to, selected !== '' ? replaced : null, taskTitle(title)),
    onCancel: () => view.focus(),
  });
}

/** `replaced` is the selected text still expected at `[from, to)`, or null when the caret is where the link goes. */
async function createAndLink(view: EditorView, from: number, to: number, replaced: string | null, title: string): Promise<void> {
  const { space, pagePath } = view.state.facet(pageContextFacet);

  if (title === '' || space === '') return;
  let link: string;

  try {
    // One request: the page and its state commit together, so a failure leaves no page and no link.
    const page = await api.createPage({ space, parentPath: TASKS_FOLDER, title, kind: 'doc', properties: { ...NEW_TASK_PROPERTIES } });
    link = taskWikilink(pagePath, page.path, title);
  } catch (err) {
    if (view.dom.isConnected) showToast(view, t('slash.taskPage.createFailed', { message: err instanceof Error ? err.message : String(err) }));

    return;
  }

  if (!view.dom.isConnected) return;
  // The text may have moved while the page was created: replace the selection only if it still holds what it held.
  const head = view.state.selection.main.head;
  const range = replaced !== null && view.state.sliceDoc(from, to) === replaced ? { from, to } : { from: head, to: head };
  view.dispatch({ changes: { ...range, insert: link }, selection: { anchor: range.from + link.length } });
  view.focus();
}
