import { type Update } from 'foldkit';
import { type NavigationEffect } from '../../fk/uiEffects';
import { Navigate, RequestAccess } from './command';
import { Message } from './message';
import { canRequest, type Model } from './model';

type Result = Update.Return<Model, Message, NavigationEffect>;

export const init = (flags: { space: string | null; page: boolean; membership: Model['membership'] }): Result => ({
  model: { space: flags.space, page: flags.page, membership: flags.membership, request: { _tag: 'Idle' } },
});

export const update = (model: Model, message: Message): Result => Message.match<Result>(message, {
  ChangedMembership: ({ membership }) => ({ model: { ...model, membership } }),
  RequestAccess: () => {
    const state = model.request._tag;

    if (!canRequest(model) || model.space === null || (state !== 'Idle' && state !== 'Failed')) return { model };

    return { model: { ...model, request: { _tag: 'Pending' } }, commands: [RequestAccess({ space: model.space })] };
  },
  Requested: () => ({ model: { ...model, request: { _tag: 'Sent' } } }),
  AlreadyHasAccess: () => ({ model: { ...model, request: { _tag: 'AlreadyHasAccess' } } }),
  FailedRequest: ({ failure }) => ({ model: { ...model, request: { _tag: 'Failed', failure } } }),
  Navigate: ({ url }) => ({ model, commands: [Navigate({ url })] }),
  NavigationSent: () => ({ model }),
});
