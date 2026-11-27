import { Schema } from 'effect';
import { InviteState } from './inviteModel';

export const Role = Schema.Literals(['viewer', 'commenter', 'editor', 'manager']);

export const GrantKind = Schema.Literals(['user', 'group', 'agent']);

/** What the node endpoint says about a space, folder or page for this person. */
export const Node = Schema.Struct({
  id: Schema.String,
  type: Schema.Literals(['instance', 'space', 'folder', 'page']),
  role: Schema.String,
  can: Schema.Record(Schema.String, Schema.Boolean),
  restricted: Schema.optional(Schema.Boolean),
  space: Schema.optional(Schema.Struct({ id: Schema.String, name: Schema.String, people: Schema.Number, editors: Schema.Number })),
});

export const Grant = Schema.Struct({ relation: Schema.Struct({ $: Schema.String }), object: Schema.String, subject: Schema.String, value: Schema.Number });

export const Person = Schema.Struct({ id: Schema.String, name: Schema.String, email: Schema.String });

/** A person a user grant names, from the grants answer (B11): the email only for an instance admin. */
export const GrantPerson = Schema.Struct({ id: Schema.String, name: Schema.String, email: Schema.optional(Schema.String) });

/** One line of the access history of a space: who, what and when (ADR 0047). */
export const HistoryLine = Schema.Struct({ actor: Schema.String, text: Schema.String, time: Schema.NullOr(Schema.String) });

/** The access history section of a space's dialog. Closed at first; the audit is read when it opens. */
export const History = Schema.Struct({
  open: Schema.Boolean,
  status: Schema.Literals(['loading', 'error', 'ready']),
  lines: Schema.mutable(Schema.Array(HistoryLine)),
  showAll: Schema.Boolean,
});

export type History = typeof History.Type;

export const initHistory: History = { open: false, status: 'loading', lines: [], showAll: false };

const loadable = <S extends Schema.Top>(value: S) => Schema.Struct({ status: Schema.Literals(['loading', 'error', 'ready']), data: Schema.NullOr(value) });

export const Access = Schema.Struct({
  /** Whether the open page follows its space, from the node the button reads. Null until it is known, or when it is not for this person. */
  restricted: Schema.NullOr(Schema.Boolean),
  open: Schema.Boolean,
  /** The space slug or the page id of the dialog. */
  id: Schema.String,
  title: Schema.NullOr(Schema.String),
  node: loadable(Node),
  grants: loadable(Schema.mutable(Schema.Array(Grant))),
  /** The directory the search reads. Only an instance admin has it. */
  users: Schema.NullOr(Schema.mutable(Schema.Array(Person))),
  /** The people the grants name, so a manager without the directory sees names, not ids. */
  people: Schema.mutable(Schema.Array(GrantPerson)),
  query: Schema.String,
  /** The match the arrow keys are on. -1 when the keys have not moved yet. */
  activePerson: Schema.Number,
  picked: Schema.NullOr(Schema.String),
  role: Role,
  busy: Schema.Boolean,
  error: Schema.String,
  showAll: Schema.Boolean,
  /** The invitation panel, which takes the place of the list inside the same dialog. */
  invite: Schema.NullOr(InviteState),
  /** For an instance admin: false while the check that email resolution needs is failing (ADR 0042). Null until read, and for everyone else. */
  emailSharing: Schema.NullOr(Schema.Boolean),
  history: History,
});

export type Access = typeof Access.Type;

export const initAccess: Access = {
  restricted: null, open: false, id: '', title: null, node: { status: 'loading', data: null }, grants: { status: 'loading', data: null }, users: null, people: [],
  query: '', activePerson: -1, picked: null, role: 'viewer', busy: false, error: '', showAll: false, invite: null, emailSharing: null, history: initHistory,
};

/** The dialog starts over; what the button reads of the page stays. */
export const closedAccess = (access: Access): Access => ({ ...initAccess, restricted: access.restricted });
