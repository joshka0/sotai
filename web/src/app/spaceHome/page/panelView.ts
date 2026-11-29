import { Option } from 'effect';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { emptyState } from '../../fk/kit/emptyState';
import { Message as FolderMessage } from '../../folder/page/message';
import { folderActions } from '../../folder/page/view';
import { icon } from '../../sidebar/page/icons';
import { Message } from './message';
import { type Model, type Overview, type Section } from './model';
import { relativeDate } from './rules';
import { isSectionKey, sectionElementId, tabStopOf, visibleSections } from './sections';
import { canEditOf, showSteps, stepsOf, type Step } from './steps';
import { type ViewInputs } from './viewTypes';

const HEADING = 'text-sm font-semibold text-foreground dark:text-foreground';

/** A link of the panel: a real anchor, and its click goes through the folder screen's navigation. */
const open = (url: string): Message => Message.Folder({ message: FolderMessage.Open({ url }) });

const stepsView = (h: HtmlBuilder<Message>, { t }: ViewInputs, steps: ReadonlyArray<Step>): Html => {
  const firstOpen = steps.findIndex(step => !step.done);

  return h.div([h.Class('flex flex-col gap-3')], [
    h.h2([h.Class(HEADING)], [t('routes.spaceHome.panel.getStarted')]),
    h.ol([h.AriaLabel(t('routes.spaceHome.panel.stepsLabel')), h.Class('flex flex-col')], steps.map((step, index) => {
      const title = t(`routes.spaceHome.panel.steps.${step.id}.title`);
      const marker = step.done ? 'border-accent bg-accent text-accent-foreground' : index === firstOpen ? 'border-accent text-accent' : 'border-border text-muted';

      return h.li([h.Key(step.id), ...(index === firstOpen ? [h.AriaCurrent('step')] : []), h.Class('flex gap-3 pb-4 last:pb-0')], [
        h.span([h.AriaHidden(true), h.Class(`flex size-6 shrink-0 items-center justify-center rounded-full border text-xs ${marker}`)],
          [step.done ? icon(h, 'check', 'size-3.5') : String(index + 1)]),
        h.div([h.Class('flex min-w-0 flex-col gap-0.5')], [
          h.span([h.Class('text-sm font-medium text-foreground dark:text-foreground')], [
            step.id === 'planBoard'
              ? h.button([h.Type('button'), h.OnClick(Message.PlannedBoard()), h.Class('text-left text-accent underline underline-offset-2')], [title])
              : title,
            h.span([h.Class('sr-only')], [`: ${t(step.done ? 'routes.spaceHome.panel.stepDone' : 'routes.spaceHome.panel.stepTodo')}`]),
          ]),
          h.span([h.Class('text-sm text-muted')], [t(`routes.spaceHome.panel.steps.${step.id}.description`)]),
        ]),
      ]);
    })),
  ]);
};

const sectionRow = (h: HtmlBuilder<Message>, row: Section, isOpen: boolean, tabStop: string): Html => h.div([
  h.Key(row.id), h.Id(sectionElementId(row.id)), h.Role('treeitem'), h.AriaLevel(row.depth + 1),
  ...(row.expandable ? [h.AriaExpanded(isOpen)] : []),
  h.Tabindex(tabStop === row.id ? 0 : -1),
  h.OnFocusEnter(Message.FocusedSection({ id: row.id })),
  h.OnKeyDownPreventDefault((key, modifiers) => isSectionKey(key) && !modifiers.ctrlKey && !modifiers.metaKey && !modifiers.altKey
    ? Option.some(Message.PressedSectionKey({ id: row.id, key })) : Option.none()),
  h.Style({ paddingLeft: `${row.depth * 16 + 4}px` }),
  h.Class('flex items-center gap-1 rounded-md py-1 pr-2 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-accent dark:hover:bg-surface-muted'),
], [
  row.expandable
    ? h.button([h.Type('button'), h.Tabindex(-1), h.AriaHidden(true), h.OnClick(Message.ToggledSection({ id: row.id })), h.Class('flex size-5 shrink-0 items-center justify-center text-muted')],
      [icon(h, isOpen ? 'chevronDown' : 'chevronRight', 'size-3')])
    : h.span([h.Class('size-5 shrink-0')], []),
  h.button([h.Type('button'), h.Tabindex(-1), h.OnClick(open(row.to)), h.Class('flex min-w-0 flex-1 items-center gap-2 text-left')], [
    row.emoji === '' ? icon(h, row.icon, 'size-3.5 shrink-0 opacity-60') : h.span([h.AriaHidden(true), h.Class('shrink-0')], [row.emoji]),
    h.span([h.Class('truncate text-foreground dark:text-foreground')], [row.label]),
  ]),
]);

