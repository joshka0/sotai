import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';

/** What the space list says right now. `target` is the space `/` opens, or null when the list is empty. */
export const Listing = Schema.Union([
  Schema.Struct({ _tag: Schema.Literal('Loading') }),
  Schema.Struct({ _tag: Schema.Literal('Failed') }),
  Schema.Struct({ _tag: Schema.Literal('Ready'), target: Schema.NullOr(Schema.String), firstRun: Schema.Boolean }),
]);

export type Listing = typeof Listing.Type;

export const Message = defineMessageUnion({
  ListChanged: { listing: Listing },
});

export type Message = typeof Message.Type;
