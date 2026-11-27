import { type Update } from 'foldkit';
import { type NavigationEffect, type TrashEffects } from '../../fk/uiEffects';
import { CopyLink, FocusCancel, LoadList, Open, RevokeLink } from './command';
import { Message } from './message';
import { type Model } from './model';

type Result = Update.Return<Model, Message, NavigationEffect | TrashEffects>;

export const REVOKE_CANCEL = 'shared-links-revoke-cancel';

export const init = (flags: { locale: string }): Result => ({
  model: { locale: flags.locale, list: { _tag: 'Loading' }, revoking: null, busy: false },
  commands: [LoadList({})],
});

/** A message names a row by its key. A key that no row has is not a link, and nothing is asked of the server for it. */
const listed = (model: Model, id: string): boolean => model.list._tag === 'Ready' && model.list.rows.some(row => row.id === id);

export const update = (model: Model, message: Message): Result => Message.match<Result>(message, {
  ChangedLocale: ({ locale }) => ({ model: { ...model, locale } }),
  LoadedList: ({ rows }) => ({ model: { ...model, list: { _tag: 'Ready', rows }, revoking: null } }),
  FailedList: () => ({ model: { ...model, list: { _tag: 'Failed' }, revoking: null } }),
  Copy: ({ id }) => listed(model, id) ? { model, commands: [CopyLink({ id, locale: model.locale })] } : { model },
  RevokeAsked: ({ id }) => model.busy || !listed(model, id) ? { model } : { model: { ...model, revoking: id }, commands: [FocusCancel({ id: REVOKE_CANCEL })] },
  RevokeCancelled: () => model.busy ? { model } : { model: { ...model, revoking: null } },
  RevokeConfirmed: () => model.busy || model.revoking === null ? { model }
    : { model: { ...model, busy: true }, commands: [RevokeLink({ id: model.revoking, locale: model.locale })] },
  Revoked: ({ id }) => ({
    model: {
      ...model, busy: false, revoking: null,
      list: model.list._tag === 'Ready' ? { _tag: 'Ready', rows: model.list.rows.filter(row => row.id !== id) } : model.list,
    },
  }),
  RevokeFailed: () => ({ model: { ...model, busy: false } }),
  Navigate: ({ url }) => ({ model, commands: [Open({ url })] }),
  EffectFinished: () => ({ model }),
});
