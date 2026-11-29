import { Effect, Option, Schema, Stream } from 'effect';
import { Dom, Port, Subscription } from 'foldkit';
import { subscriptions as importSubscriptions } from '../../onboarding/importReport/subscriptions';
import { subscriptions as trashSubscriptions } from '../../trash/page/subscriptions';
import { authzStream, membershipStream, treeStream } from '../../folder/page/observers';
import { spacesStream } from '../../home/page/observers';
import { eventsStream } from '../events/subscriptions';
import type { SessionResources } from '../session/resources';
import { unauthorizedStream } from '../session/subscriptions';
import { isCurrentSession } from '../session/unauthorized';
import { Message as SessionMessage } from '../session/message';
import { shellSpace } from '../shell/route';
import { shellEvents } from '../shell/subscriptions';
import { accessStream, audioStream, connectivityStream, notificationsStream, pageNodeStream, starsStream, timerStream } from '../../header/native/observers';
import { ObserverDeps, observers } from '../../sidebar/page/observers';
import { canEdit, isGuest } from '../../sidebar/page/selectors';
import { BridgeEvent } from './bridge';
import { scopedStream } from './scopedStream';
import { spaceHomeSubscriptions } from './spaceHomeSubscriptions';
import { settingsSubscriptions } from './settingsSubscriptions';
import { Message } from './message';
import { NavigationEvent, navigationEvent } from './navigation';
import { type Model } from './model';

export const ports = { inbound: { event: Port.inbound(BridgeEvent) } };

const liftChild = <ChildModel, ChildMessage, Dependencies>(
  subscription: Subscription.Subscription<ChildModel, ChildMessage, Dependencies> &
    Subscription.EntryWithoutKeepAlive<ChildModel, ChildMessage, Dependencies, never>,
  read: (model: Model) => { lifetime: number; generation: number; model: ChildModel } | null,
  map: (lifetime: number, message: ChildMessage) => Message,
  resources: SessionResources,
) => Subscription.make<Model, Message>()(entry => ({
  child: entry({
    current: Schema.NullOr(Schema.Struct({ lifetime: Schema.Number, generation: Schema.Number, dependencies: subscription.dependenciesSchema })),
  }, {
    modelToDependencies: model => {
      const child = read(model);

      return { current: child ? { lifetime: child.lifetime, generation: child.generation, dependencies: subscription.modelToDependencies(child.model) } : null };
    },
    dependenciesToStream: ({ current }) => current
      ? scopedStream(resources, current.generation, subscription.dependenciesToStream(current.dependencies)
        .pipe(Stream.map(message => map(current.lifetime, message))))
      : Stream.empty,
  }),
})).child;

