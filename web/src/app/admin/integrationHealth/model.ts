/** The integration checks an instance admin sees (ADR 0042 preflight), as GET /api/admin/integration-health answers them. */
import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';

export const INTEGRATION_HEALTH_URL = '/api/admin/integration-health';

/** The query key of the answer: the Access page and the sharing dialog read one copy. */
export const INTEGRATION_HEALTH_KEY = ['integration-health'] as const;

export const Check = Schema.Struct({
  kind: Schema.Literal('graph-domains'),
  label: Schema.String,
  permission: Schema.String,
  state: Schema.Literals(['ok', 'failing', 'unknown']),
  checkedAt: Schema.NullOr(Schema.String),
  reason: Schema.NullOr(Schema.String),
  fix: Schema.NullOr(Schema.String),
});

export type Check = typeof Check.Type;

export const Health = Schema.Struct({ checks: Schema.Array(Check), emailSharing: Schema.Boolean });

export type Health = typeof Health.Type;

export const Model = Schema.Struct({
  locale: Schema.String,
  health: Schema.Union([
    Schema.TaggedStruct('Loading', {}),
    Schema.TaggedStruct('Failed', {}),
    Schema.TaggedStruct('Ready', { health: Health }),
  ]),
});

export type Model = typeof Model.Type;

export const Message = defineMessageUnion({
  Loaded: { health: Health },
  Failed: {},
  ChangedLocale: { locale: Schema.String },
});

export type Message = typeof Message.Type;
