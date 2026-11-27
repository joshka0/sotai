import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { menu } from '../../fk/kit/menu';
import { tabs } from '../../fk/kit/tabs';
import { icon } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { AddViewMenu, type AddViewAction, ViewMenu, type ViewAction, ViewTabs } from './views';
import { type H, type Translate } from './viewTypes';

const VIEW_ACTIONS: ReadonlyArray<ViewAction> = ['rename', 'duplicate', 'delete'];

const ADD_ACTIONS: ReadonlyArray<AddViewAction> = ['empty', 'copy'];

const ADD_LABEL: Readonly<Record<AddViewAction, string>> = { empty: 'view.addEmpty', copy: 'view.addCopy' };

const draftControls = (h: H, model: Model, t: Translate): Html =>
  h.div(
    [h.Class('flex shrink-0 items-center gap-1.5 pb-1'), h.DataAttribute('draft', '')],
    [
      h.span([h.Class('text-[11px] text-muted')], [t('view.draft')]),
      button(h, { size: 'sm', variant: 'ghost', onClick: Message.ClickedResetDraft() }, [icon(h, 'reset', 11), t('view.reset')]),
      ...(model.canEdit
        ? [
            button(h, { size: 'sm', variant: 'primary', onClick: Message.ClickedSaveChanges() }, [t('view.saveChanges')]),
            button(h, { size: 'sm', onClick: Message.ClickedSaveAsNew() }, [t('view.saveAsNew')]),
          ]
        : []),
    ],
  );

/** The view tabs, the add-view and view menus of an editor, and the draft controls while a draft differs from the saved view. */
export const viewsBar = (h: H, model: Model, t: Translate): Html | null => {
  const doc = model.doc;
  const saved = model.saved;

  if (!doc || !saved) return null;
  const byId = new Map(doc.views.map((view) => [view.id, view]));

  return h.div(
    [h.Class('flex flex-wrap items-center justify-between gap-2 border-b border-border'), h.DataAttribute('views-bar', '')],
    [
      h.div(
        [h.Class('flex min-w-0 flex-1 items-center gap-1')],
        [
          tabs(h, {
            bundle: ViewTabs,
            model: model.tabs,
            toParentMessage: (message) => Message.GotTabs({ message }),
            tabs: doc.views.map((view) => view.id),
            selected: saved.id,
            ariaLabel: t('view.tabs'),
            tabLabel: (id) => byId.get(id)?.name ?? id,
            tabLeading: (id) => {
              const mark = byId.get(id)?.icon;

              return mark ? h.span([h.AriaHidden(true), h.Class('mr-1')], [mark]) : null;
            },
            tabTrailing: (id) =>
              id === saved.id && model.canEdit
                ? menu(h, {
                    bundle: ViewMenu,
                    model: model.viewMenu,
                    toParentMessage: (message) => Message.GotViewMenu({ message }),
                    items: VIEW_ACTIONS,
                    itemLabel: (action) => t(`view.${action}`),
                    isDestructive: (action) => action === 'delete',
                    isDisabled: (action) => action === 'delete' && doc.views.length <= 1,
                    triggerLabel: t('view.menu', { name: saved.name }),
                    trigger: icon(h, 'more', 13),
                  })
                : null,
          }),
          ...(model.canEdit
            ? [
                menu(h, {
                  bundle: AddViewMenu,
                  model: model.addViewMenu,
                  toParentMessage: (message) => Message.GotAddViewMenu({ message }),
                  items: ADD_ACTIONS,
                  itemLabel: (action) => t(ADD_LABEL[action]),
                  triggerLabel: t('view.add'),
                  trigger: icon(h, 'plus', 14),
                }),
              ]
            : []),
        ],
      ),
      ...(model.draft ? [draftControls(h, model, t)] : []),
    ],
  );
};
