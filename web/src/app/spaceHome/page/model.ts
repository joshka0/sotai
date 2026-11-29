import { spaceAccessRoleSchema } from '@shared/contracts';
import { Schema } from 'effect';
import { Failure } from '../../fk/failure';
import { Model as Folder, Row, RowIcon } from '../../folder/page/model';
import { Remote } from '../../sidebar/page/schemas';
import { GuestEntry } from '../../guestAccess';

export const Role = Schema.Literals(spaceAccessRoleSchema.options);

export type Role = typeof Role.Type;

/**
 * What `GET /api/resolve?path=index.md` says. `Missing` is a 404: the space may have no `index.md` and still exist, so the
 * tree decides. `Forbidden` is a 403. A response without an id is `Failed`, never a page.
 */
export const Resolve = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Ready', { id: Schema.String }),
  Schema.TaggedStruct('Missing', {}),
  Schema.TaggedStruct('Forbidden', {}),
  Schema.TaggedStruct('Failed', { failure: Failure }),
]);

export type Resolve = typeof Resolve.Type;

/** What the space list says about this space. It is optional metadata: without it the slug names the space and no report link shows. */
export const Info = Schema.Struct({ name: Schema.String, importJobId: Schema.NullOr(Schema.String), role: Schema.NullOr(Role) });

export type Info = typeof Info.Type;

/** One row of the section tree, in reading order. `parent` is '' at the top level. `emoji` is '' when the page has no icon of its own. */
export const Section = Schema.Struct({
  id: Schema.String, label: Schema.String, emoji: Schema.String, icon: RowIcon,
  depth: Schema.Number, parent: Schema.String, expandable: Schema.Boolean, to: Schema.String,
});

export type Section = typeof Section.Type;

export const Recent = Schema.Struct({ id: Schema.String, title: Schema.String, section: Schema.String, updatedAt: Schema.String, to: Schema.String });

export type Recent = typeof Recent.Type;

/** What the panel shows of the tree, and what the first steps need of it. `index` is the root `index.md`: the only page the first step asks to edit. */
export const Overview = Schema.Struct({
  pages: Schema.Number,
  updated: Schema.NullOr(Schema.String),
  sections: Schema.mutable(Schema.Array(Section)),
  recent: Schema.mutable(Schema.Array(Recent)),
  index: Schema.NullOr(Schema.Struct({ id: Schema.String, updatedAt: Schema.String })),
  hasOtherPage: Schema.Boolean,
  baseIds: Schema.mutable(Schema.Array(Schema.String)),
});

export type Overview = typeof Overview.Type;

/**
 * The space's tree. `Missing` is a 404. `Ready.rootPage` is the root `home`, `index.md` or `README.md`, and `rows` are the
 * top-level entries without the root `_templates` folder, for the listing a space without a root page shows.
 */
export const Tree = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Missing', {}),
  Schema.TaggedStruct('Failed', { failure: Failure }),
  Schema.TaggedStruct('Ready', { rootPage: Schema.NullOr(Schema.String), rows: Schema.mutable(Schema.Array(Row)), overview: Overview }),
]);

export type Tree = typeof Tree.Type;

/** The server data of the first steps. A part that is not asked for (a viewer's, or a page the space does not have) stays `Loading` and is ignored. */
export const Facts = Schema.Struct({
  history: Remote(Schema.NullOr(Schema.String)),
  bases: Schema.Record(Schema.String, Remote(Schema.Boolean)),
  people: Remote(Schema.NullOr(Schema.Number)),
  assistant: Remote(Schema.Boolean),
  conversations: Remote(Schema.Number),
});

export type Facts = typeof Facts.Type;

/** The section tree: the branches that are open, and the row that is its one tab stop. */
export const Sections = Schema.Struct({ open: Schema.mutable(Schema.Array(Schema.String)), focus: Schema.String });

export const Model = Schema.Struct({
  space: Schema.String,
  locale: Schema.String,
  /** The viewer's role from the session. The space list fills in when the session has none. */
  role: Schema.NullOr(Role),
  info: Schema.NullOr(Info),
  resolve: Resolve,
  tree: Tree,
  facts: Facts,
  sections: Sections,
  /** A guest's top-level entries for the notice (my-access). Asked only of a guest; `Failed` leaves the list out. */
  guest: Remote(Schema.mutable(Schema.Array(GuestEntry))),
  /** The root listing and its actions and dialogs, and the no access screen: the folder screen's, for the space root. */
  folder: Folder,
});

export type Model = typeof Model.Type;
