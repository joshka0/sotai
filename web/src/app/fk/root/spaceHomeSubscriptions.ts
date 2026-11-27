import { Schema, Stream } from 'effect';
import { Subscription } from 'foldkit';
import { type Message as FolderMessage } from '../../folder/page/message';
import { authzStream, membershipStream } from '../../folder/page/observers';
import { Message as SpaceHomeMessage } from '../../spaceHome/page/message';
import { Role, type Model as SpaceHomeModel } from '../../spaceHome/page/model';
import { factsStream, lookupStream, myAccessStream, treeStream } from '../../spaceHome/page/observers';
import { isGuest, pageOf, wantsTree } from '../../spaceHome/page/rules';
import { BASES_READ, canEditOf, indexHomeOf } from '../../spaceHome/page/steps';
import type { SessionResources } from '../session/resources';
import { Message } from './message';
import { type Model } from './model';
import { scopedStream } from './scopedStream';

const Where = Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, space: Schema.String });

type Current = Readonly<{ generation: number; lifetime: number; home: SpaceHomeModel }>;

/** The space home the root holds, with the session and route lifetime its streams belong to. */
const currentOf = (model: Model): Current | null =>
  model.session && model.child._tag === 'SpaceHome' ? { generation: model.session.reporter, lifetime: model.child.lifetime, home: model.child.model } : null;

/** The observers of the space home. Each one runs while its need holds, under the session's lease, and tells the screen of its own route lifetime. */
export const spaceHomeSubscriptions = (resources: SessionResources) => Subscription.make<Model, Message>()(entry => {
  const toHome = (lifetime: number) => (message: SpaceHomeMessage): Message => Message.SpaceHome({ lifetime, message });
  const toFolder = (lifetime: number) => (message: FolderMessage): Message => Message.SpaceHome({ lifetime, message: SpaceHomeMessage.Folder({ message }) });

  return {
    spaceHomeLookup: entry({ current: Schema.NullOr(Where) }, {
      modelToDependencies: model => {
        const current = currentOf(model);

        return { current: current ? { generation: current.generation, lifetime: current.lifetime, space: current.home.space } : null };
      },
      dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
        ? scopedStream(resources, current.generation, lookupStream(resources.client(current.generation), current.space).pipe(Stream.map(toHome(current.lifetime))))
        : Stream.empty,
    }),
    spaceHomeTree: entry({ current: Schema.NullOr(Where) }, {
      modelToDependencies: model => {
        const current = currentOf(model);

        return { current: current && wantsTree(current.home) ? { generation: current.generation, lifetime: current.lifetime, space: current.home.space } : null };
      },
      dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
        ? scopedStream(resources, current.generation, treeStream(resources.client(current.generation), current.space).pipe(Stream.map(toHome(current.lifetime))))
        : Stream.empty,
    }),
    spaceHomeGuest: entry({ current: Schema.NullOr(Where) }, {
      modelToDependencies: model => {
        const current = currentOf(model);

        return { current: current && isGuest(current.home) ? { generation: current.generation, lifetime: current.lifetime, space: current.home.space } : null };
      },
      dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
        ? scopedStream(resources, current.generation, myAccessStream(resources.client(current.generation), current.space).pipe(Stream.map(toHome(current.lifetime))))
        : Stream.empty,
    }),
    spaceHomeAuthz: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, id: Schema.String })) }, {
      modelToDependencies: model => {
        const current = currentOf(model);
        const listing = current?.home.folder.listing;

        return { current: current && listing?._tag === 'Ready' ? { generation: current.generation, lifetime: current.lifetime, id: listing.folder.id } : null };
      },
      dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
        ? scopedStream(resources, current.generation, authzStream(resources.client(current.generation), current.id).pipe(Stream.map(toFolder(current.lifetime))))
        : Stream.empty,
    }),
    spaceHomeRole: entry({ current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, role: Schema.NullOr(Role) })) }, {
      modelToDependencies: model => {
        const current = currentOf(model);
        const phase = model.auth.phase;

        return { current: current && phase._tag === 'Authenticated'
          ? { generation: current.generation, lifetime: current.lifetime, role: phase.state.memberships[current.home.space] ?? null } : null };
      },
      dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
        ? scopedStream(resources, current.generation, Stream.make(SpaceHomeMessage.ChangedRole({ role: current.role })).pipe(Stream.map(toHome(current.lifetime))))
        : Stream.empty,
    }),
    spaceHomeNoAccess: entry({ current: Schema.NullOr(Schema.Struct({ ...Where.fields, member: Schema.Boolean })) }, {
      modelToDependencies: model => {
        const current = currentOf(model);
        const phase = model.auth.phase;

        return { current: current && current.home.resolve._tag === 'Forbidden' && phase._tag === 'Authenticated'
          ? { generation: current.generation, lifetime: current.lifetime, space: current.home.space, member: phase.state.memberships[current.home.space] !== undefined } : null };
      },
      dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
        ? scopedStream(resources, current.generation, membershipStream(resources.client(current.generation), current.space, current.member)
          .pipe(Stream.map(toFolder(current.lifetime))))
        : Stream.empty,
    }),
    spaceHomeFacts: entry({ current: Schema.NullOr(Schema.Struct({
      ...Where.fields, canEdit: Schema.Boolean, historyId: Schema.NullOr(Schema.String), baseIds: Schema.Array(Schema.String), conversations: Schema.Boolean,
    })) }, {
      modelToDependencies: model => {
        const current = currentOf(model);
        const tree = current?.home.tree;

        if (!current || tree?._tag !== 'Ready') return { current: null };
        const { home } = current;

        return { current: {
          generation: current.generation, lifetime: current.lifetime, space: home.space, canEdit: canEditOf(home),
          historyId: indexHomeOf(tree.overview, pageOf(home))?.id ?? null, baseIds: tree.overview.baseIds.slice(0, BASES_READ),
          conversations: home.facts.assistant._tag === 'Ready' && home.facts.assistant.value,
        } };
      },
      dependenciesToStream: ({ current }) => current && resources.isCurrent(current.generation)
        ? scopedStream(resources, current.generation, factsStream(resources.client(current.generation), current).pipe(Stream.map(toHome(current.lifetime))))
        : Stream.empty,
    }),
  };
});
