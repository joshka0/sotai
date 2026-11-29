import { KEY_INPUT } from './keyCommand';
import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { formatDateTime } from '../../formatDate';
import { icon } from './icons';
import { Message } from './message';
import { type Dialogs, type Model } from './model';
import { busy, canStore } from './updateKey';
import { type H, type T } from './viewTypes';

type AssistantKey = Extract<Dialogs, { _tag: 'AssistantKey' }>;

const ALERT = 'rounded-lg border border-warning bg-warning-muted p-2.5 text-sm text-warning';

/** The shared assistant key of the space: who set it and when, never the key. An admin replaces or removes it. */
export const keyBody = (h: H, t: T, model: Model, dialog: AssistantKey): ReadonlyArray<Html> => {
  const info = dialog.info;

  if (info._tag === 'Loading') return [h.p([h.Class('mt-3 text-sm text-muted')], [t('ui.loading')])];

  if (info._tag === 'Failed') return [h.p([h.Role('alert'), h.Class('mt-3 text-sm text-danger')], [dialog.error ?? t('assistant.sharedKey.loadFailed')])];
  const current = info.value;
  const off = busy(dialog) || !canStore(dialog);
  const when = current.updatedAt ? formatDateTime(current.updatedAt, model.context.locale) : null;

  return [h.div([h.Class('mt-3 flex flex-col gap-4')], [
    h.p([h.Class('text-sm text-muted')], [t('assistant.sharedKey.introSpace')]),
    current.configured ? h.div([h.Class('flex flex-col gap-0.5 text-sm')], [
      h.p([h.Class('flex items-center gap-1.5 font-medium text-success')], [icon(h, 'circleCheck', 'size-3.5'), t('assistant.sharedKey.connected', { name: current.apiKeyName ?? '' })]),
      ...(current.email ? [h.p([h.Class('text-muted')], [t('assistant.sharedKey.account', { email: current.email })])] : []),
      ...(when ? [h.p([h.Class('text-xs text-muted')], [current.updatedBy ? t('assistant.sharedKey.updatedBy', { name: current.updatedBy.name, date: when }) : t('assistant.sharedKey.updatedAt', { date: when })])] : []),
    ]) : h.p([h.Class('text-sm text-muted')], [t('assistant.sharedKey.notConfigured')]),
    ...(!current.runtimeAvailable ? [h.div([h.Role('alert'), h.Class(ALERT)], [t('assistant.settings.runtimeUnavailable')])] : []),
    ...(!current.encryptionAvailable ? [h.div([h.Role('alert'), h.Class(ALERT)], [t('assistant.sharedKey.encryptionUnavailable')])] : []),
    h.form([h.Class('flex flex-col gap-3'), h.OnSubmit(Message.SubmittedDialog())], [
      h.div([], [
        h.label([h.For(KEY_INPUT), h.Class('mb-1 block text-sm font-medium')], [t(current.configured ? 'assistant.sharedKey.replaceLabel' : 'assistant.settings.keyLabel')]),
        h.input([h.Id(KEY_INPUT), h.Type('password'), h.Attribute('autocomplete', 'off'), h.Placeholder(t('assistant.settings.keyPlaceholder')), h.Disabled(off),
          h.OnInput(value => Message.TypedKey({ filled: value.trim() !== '' })), h.Class('kit-well h-9 w-full px-3 text-body outline-none placeholder:text-muted disabled:cursor-not-allowed')]),
        h.p([h.Class('mt-1 text-xs text-muted')], [t('assistant.settings.keyHint')]),
      ]),
      h.div([h.Class('flex flex-wrap gap-2')], [
        button(h, { variant: 'primary', onClick: Message.SubmittedDialog(), isDisabled: !dialog.hasKey || off }, [icon(h, 'keyRound', 'size-3.5'), ' ', t('assistant.settings.save')]),
        ...(current.configured ? [button(h, { className: 'text-danger', isDisabled: busy(dialog), onClick: Message.AskedRemoveKey() }, [t('assistant.sharedKey.remove')])] : []),
      ]),
    ]),
    ...(dialog.confirmRemove ? [h.div([h.Role('alertdialog'), h.AriaLabel(t('assistant.sharedKey.removeTitle')), h.Class('rounded-xl border border-edge-control bg-band p-3.5 text-body')], [
      h.p([h.Class('m-0 font-semibold')], [t('assistant.sharedKey.removeTitle')]),
      h.p([h.Class('mb-3 mt-1 text-muted')], [t('assistant.sharedKey.removeConfirmBody')]),
      h.div([h.Class('flex justify-end gap-2')], [
        button(h, { variant: 'ghost', onClick: Message.CancelledRemoveKey() }, [t('ui.cancel')]),
        button(h, { variant: 'danger', onClick: Message.ConfirmedRemoveKey() }, [t('assistant.sharedKey.remove')]),
      ]),
    ])] : []),
  ])];
};
