import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import i18next from 'i18next';
import type { PageMeta } from '@shared/contracts';
import { ApiError } from '../../api';
import { request } from '../../api-request';
import { requestPageChange } from '../../api-pageChanges';
import { apiErrorText } from '../../errorText';
import { BridgeEvent } from '../root/bridge';
import { NavigationRequest } from '../root/location';
import { Message as RootMessage } from '../root/message';
import { RootBridge } from '../root/services';
import { Message } from './model';

const errorText = (error: unknown, fallback: string): string =>
  apiErrorText((key, values) => String(i18next.t(key, { ...values, ns: 'app' })), error, fallback);

export const ClosePresenceLater = Command.define('ClosePresenceAfterPointerLeave', {
  args: { generation: Schema.Number, lifetime: Schema.Number, sequence: Schema.Number },
  messages: [RootMessage.Bridge],
  execute: ({ generation, lifetime, sequence }) => Effect.sleep('260 millis').pipe(Effect.as(RootMessage.Bridge({
    event: BridgeEvent.Shell({ generation, routeLifetime: lifetime, message: Message.PresenceCloseDue({ sequence }) }),
  }))),
});

export const ResolveAncestor = Command.define('ResolveBreadcrumbAncestor', {
  args: { generation: Schema.Number, lifetime: Schema.Number, space: Schema.String, path: Schema.String },
  messages: [RootMessage.Bridge, RootMessage.EffectFinished],
  execute: ({ generation, lifetime, space, path }) => Effect.flatMap(RootBridge, bridge => {
    const navigate = (url: string) => RootMessage.Bridge({ event: BridgeEvent.Navigation({
      lifetime, request: NavigationRequest.Push({ url, state: null }),
    }) });

    const current = () => bridge.isRouteCurrent(generation, 'Authenticated', lifetime) && bridge.isCurrent(lifetime);

    if (!current()) return Effect.succeed(RootMessage.EffectFinished());
    const url = `/api/resolve?space=${encodeURIComponent(space)}&path=${encodeURIComponent(path)}`;

    return Effect.tryPromise({ try: signal => request<PageMeta>(url, { signal }), catch: cause => cause }).pipe(Effect.match({
      onSuccess: page => current() ? navigate(`/s/${space}/p/${page.id}`) : RootMessage.EffectFinished(),
      onFailure: error => {
        if (!current()) return RootMessage.EffectFinished();

        if (error instanceof ApiError && error.status === 404) return navigate(`/s/${space}/d/${path}`);
        bridge.toast({ text: errorText(error, 'header.breadcrumbs.navigateFailed'), tone: 'error', href: null, label: null });

        return RootMessage.EffectFinished();
      },
    }));
  }),
});

export const RenamePage = Command.define('RenameBreadcrumbPage', {
  args: { generation: Schema.Number, lifetime: Schema.Number, sequence: Schema.Number, pageId: Schema.String, space: Schema.String, title: Schema.String },
  messages: [RootMessage.Bridge, RootMessage.EffectFinished],
  execute: ({ generation, lifetime, sequence, pageId, space, title }) => Effect.flatMap(RootBridge, bridge => {
    const current = () => bridge.isRenameCurrent(generation, lifetime, sequence) && bridge.isCurrent(lifetime);

    const settled = (error: string | null) => RootMessage.Bridge({ event: BridgeEvent.Shell({
      generation, routeLifetime: lifetime, message: Message.RenameSettled({ sequence, error }),
    }) });

    if (!current()) return Effect.succeed(RootMessage.EffectFinished());

    return Effect.tryPromise({
      try: signal => requestPageChange<PageMeta>(`/api/pages/${encodeURIComponent(pageId)}/rename`, {
        method: 'POST', body: JSON.stringify({ title }), signal,
      }),
      catch: cause => cause,
    }).pipe(Effect.match({
      onSuccess: () => {
        if (!current()) return RootMessage.EffectFinished();
        bridge.invalidatePage(pageId, space);

        return settled(null);
      },
      onFailure: error => {
        if (!current()) return RootMessage.EffectFinished();
        const text = errorText(error, 'header.breadcrumbs.renameFailed');
        bridge.toast({ text, tone: 'error', href: null, label: null });

        return settled(text);
      },
    }));
  }),
});
