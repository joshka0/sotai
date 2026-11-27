import { BEDROCK_MODELS } from '@shared/contracts';
import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { select } from '../../fk/kit/select';
import { type AssistantSettingsValue } from './accountSchemas';
import { ASSISTANT_KEY_INPUT } from './assistantCommand';
import { confirmPanel } from './confirm';
import { icon } from './icons';
import { Message } from './message';
import { type Dialogs } from './model';
import { canStoreKey, cursorOf, personalDisabled, type Cursor } from './updateAssistant';
import { type H, type T } from './viewTypes';

type AssistantSettings = Extract<Dialogs, { _tag: 'AssistantSettings' }>;

const ALERT = 'rounded-lg border border-warning bg-warning-muted p-2.5 text-sm text-warning';

const FIELD = 'kit-well h-9 w-full px-3 text-body outline-none placeholder:text-muted disabled:cursor-not-allowed';

/** The member's view of a runtime without personal settings: Off, or Amazon Bedrock with its model and AWS access. */
const runtimeSummary = (h: H, t: T, settings: Exclude<AssistantSettingsValue, { runtime: 'cursor' }>): Html => {
  if (settings.runtime === 'off') return h.p([h.Class('text-sm text-muted')], [t('assistant.runtime.isOff')]);
  const model = BEDROCK_MODELS.find(option => option.id === settings.model)?.label ?? settings.model;

  return h.dl([h.Class('grid gap-3 text-sm sm:grid-cols-3')], [
    [t('assistant.runtime.legend'), t('assistant.runtime.bedrock')],
    [t('assistant.runtime.model'), model],
    [t('assistant.runtime.credentials'), t(`assistant.runtime.readiness.${settings.credentialReadiness}`)],
  ].map(([term, value]) => h.div([h.Key(term ?? '')], [h.dt([h.Class('text-muted')], [term ?? '']), h.dd([h.Class('font-medium text-foreground')], [value ?? ''])])));
};

const spinning = (h: H, glyph: 'keyRound' | null, on: boolean): ReadonlyArray<Html> => on ? [icon(h, 'spinner', 'size-3.5 animate-spin')] : glyph ? [icon(h, glyph, 'size-3.5')] : [];

/** The key form. The key stays in the input: the field has no value of its own, and the Model only knows that it has text. */
const keyForm = (h: H, t: T, dialog: AssistantSettings, cursor: Cursor | undefined, busy: boolean): ReadonlyArray<Html> => {
  const sharedInUse = cursor?.apiKeySource === 'space' || cursor?.apiKeySource === 'instance';

  return [
    h.div([], [
      h.label([h.For(ASSISTANT_KEY_INPUT), h.Class('flex flex-col gap-1 text-sm')], [
        h.span([h.Class('text-muted')], [t('assistant.settings.keyLabel')]),
        h.input([h.Id(ASSISTANT_KEY_INPUT), h.Type('password'), h.Attribute('autocomplete', 'off'), h.Placeholder(t('assistant.settings.keyPlaceholder')),
          h.Disabled(busy || !canStoreKey(cursor)), h.OnInput(value => Message.TypedAssistantKey({ filled: value.trim() !== '' })), h.Class(FIELD)]),
      ]),
      h.p([h.Class('mt-1 text-xs text-muted')], [t('assistant.settings.keyHint')]),
      ...(sharedInUse ? [h.p([h.Class('mt-1 text-xs text-muted')], [t('assistant.settings.sharedInUse')])] : []),
    ]),
    h.div([h.Class('flex flex-wrap gap-2')], [
      button(h, { variant: 'primary', onClick: Message.SubmittedAssistantKey(), isDisabled: !dialog.hasKey || busy || !canStoreKey(cursor) },
        [...spinning(h, 'keyRound', dialog.working === 'save'), ' ', t('assistant.settings.save')]),
      ...(cursor?.apiKeyConfigured ? [button(h, { onClick: Message.RequestedKeyCheck(), isDisabled: busy || !cursor.runtimeAvailable },
        dialog.working === 'check' ? spinning(h, null, true) : [t('assistant.settings.check')])] : []),
      ...(cursor?.apiKeySource === 'personal' ? [button(h, { className: 'text-danger', isDisabled: busy, onClick: Message.AskedConfirm({ kind: 'forget', id: '' }) }, [t('assistant.settings.disconnect')])] : []),
    ]),
  ];
};

