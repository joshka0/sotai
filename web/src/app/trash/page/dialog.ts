import { Effect, Option } from 'effect';
import { Mount } from 'foldkit';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { guardComposition } from '../../fk/kit/composition';
import { modal } from '../../fk/kit/modal';
import { Message } from './message';
import { type Model, purgeName } from './model';
import { type Translate } from './viewTypes';

export const GuardTypedName = Mount.define('TrashTypedNameGuard', {
  messages: [Message.GuardedTypedName],
  execute: ({ element }) => Effect.sync(() => {
    guardComposition(element);

    return Message.GuardedTypedName();
  }),
});

const typedName = (model: Model, name: string, t: Translate, h: HtmlBuilder<Message>): Html => {
  const hintId = `${model.dialog.id}-name-hint`;
  const matches = model.typedName === name;

  return h.label([h.Class('kit-field mt-3')], [
    t('trash.confirmName.label'),
    h.input([
      h.Value(model.typedName), h.Placeholder(name), h.AriaDescribedBy(hintId), h.Class('kit-well h-9 px-3 text-body'),
      h.OnInput(value => Message.ChangedTypedName({ value })), h.OnMount(GuardTypedName()),
      h.OnKeyDownPreventDefault(key => key === 'Enter' ? Option.some(Message.Confirm()) : Option.none()),
    ]),
    h.span([h.Id(hintId), h.Class(matches ? 'text-success' : 'text-muted')], [t(matches ? 'trash.confirmName.matches' : 'trash.confirmName.hint')]),
  ]);
};

export const confirmationDialog = (model: Model, t: Translate, h: HtmlBuilder<Message>): Html | null => {
  const selection = model.confirmation;
  const isPurge = selection._tag === 'Purge';
  const busy = isPurge ? model.purgePending : model.emptyPending;
  const name = selection._tag === 'Purge' ? purgeName(selection.item, t('trash.restrictedItem')) : '';

  const body = selection._tag === 'Purge'
    ? t('trash.deleteForeverText', { title: name })
    : model.filters.space
      ? t('trash.emptyTrashTextSpace', { space: model.filters.space })
      : t('trash.emptyTrashText');

  return modal(h, {
    model: model.dialog,
    toParentMessage: message => Message.GotDialogMessage({ message }),
    isOpen: selection._tag !== 'None',
    title: t(isPurge ? 'trash.deleteForeverTitle' : 'trash.emptyTrashTitle'),
    description: body,
    body: isPurge ? [typedName(model, name, t, h)] : [],
    closeLabel: t('ui.close'),
    footer: closeButton => [
      button(h, { attributes: closeButton }, [t('ui.cancel')]),
      button(h, { variant: 'danger', isDisabled: busy || (isPurge && model.typedName !== name), onClick: Message.Confirm() }, [busy ? t('ui.pleaseWait') : t(isPurge ? 'trash.deleteForever' : 'trash.emptyTrash')]),
    ],
  });
};
