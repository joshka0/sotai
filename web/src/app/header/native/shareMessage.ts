import { Schema } from 'effect';
import { Placement } from './placement';

/** The row keys of the links of the page, or null when the read failed. */
const Keys = Schema.NullOr(Schema.mutable(Schema.Array(Schema.String)));

export const shareMessages = {
  ShareToggled: { placement: Placement },
  ShareClosed: { restoreFocus: Schema.Boolean },
  ShareLoaded: { pageId: Schema.String, keys: Keys },
  ShareMarkdown: { value: Schema.Boolean },
  ShareExpiry: { value: Schema.String },
  ShareCreateRequested: {},
  ShareCreated: { pageId: Schema.String, keys: Keys },
  ShareCopyRequested: { id: Schema.String },
  ShareRevokeAsked: { id: Schema.String },
  ShareRevokeCancelled: {},
  ShareRevokeConfirmed: {},
  ShareRevoked: { pageId: Schema.String, ok: Schema.Boolean, keys: Keys },
} as const;