export const makeSubscriptions = (resources: SessionResources, instance: string) => Subscription.make<Model, Message>()(entry => ({
  bridge: Port.subscriptionEntry(ports.inbound.event, event => Message.Bridge({ event })),
  navigation: entry({}, {
    modelToDependencies: () => ({}),
    dependenciesToStream: () => Dom.streamFromEvent({
      target: () => window, type: navigationEvent, mapEvent: event => {
        const detail = event instanceof CustomEvent ? event.detail : undefined;
        const decoded = Schema.decodeUnknownOption(NavigationEvent)(detail);

        return Option.match(decoded, { onNone: () => Message.EffectFinished(), onSome: value => Message.NavigationRequested(value) });
      },
    }),
  }),
  unauthorized: entry({}, {
    modelToDependencies: () => ({}),
    dependenciesToStream: () => unauthorizedStream(instance).pipe(Stream.map(message => Message.Session({ message }))),
  }),
  sessionFocus: entry({ generation: Schema.NullOr(Schema.Number), private: Schema.Boolean }, {
    modelToDependencies: model => ({ generation: ['Retiring', 'AwaitingPrevious', 'PreviousReleaseFailed', 'RetryingPrevious'].includes(model.auth.phase._tag)
      ? null : model.auth.generation,
      private: model.auth.phase._tag === 'Authenticated' }),
    dependenciesToStream: ({ generation, private: owned }) => {
      if (generation === null) return Stream.empty;

      const focus = Dom.streamFromEvent({
        target: () => window, type: 'focus', mapEvent: () => Message.Session({ message: SessionMessage.Refresh({ generation }) }),
      });

      return owned ? scopedStream(resources, generation, focus) : focus;
    },
  }),
  events: entry({ generation: Schema.NullOr(Schema.Number) }, {
    modelToDependencies: model => ({ generation: model.session?.reporter ?? null }),
    dependenciesToStream: ({ generation }) => {
      if (generation === null) return Stream.empty;
      const stamp = { instance, generation };

      if (!isCurrentSession(stamp) || !resources.isCurrent(generation)) return Stream.empty;

      return eventsStream(resources.events, stamp, resources.client(generation))
        .pipe(Stream.map(message => Message.Event({ message })));
    },
  }),
  shell: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, pathname: Schema.String })) }, {
    modelToDependencies: model => ({ current: model.session && shellSpace(model.route)
      ? { generation: model.session.reporter, lifetime: model.routeLifetime, pathname: model.location.pathname } : null }),
    dependenciesToStream: ({ current }) => current
      ? scopedStream(resources, current.generation, shellEvents(instance, current.generation, current.lifetime, current.pathname))
        .pipe(Stream.map(event => Message.Bridge({ event })))
      : Stream.empty,
  }),
  sidebar: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, deps: ObserverDeps })) }, {
    modelToDependencies: model => {
      const sidebar = model.sidebar;

      return { current: sidebar ? { generation: sidebar.model.context.generation, lifetime: sidebar.lifetime, deps: { space: sidebar.model.context.space, canEdit: canEdit(sidebar.model), isAdmin: sidebar.model.context.isAdmin, guest: isGuest(sidebar.model) } } : null };
    },
    dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
      ? scopedStream(resources, current.generation, observers(resources.client(current.generation), current.deps)
        .pipe(Stream.map(message => Message.Sidebar({ generation: current.generation, lifetime: current.lifetime, message }))))
      : Stream.empty,
  }),
  header: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number })) }, {
    modelToDependencies: model => ({ current: model.header ? { generation: model.header.model.context.generation, lifetime: model.header.lifetime } : null }),
    dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
      ? scopedStream(resources, current.generation, Stream.mergeAll([connectivityStream(), notificationsStream(resources.client(current.generation)), starsStream(resources.client(current.generation))], { concurrency: 'unbounded' }).pipe(Stream.map(message => Message.Header({ generation: current.generation, lifetime: current.lifetime, message }))))
      : Stream.empty,
  }),
  headerTimer: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, space: Schema.String, pageId: Schema.NullOr(Schema.String) })) }, {
    modelToDependencies: model => {
      const header = model.header;
      const target = header?.model.context.timer;

      return { current: header && target ? { generation: header.model.context.generation, lifetime: header.lifetime, space: target.space, pageId: target.pageId } : null };
    },
    dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
      ? scopedStream(resources, current.generation, Stream.merge(timerStream(resources.client(current.generation), current), audioStream())
        .pipe(Stream.map(message => Message.Header({ generation: current.generation, lifetime: current.lifetime, message }))))
      : Stream.empty,
  }),
  headerNode: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, pageId: Schema.String })) }, {
    modelToDependencies: model => {
      const header = model.header;
      const target = header?.model.context.actions;

      return { current: header && target ? { generation: header.model.context.generation, lifetime: header.lifetime, pageId: target.pageId } : null };
    },
    dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
      ? scopedStream(resources, current.generation, pageNodeStream(resources.client(current.generation), current.pageId)
        .pipe(Stream.map(message => Message.Header({ generation: current.generation, lifetime: current.lifetime, message }))))
      : Stream.empty,
  }),
  headerAccess: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, id: Schema.String, isAdmin: Schema.Boolean })) }, {
    modelToDependencies: model => {
      const header = model.header;
      const access = header?.model.actions.access;

      return { current: header && access?.open ? { generation: header.model.context.generation, lifetime: header.lifetime, id: access.id, isAdmin: header.model.context.viewer.isAdmin } : null };
    },
    dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
      ? scopedStream(resources, current.generation, accessStream(resources.client(current.generation), current)
        .pipe(Stream.map(message => Message.Header({ generation: current.generation, lifetime: current.lifetime, message }))))
      : Stream.empty,
  }),
  homeSpaces: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number })) }, {
    modelToDependencies: model => ({ current: model.session && model.child._tag === 'Home'
      ? { generation: model.session.reporter, lifetime: model.child.lifetime } : null }),
    dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
      ? scopedStream(resources, current.generation, spacesStream(resources.client(current.generation))
        .pipe(Stream.map(message => Message.Home({ lifetime: current.lifetime, message }))))
      : Stream.empty,
  }),
  folderTree: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, space: Schema.String, path: Schema.String })) }, {
    modelToDependencies: model => ({ current: model.session && model.child._tag === 'Folder'
      ? { generation: model.session.reporter, lifetime: model.child.lifetime, space: model.child.model.space, path: model.child.model.path } : null }),
    dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
      ? scopedStream(resources, current.generation, treeStream(resources.client(current.generation), current.space, current.path)
        .pipe(Stream.map(message => Message.Folder({ lifetime: current.lifetime, message }))))
      : Stream.empty,
  }),
  folderAuthz: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, id: Schema.String })) }, {
    modelToDependencies: model => {
      const listing = model.child._tag === 'Folder' ? model.child.model.listing : null;

      return { current: model.session && model.child._tag === 'Folder' && listing?._tag === 'Ready'
        ? { generation: model.session.reporter, lifetime: model.child.lifetime, id: listing.folder.id } : null };
    },
    dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
      ? scopedStream(resources, current.generation, authzStream(resources.client(current.generation), current.id)
        .pipe(Stream.map(message => Message.Folder({ lifetime: current.lifetime, message }))))
      : Stream.empty,
  }),
  folderRole: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, space: Schema.String, member: Schema.Boolean })) }, {
    modelToDependencies: model => {
      const phase = model.auth.phase;

      return { current: model.session && model.child._tag === 'Folder' && model.child.model.listing._tag === 'NoAccess' && phase._tag === 'Authenticated'
        ? { generation: model.session.reporter, lifetime: model.child.lifetime, space: model.child.model.space, member: phase.state.memberships[model.child.model.space] !== undefined } : null };
    },
    dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
      ? scopedStream(resources, current.generation, membershipStream(resources.client(current.generation), current.space, current.member)
        .pipe(Stream.map(message => Message.Folder({ lifetime: current.lifetime, message }))))
      : Stream.empty,
  }),
  ...spaceHomeSubscriptions(resources),
  ...settingsSubscriptions(resources),
  pollImport: liftChild(importSubscriptions.poll,
    model => model.session && model.child._tag === 'ImportReport' ? { ...model.child, generation: model.session.reporter } : null,
    (lifetime, message) => Message.ImportReport({ lifetime, message }), resources),
  focusTrash: liftChild(trashSubscriptions.focus,
    model => model.session && model.child._tag === 'Trash' ? { ...model.child, generation: model.session.reporter } : null,
    (lifetime, message) => Message.Trash({ lifetime, message }), resources),
}));
