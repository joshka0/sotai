import { Schema } from 'effect';

/** A row of the invitations. The server also sends the link; it holds the token, so it is not kept here. */
export const InviteRow = Schema.Struct({
  id: Schema.String, email: Schema.String, isAdmin: Schema.Boolean, expiresAt: Schema.String, acceptedAt: Schema.NullOr(Schema.String),
  grants: Schema.mutable(Schema.Array(Schema.Struct({ node: Schema.String, role: Schema.String }))),
});

export const InviteState = Schema.Struct({
  /** Null while the list is read, the string `failed` is the "not live" state. */
  list: Schema.Struct({ status: Schema.Literals(['loading', 'failed', 'ready']), rows: Schema.mutable(Schema.Array(InviteRow)) }),
  creating: Schema.Boolean,
  role: Schema.Literals(['viewer', 'commenter', 'editor', 'manager']),
  /** The days as typed: a field that is empty or not a whole number between 1 and the maximum is not valid. */
  days: Schema.String,
  email: Schema.String,
  busy: Schema.Boolean,
  /** The invitation link made just now is on screen. The link is in `inviteLink`, not here: it holds the token. */
  reveal: Schema.Boolean,
  copied: Schema.Boolean,
  revoking: Schema.NullOr(Schema.String),
  revokeBusy: Schema.Boolean,
  formError: Schema.NullOr(Schema.String),
});

export type InviteState = typeof InviteState.Type;

export const initInvite: InviteState = {
  list: { status: 'loading', rows: [] }, creating: false, role: 'viewer', days: '7', email: '', busy: false, reveal: false, copied: false,
  revoking: null, revokeBusy: false, formError: null,
};