const sectionsView = (h: HtmlBuilder<Message>, { t }: ViewInputs, model: Model, overview: Overview): Html => {
  const shown = visibleSections(overview.sections, model.sections.open);
  const tabStop = tabStopOf(shown, model.sections.focus);
  const opened = new Set(model.sections.open);

  return h.div([h.Class('flex min-w-0 flex-col gap-3')], [
    h.h2([h.Class(HEADING)], [t('routes.spaceHome.panel.sections')]),
    overview.sections.length === 0
      ? emptyState(h, t('routes.spaceHome.panel.sectionsEmpty'), 'empty-state')
      : h.div([h.Role('tree'), h.AriaLabel(t('routes.spaceHome.panel.sectionsLabel')), h.Class('flex flex-col')], shown.map(row => sectionRow(h, row, opened.has(row.id), tabStop))),
  ]);
};

const recentView = (h: HtmlBuilder<Message>, { t, locale, now }: ViewInputs, overview: Overview): Html => h.div([h.Class('flex min-w-0 flex-col gap-3')], [
  h.h2([h.Class(HEADING)], [t('routes.spaceHome.panel.recent')]),
  overview.recent.length === 0
    ? emptyState(h, t('routes.spaceHome.panel.recentEmpty'))
    : h.ul([h.Class('flex flex-col gap-1')], overview.recent.map(page => h.li([h.Key(page.id)], [
      h.a([h.Href(page.to), h.OnClick(open(page.to)), h.Class('flex flex-col rounded-md px-2 py-1.5 hover:bg-surface-muted dark:hover:bg-surface-muted')], [
        h.span([h.Class('truncate text-sm text-foreground dark:text-foreground')], [page.title]),
        h.span([h.Class('truncate text-xs text-muted')], [
          page.section === '' ? '' : `${page.section} · `,
          h.time([h.Attribute('datetime', page.updatedAt)], [relativeDate(t, locale, page.updatedAt, now)]),
        ]),
      ]),
    ]))),
]);

/**
 * The live part of a space's home, under its page or its listing: what the space holds, the first steps, the section tree
 * and what changed lately. It waits for the tree, and a part whose data failed leaves itself out. `pageId` is the root
 * page: a space with one also gets the folder actions here and the section tree, and a space without one has both above.
 */
export const panelView = (h: HtmlBuilder<Message>, inputs: ViewInputs, model: Model, pageId: string | null): Html | null => {
  const tree = model.tree;

  if (tree._tag !== 'Ready' || model.info?.role === 'guest') return null;
  const { t, locale, now } = inputs;
  const overview = tree.overview;
  const steps = stepsOf({ canEdit: canEditOf(model), overview, pageId, facts: model.facts });
  const withSections = pageId !== null;

  return h.section([h.AriaLabel(t('routes.spaceHome.panel.label')), h.Class('mx-auto flex max-w-3xl flex-col gap-8 px-8 pb-12 pt-2')], [
    withSections && model.folder.authz._tag === 'Ready' ? h.submodel({
      slotId: 'space-home-actions', view: folderActions, model: model.folder, viewInputs: { t },
      toParentMessage: message => Message.Folder({ message }),
    }) : null,
    h.p([h.Class('text-sm text-muted')], [
      t('routes.spaceHome.panel.pages', { count: overview.pages }),
      overview.updated === null ? '' : ` · ${t('routes.spaceHome.panel.updated', { when: relativeDate(t, locale, overview.updated, now) })}`,
    ]),
    showSteps(steps) ? stepsView(h, inputs, steps) : null,
    h.div([h.Class('grid gap-8 md:grid-cols-2')], [withSections ? sectionsView(h, inputs, model, overview) : null, recentView(h, inputs, overview)]),
  ]);
};
