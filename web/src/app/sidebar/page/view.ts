import { WatchSettings } from './settingsMount';
import { type Html } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { changesButton } from './changesView';
import { dialogView } from './dialogView';
import { header, topRows } from './headerView';
import { Message } from './message';
import { type Model } from './model';
import { canEdit } from './selectors';
import { starredSection, tagsSection } from './sectionsView';
import { userMenu } from './userMenuView';
import { agentSection, graphLink, pageTree } from './treeView';
import { visibleSections, type SectionId } from './layout.pure';
import { layoutEditor } from './layoutView';
import { translate, type H } from './viewTypes';

export type ViewInputs = Readonly<{
  locale: string;
  /** The assistant toggle is React for now: the shell hands in the place where it is drawn. A function, not a built element: a submodel's view inputs cannot hold one. */
  assistant: () => Html;
}>;

const fileInput = (h: H, id: string, accept: string, toMessage: (files: ReadonlyArray<File>) => Message): Html => h.input([
  h.Id(id), h.Type('file'), h.Attribute('accept', accept), h.Class('hidden'), h.Tabindex(-1), h.AriaHidden(true), h.OnFileChange(toMessage),
]);

/** One section of the list, by its id in the layout. */
const section = (h: H, t: ReturnType<typeof translate>, model: Model, id: SectionId): ReadonlyArray<Html | null> => {
  switch (id) {
    case 'starred': return [starredSection(h, t, model)];
    case 'tree': return [h.h3([h.Key('tree-heading'), h.Class('px-2 pb-1 text-small font-semibold uppercase tracking-wider text-muted')], [t('sidebar.tree.label')]), pageTree(h, t, model)];
    case 'agent': return [agentSection(h, t, model)];
    case 'tags': return [tagsSection(h, t, model)];
    case 'graph': return [graphLink(h, t, model)];
  }
};

/** Compact rows: the row buttons keep their own classes, so the list narrows their vertical padding. */
const DENSITY = { comfortable: '', compact: 'sidebar-compact [&_button]:!py-0.5 [&_.py-2]:!py-0.5' } as const;

const FILE_ACCEPT = '.pdf,.docx,.xlsx,.pptx,.html';

/** The sidebar: header, create button, home row, one scrolling list, the undo control, the assistant toggle and the user menu. */
export const view = defineView<Model, Message, ViewInputs>((model, { locale, assistant }, h: H) => {
  const t = translate(locale);

  // The browser's settings stay in step for the sidebar's lifetime (the Settings dialog and Cmd-Z read them).
  return h.div([h.Class('flex min-h-0 flex-1 flex-col'), h.OnMount(WatchSettings())], [
    header(h, t, model),
    ...topRows(h, t, model),
    h.nav([h.Class(`mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-3 ${DENSITY[model.layout.density]}`), h.AriaLabel(t('sidebar.tree.label')), h.DataAttribute('density', model.layout.density)],
      visibleSections(model.layout).flatMap(id => section(h, t, model, id))),
    layoutEditor(h, t, model),
    canEdit(model) ? changesButton(h, t, model) : null,
    h.div([h.Class('shrink-0 border-t border-border px-2 py-1.5')], [assistant()]),
    userMenu(h, t, model),
    fileInput(h, 'sidebar-upload-input', FILE_ACCEPT, files => Message.PickedUpload({ files })),
    fileInput(h, 'sidebar-replace-input', FILE_ACCEPT, files => Message.PickedReplacement({ files })),
  ]);
});

/**
 * The sidebar's dialogs, drawn beside the sidebar and not in it: a collapsed sidebar is `display: none` and a closed
 * mobile one is `visibility: hidden`, and neither may hide a dialog that the quick switcher opens.
 */
export const dialogsView = defineView<Model, Message, Pick<ViewInputs, 'locale'> & Readonly<{ staged?: number | null }>>((model, { locale, staged }, h: H) => dialogView(h, translate(locale), model, staged ?? null) ?? h.div([], []));