/** What the instance admin's policy leaves: the shared key is in use, and a stale personal key can still be forgotten. */
const policyNote = (h: H, t: T, cursor: Cursor | undefined, busy: boolean): ReadonlyArray<Html> => [
  h.p([h.Class('rounded-lg border border-border bg-surface-muted p-2.5 text-sm text-foreground')], [t('assistant.settings.personalDisabled')]),
  ...(cursor?.apiKeySource === 'personal' ? [h.div([h.Class('flex flex-col items-start gap-2')], [
    h.p([h.Class('text-sm text-warning')], [t('assistant.settings.personalIgnored')]),
    button(h, { className: 'text-danger', isDisabled: busy, onClick: Message.AskedConfirm({ kind: 'forget', id: '' }) }, [t('assistant.settings.disconnect')]),
  ])] : []),
];

const modelPicker = (h: H, t: T, dialog: AssistantSettings, cursor: Cursor | undefined, busy: boolean): Html => {
  const loaded = dialog.models._tag === 'Ready' ? dialog.models.value : null;
  const items = loaded?.items ?? [{ id: 'auto', label: t('assistant.settings.autoModel'), description: null }];

  return h.div([], [
    select(h, {
      id: 'sidebar-assistant-model', label: t('assistant.settings.model'), value: cursor?.model ?? 'auto', className: 'mt-1 w-full',
      options: items.map(item => ({ value: item.id, label: item.id === 'auto' ? t('assistant.settings.autoModel') : item.label })),
      isDisabled: busy || (cursor !== undefined && dialog.models._tag === 'Loading') || !cursor?.apiKeyConfigured,
      onChange: model => Message.ChoseAssistantModel({ model }),
    }),
    h.p([h.Class('mt-1 text-xs text-muted')], [t('assistant.settings.modelHint')]),
    ...(loaded?.error ? [h.p([h.Class('mt-1 text-xs text-danger')], [`${t('assistant.settings.modelsFailed')}: ${loaded.error}`])] : []),
  ]);
};

/** Where the key in use comes from, the personal key and the model. Off and Bedrock only show their summary. */
export const assistantBody = (h: H, t: T, dialog: AssistantSettings): ReadonlyArray<Html> => {
  if (dialog.settings._tag === 'Loading') return [h.p([h.Class('text-sm text-muted')], [t('ui.loading')])];

  if (dialog.settings._tag === 'Ready' && dialog.settings.value.runtime !== 'cursor') return [runtimeSummary(h, t, dialog.settings.value)];
  const cursor = cursorOf(dialog);
  const busy = dialog.working !== 'none';
  const disabled = personalDisabled(cursor);

  return [h.div([h.Class('flex flex-col gap-4')], [
    ...(dialog.confirm ? [confirmPanel(h, { title: t('assistant.settings.disconnect'), body: t('assistant.settings.forgetConfirmBody'), confirmLabel: t('assistant.settings.disconnect'), cancelLabel: t('ui.cancel'), pending: dialog.confirm.pending })] : []),
    h.div([h.Class('grid gap-3 text-sm sm:grid-cols-2')], [
      h.div([], [h.span([h.Class('text-muted')], [t('assistant.settings.source')]), h.p([h.Class('font-medium text-foreground')], [t(`assistant.settings.sources.${cursor?.apiKeySource ?? 'none'}`)])]),
      ...(cursor?.apiKeyName ? [h.div([], [h.span([h.Class('text-muted')], [t('assistant.settings.keyName')]), h.p([h.Class('font-medium text-foreground')], [cursor.apiKeyName])])] : []),
    ]),
    ...(cursor?.apiKeyConfigured ? [h.p([h.Class('flex items-center gap-1.5 text-sm text-success')], [icon(h, 'circleCheck', 'size-3.5'), t('assistant.settings.connected')])] : []),
    ...(cursor && !cursor.runtimeAvailable ? [h.div([h.Role('alert'), h.Class(ALERT)], [t('assistant.settings.runtimeUnavailable')])] : []),
    ...(cursor && !cursor.encryptionAvailable && !disabled ? [h.div([h.Role('alert'), h.Class(ALERT)], [t('assistant.settings.encryptionUnavailable')])] : []),
    ...(disabled ? policyNote(h, t, cursor, busy) : keyForm(h, t, dialog, cursor, busy)),
    modelPicker(h, t, dialog, cursor, busy),
  ])];
};
