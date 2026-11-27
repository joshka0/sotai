import { Schema } from 'effect';
import { defineTaggedUnion } from 'foldkit/schema';
import { SIDEBAR_DEFAULT_WIDTH, clampSidebarWidth } from '../../sidebar/sidebarWidth';

export const HeaderInfo = Schema.Struct({
  pageId: Schema.optional(Schema.String),
  pagePath: Schema.String,
  title: Schema.String,
  icon: Schema.optional(Schema.String),
  table: Schema.optional(Schema.Struct({
    activeViewId: Schema.String,
    views: Schema.mutable(Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String }))),
  })),
  fileActions: Schema.optional(Schema.Boolean),
});

export type HeaderInfo = typeof HeaderInfo.Type;

export const HeaderContext = Schema.Struct({
  space: Schema.String, pageId: Schema.NullOr(Schema.String), pagePath: Schema.NullOr(Schema.String),
  spaceName: Schema.String, canEdit: Schema.Boolean, isLocal: Schema.Boolean,
  ancestors: Schema.mutable(Schema.Array(Schema.Struct({ path: Schema.String, title: Schema.String }))),
});

export type HeaderContext = typeof HeaderContext.Type;

export const PresencePerson = Schema.Struct({
  key: Schema.String, name: Schema.String, username: Schema.optional(Schema.String),
  color: Schema.String, isSelf: Schema.Boolean,
});

export const Model = Schema.Struct({
  lifetime: Schema.Number,
  collapsed: Schema.Boolean,
  width: Schema.Number,
  mobileOpen: Schema.Boolean,
  searchOpen: Schema.Boolean,
  searchQuery: Schema.String,
  searchVersion: Schema.Number,
  header: Schema.NullOr(HeaderInfo),
  headerContext: Schema.NullOr(HeaderContext),
  rename: Schema.Struct({ editing: Schema.Boolean, draft: Schema.String, optimistic: Schema.NullOr(Schema.String), sequence: Schema.Number }),
  presence: Schema.mutable(Schema.Array(PresencePerson)),
  presenceOpen: Schema.Boolean,
  presenceFresh: Schema.Boolean,
  presenceSequence: Schema.Number,
});

export type Model = typeof Model.Type;

export const Message = defineTaggedUnion({
  ToggleSidebar: {},
  SetWidth: { width: Schema.Number },
  CloseMobile: {},
  OpenSearch: { query: Schema.String },
  CloseSearch: {},
  HeaderChanged: { info: Schema.NullOr(HeaderInfo) },
  HeaderContextChanged: { context: HeaderContext },
  PresenceChanged: { people: Schema.mutable(Schema.Array(PresencePerson)) },
  PresenceEnter: {},
  PresenceLeave: {},
  PresenceToggle: {},
  PresenceClose: {},
  PresenceCloseDue: { sequence: Schema.Number },
  StartRename: {},
  EditRename: { draft: Schema.String },
  CommitRename: {},
  CancelRename: {},
  RenameSettled: { sequence: Schema.Number, error: Schema.NullOr(Schema.String) },
  OpenAncestor: { path: Schema.String },
});

export type Message = typeof Message.Type;

export const init = (collapsed: boolean, width = SIDEBAR_DEFAULT_WIDTH): Model => ({
  lifetime: 0, collapsed, width: clampSidebarWidth(width), mobileOpen: false, searchOpen: false, searchQuery: '', searchVersion: 0,
  header: null, headerContext: null, presence: [], presenceOpen: false, presenceFresh: false, presenceSequence: 0,
  rename: { editing: false, draft: '', optimistic: null, sequence: 0 },
});

export function update(model: Model, message: Message): Model {
  switch (message._tag) {
    case 'ToggleSidebar': return { ...model, collapsed: !model.collapsed, mobileOpen: !model.mobileOpen };
    case 'SetWidth': {
      const width = clampSidebarWidth(message.width);

      return width === model.width ? model : { ...model, width };
    }

    case 'CloseMobile': return model.mobileOpen ? { ...model, mobileOpen: false } : model;
    case 'OpenSearch': return { ...model, searchOpen: true, searchQuery: message.query, searchVersion: model.searchVersion + 1 };
    case 'CloseSearch': return model.searchOpen ? { ...model, searchOpen: false } : model;
    case 'HeaderChanged': {
      if (JSON.stringify(model.header) === JSON.stringify(message.info)) return model;
      const changedPage = model.header?.pageId !== message.info?.pageId || model.header?.pagePath !== message.info?.pagePath;

      return { ...model, header: message.info, headerContext: changedPage ? null : model.headerContext,
        rename: changedPage ? { editing: false, draft: '', optimistic: null, sequence: model.rename.sequence + 1 }
          : model.header?.title !== message.info?.title ? { ...model.rename, optimistic: null } : model.rename };
    }

    case 'HeaderContextChanged': return JSON.stringify(model.headerContext) === JSON.stringify(message.context) ? model : { ...model, headerContext: message.context };
    case 'PresenceChanged': return JSON.stringify(model.presence) === JSON.stringify(message.people) ? model : {
      ...model, presence: message.people, presenceOpen: message.people.length < 2 ? false : model.presenceOpen,
      presenceSequence: model.presenceSequence + (message.people.length < 2 ? 1 : 0),
    };
    case 'PresenceEnter': return model.presence.length < 2 ? model : { ...model, presenceOpen: true, presenceFresh: !model.presenceOpen || model.presenceFresh, presenceSequence: model.presenceSequence + 1 };
    case 'PresenceLeave': return model.presenceOpen ? { ...model, presenceSequence: model.presenceSequence + 1 } : model;
    // A tap sends enter, focus and click together: the click must not close what its own enter just opened.
    case 'PresenceToggle': return model.presence.length < 2 ? model : { ...model, presenceOpen: model.presenceFresh || !model.presenceOpen, presenceFresh: false, presenceSequence: model.presenceSequence + 1 };
    case 'PresenceClose': return model.presenceOpen ? { ...model, presenceOpen: false, presenceSequence: model.presenceSequence + 1 } : model;
    case 'PresenceCloseDue': return model.presenceOpen && model.presenceSequence === message.sequence ? { ...model, presenceOpen: false } : model;
    case 'StartRename': return model.header ? { ...model, rename: { ...model.rename, editing: true, draft: model.rename.optimistic ?? model.header.title } } : model;
    case 'EditRename': return model.rename.editing ? { ...model, rename: { ...model.rename, draft: message.draft } } : model;
    case 'CommitRename': {
      if (!model.rename.editing || !model.header) return model;
      const title = model.rename.draft.trim();
      const changed = title && title !== (model.rename.optimistic ?? model.header.title);

      return { ...model, rename: { ...model.rename, editing: false,
        optimistic: changed ? title : model.rename.optimistic, sequence: model.rename.sequence + (changed ? 1 : 0) } };
    }

    case 'CancelRename': return model.rename.editing ? { ...model, rename: { ...model.rename, editing: false } } : model;
    case 'RenameSettled': return message.sequence === model.rename.sequence && message.error
      ? { ...model, rename: { ...model.rename, optimistic: null } } : model;
    case 'OpenAncestor': return model;
  }
}
