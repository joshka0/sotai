import * as Dialog from '@foldkit/ui/dialog';
import { Schema } from 'effect';
import { Model as NoAccess } from '../../noAccess/page/model';

export const RowIcon = Schema.Literals(['folder', 'board', 'table', 'pdf', 'form', 'database', 'sheet', 'presentation', 'fileText']);

/** One entry of the listing, ready to draw: where it goes, its label and the title attribute that tells duplicates apart. */
export const Row = Schema.Struct({ id: Schema.String, to: Schema.String, label: Schema.String, hint: Schema.String, icon: RowIcon });

export type Row = typeof Row.Type;

export const Folder = Schema.Struct({ id: Schema.String, path: Schema.String, title: Schema.String });

/** A node a folder can move into. The id is what the move endpoint takes. */
export const Place = Schema.Struct({ id: Schema.String, path: Schema.String });

export type Place = typeof Place.Type;

/**
 * What the tree says about this route's folder. `NoSpace` is a 404 of the tree, `NoAccess` a 403. `NoFolder` is a tree
 * without a folder at the path; `found` is the node that is there when it is not a folder, and still names the header.
 */
export const Listing = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Failed', {}),
  Schema.TaggedStruct('NoAccess', {}),
  Schema.TaggedStruct('NoSpace', {}),
  Schema.TaggedStruct('NoFolder', { found: Schema.NullOr(Schema.Struct({ path: Schema.String, title: Schema.String })) }),
  Schema.TaggedStruct('Ready', { folder: Folder, rows: Schema.mutable(Schema.Array(Row)), destinations: Schema.mutable(Schema.Array(Place)) }),
]);

export type Listing = typeof Listing.Type;

/** What the viewer may do with the folder. No action shows until it is `Ready`, and a failed read never grants one. */
export const Authz = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Failed', {}),
  Schema.TaggedStruct('Ready', { folder: Schema.Boolean, create: Schema.Boolean, move: Schema.Boolean, remove: Schema.Boolean }),
]);

export type Authz = typeof Authz.Type;

/** The one dialog this screen opens itself. New page and Access are the shell's dialogs. */
export const Panel = Schema.Union([
  Schema.TaggedStruct('None', {}),
  /** `onlyMe`: the folder is created already restricted to its creator (ADR 0047). */
  Schema.TaggedStruct('NewFolder', { name: Schema.String, onlyMe: Schema.Boolean }),
  Schema.TaggedStruct('Move', { destination: Schema.String }),
  Schema.TaggedStruct('Delete', {}),
]);

export type Panel = typeof Panel.Type;

export const Model = Schema.Struct({
  space: Schema.String,
  path: Schema.String,
  locale: Schema.String,
  listing: Listing,
  authz: Authz,
  panel: Panel,
  /** A write is on its way. A second press while it is sends nothing. */
  busy: Schema.Boolean,
  error: Schema.String,
  noAccess: NoAccess,
  dialog: Dialog.Model,
});

export type Model = typeof Model.Type;
