import { Effect, Option } from 'effect';
import { Mount } from 'foldkit';
import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { guardComposition } from '../../fk/kit/composition';
import { modal } from '../../fk/kit/modal';
import { Message } from './message';
import { type Ask, type Model } from './model';
import { type H, type Translate } from './viewTypes';

/** The name field keeps Enter and the arrow keys of an input method away from the dialog. */
export const GuardAskName = Mount.define('NativeTableAskNameGuard', {
  messages: [Message.Completed],
  execute: ({ element }) =>
    Effect.sync(() => {
      guardComposition(element);

      return Message.Completed();
    }),
});

const nameOf = (ask: Ask): string | null => (ask._tag === 'NewView' || ask._tag === 'RenameView' || ask._tag === 'SaveAsNew' ? ask.name : null);

const TITLE: Readonly<Record<Ask['_tag'], string>> = {
  NewView: 'view.add',
  RenameView: 'view.rename',
  SaveAsNew: 'view.saveAsNew',
  DeleteView: 'view.delete',
  DeleteColumn: 'column.delete',
  DeleteRows: 'selection.delete',
  ReplaceRows: 'paste.modeReplace',
};

const titleKey = (ask: Ask): string => TITLE[ask._tag];

const description = (model: Model, ask: Ask, t: Translate): string => {
  if (ask._tag === 'DeleteView') return t('view.deleteConfirm', { name: model.doc?.views.find((view) => view.id === ask.id)?.name ?? '' });

  if (ask._tag === 'DeleteColumn') return t('column.deleteConfirm', { name: model.doc?.columns.find((column) => column.id === ask.id)?.name ?? '' });

  if (ask._tag === 'DeleteRows') return t('selection.deleteConfirm');

  if (ask._tag === 'ReplaceRows') return t('paste.replaceConfirm', { n: model.doc?.rows.length ?? 0 });

  return t('view.renamePrompt');
};

const nameField = (h: H, name: string, t: Translate): Html =>
  h.input([
    h.Type('text'),
    h.Value(name),
    h.DataAttribute('ask-name', ''),
    h.AriaLabel(t('view.renamePrompt')),
    h.Class('kit-well mt-3 h-9 w-full px-3 text-body'),
    h.OnInput((next) => Message.ChangedAskName({ name: next })),
    h.OnMount(GuardAskName()),
    h.OnKeyDownPreventDefault((key) => (key === 'Enter' ? Option.some(Message.ConfirmedAsk()) : Option.none())),
  ]);

/** One dialog for every question the page asks: a name for a view, or a deletion to confirm. */
export const askDialog = (h: H, model: Model, t: Translate): Html | null => {
  const ask = model.ask;
  const name = ask ? nameOf(ask) : null;
  const destructive = ask?._tag === 'DeleteView' || ask?._tag === 'DeleteColumn' || ask?._tag === 'DeleteRows' || ask?._tag === 'ReplaceRows';

  return modal(h, {
    model: model.dialog,
    toParentMessage: (message) => Message.GotDialog({ message }),
    isOpen: ask !== null,
    title: ask ? t(titleKey(ask)) : '',
    description: ask ? description(model, ask, t) : '',
    body: name === null ? [] : [nameField(h, name, t)],
    closeLabel: t('common.close'),
    footer: (closeButton) => [
      button(h, { attributes: closeButton }, [t('common.cancel')]),
      destructive
        ? button(h, { variant: 'danger', onClick: Message.ConfirmedAsk() }, [t(ask ? TITLE[ask._tag] : 'common.confirm')])
        : button(h, { variant: 'primary', isDisabled: name === null || name.trim() === '', onClick: Message.ConfirmedAsk() }, [t('common.save')]),
    ],
  });
};
