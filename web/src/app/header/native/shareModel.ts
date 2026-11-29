import { Schema } from 'effect';
import { Placement } from './placement';

export const Share = Schema.Struct({
  open: Schema.NullOr(Placement),
  /** The row keys of the links of the page. Null until the first read. The ids and addresses of the links are in `shareLinks`, not here: the id is the secret token. */
  links: Schema.NullOr(Schema.mutable(Schema.Array(Schema.String))),
  failed: Schema.Boolean,
  creating: Schema.Boolean,
  /** The row key of the link that Revoke asks about. */
  revoking: Schema.NullOr(Schema.String),
  busy: Schema.Boolean,
  markdown: Schema.Boolean,
  expiry: Schema.String,
});

export type Share = typeof Share.Type;

export const initShare: Share = { open: null, links: null, failed: false, creating: false, revoking: null, busy: false, markdown: false, expiry: '' };
