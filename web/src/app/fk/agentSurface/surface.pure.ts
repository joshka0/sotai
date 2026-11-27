// Spike (malleable UI): the agent surface of a Foldkit screen. Pure: no DOM, no I/O.
//
// A screen's Messages are already the complete list of what can happen to it. A surface picks the
// Messages an agent may send, says what each one does, and decides for each call whether the screen
// would accept it from the person at this moment. An accepted call becomes the real Message and goes
// through the screen's own `update`, so every server effect still meets the server's authorization.
// The surface grants nothing: it can only narrow what the person could do by hand.
import { Exit, Schema, Predicate, Data, type JsonSchema } from 'effect';

/** Why a call was refused. `hidden` does not say whether such a Message exists. */
export type RefusalCode = 'hidden' | 'invalid' | 'forbidden' | 'unavailable';

export type Refusal = Readonly<{ code: RefusalCode; reason: string }>;

export type Admission<Msg> =
  | Readonly<Data.TaggedEnum<{ 'Accepted': { message: Msg } }>>
  | Readonly<Data.TaggedEnum<{ 'Refused': { refusal: Refusal } }>>;

/**
 * A Message variant schema as `defineMessageUnion` makes it: a tagged struct.
 * `Msg` is the screen's Message union; a variant's type is one member of it.
 */
export type VariantSchema<Msg = unknown> = Schema.Decoder<Msg> & { readonly fields: Schema.Struct.Fields };

/** One Message the agent may send. */
export type Exposure<Model, Msg> = Readonly<{
  /** The variant from the screen's Message union, e.g. `Message.RowToggled`. */
  variant: VariantSchema<Msg>;
  /** What sending it does, for the agent. Written for a model, not for a person. */
  description: string;
  /** A rule of who may send it at all. A tool that fails it is not listed, and a call is refused as `forbidden`. */
  allowed?: (model: Model) => boolean;
  /**
   * Whether the screen offers this exact message now, as the view would. Null when it does; else the reason
   * (`unavailable`), or a refusal with its own code when the person may never send this value.
   */
  offered?: (model: Model, message: Msg) => string | Refusal | null;
}>;

/**
 * A secret field the agent may write and never read (ui-sdk's `data-agent-secret`). The value never enters a
 * Foldkit message, the model, the log or a tool result: the page writes it into the DOM field `target`, then the
 * screen gets `filled`, which says only that the field has text. The tool's input is `{ value: string }`,
 * 1 to 4096 characters.
 */
export type SecretExposure<Model, Msg> = Readonly<{
  description: string;
  allowed?: (model: Model) => boolean;
  /** Null when the field is shown now; else the reason (`unavailable`), or a refusal with its own code. */
  offered?: (model: Model) => string | Refusal | null;
  /** The DOM element id of the field. */
  target: string;
  /** The message the screen gets after the page wrote the value. */
  filled: Msg;
}>;

export type SecretAdmission<Msg> =
  | Readonly<Data.TaggedEnum<{ 'Accepted': { target: string; filled: Msg } }>>
  | Readonly<Data.TaggedEnum<{ 'Refused': { refusal: Refusal } }>>;

interface AdmissionDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: Admission<this['A']>;
}

export const Admission = Data.taggedEnum<AdmissionDefinition>();

interface SecretAdmissionDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: SecretAdmission<this['A']>;
}

export const SecretAdmission = Data.taggedEnum<SecretAdmissionDefinition>();

export const MAX_SECRET = 4096;

export type Policy<Model, Msg> = Readonly<{
  /** Prefix of every tool name, e.g. `sidebar`. */
  screen: string;
  exposures: Readonly<Record<string, Exposure<Model, Msg>>>;
  /** Write-only fields, by tool suffix. A suffix is never also a key of `exposures`. */
  secrets?: Readonly<Record<string, SecretExposure<Model, Msg>>>;
  /** What the agent may read of the model: an allow-list projection, never the model itself. */
  view: (model: Model) => Schema.JsonObject;
  /**
   * The names of the effects an accepted message starts (`update` is pure, so this is a dry run of it).
   * The agent learns that a change is on its way to the server before the view shows it.
   */
  effects?: (model: Model, message: Msg) => ReadonlyArray<string>;
}>;

export type Tool = Readonly<{ name: string; description: string; inputSchema: JsonSchema.JsonSchema }>;

const argsOf = (variant: VariantSchema): Schema.Struct.Fields => {
  const { _tag: _, ...rest } = variant.fields;

  return rest;
};

/**
 * The JSON Schema of a Message's fields, without its tag, closed to other fields as `admit` is.
 * Effect writes the schema of the JSON codec: a number field also lists the strings "Infinity" and "NaN",
 * which `admit` refuses because it decodes the type side. Agent-facing messages should carry no numbers.
 */
export const inputSchemaOf = (variant: VariantSchema) => {
  // Effect writes an empty struct as "any object or array"; tool hosts want an object schema.
  if (Object.keys(argsOf(variant)).length === 0) return { type: 'object', properties: {}, additionalProperties: false };
  const document = Schema.toJsonSchemaDocument(Schema.Struct(argsOf(variant)), { onExcessProperty: 'error' });
  // SAFETY: Schema.toJsonSchemaDocument produced this definitions map; only its keys are inspected here.
  const definitions = document.definitions;

  // SAFETY: Schema.Struct produced an object JSON Schema document; the branch adds only its generated definitions.
  return Object.keys(definitions).length === 0 ? document.schema : { ...document.schema, $defs: definitions };
};

const toolName = (screen: string, tag: string): string => `${screen}.${tag}`;

/** The tools this person may use on this screen now. A Message the person may never send is not listed. */
export const toolList = <Model, Msg>(policy: Policy<Model, Msg>, model: Model): ReadonlyArray<Tool> =>
  [
    ...Object.entries(policy.exposures)
      .filter(([, exposure]) => exposure.allowed?.(model) ?? true)
      .map(([tag, exposure]) => ({ name: toolName(policy.screen, tag), description: exposure.description, inputSchema: inputSchemaOf(exposure.variant) })),
    ...Object.entries(policy.secrets ?? {})
      .filter(([, exposure]) => exposure.allowed?.(model) ?? true)
      .map(([tag, exposure]) => ({ name: toolName(policy.screen, tag), description: exposure.description, inputSchema: {
        type: 'object', properties: { value: { type: 'string', minLength: 1, maxLength: MAX_SECRET } },
        required: ['value'], additionalProperties: false,
      } })),
  ];

const refuse = <Msg>(code: RefusalCode, reason: string): Admission<Msg> => Admission.Refused({ refusal: { code, reason } });

/**
 * Decides one call. The order matters: an unexposed name is refused before its arguments are read,
 * so a refusal never tells the agent whether an internal Message of that name exists.
 */
export const admit = <Model, Msg>(policy: Policy<Model, Msg>, model: Model, call: Readonly<{ name: string; args: unknown }>): Admission<Msg> => {
  const prefix = `${policy.screen}.`;
  const tag = call.name.startsWith(prefix) ? call.name.slice(prefix.length) : null;
  const exposure = tag !== null && Object.hasOwn(policy.exposures, tag) ? policy.exposures[tag] : undefined;

  if (tag === null || !exposure) return refuse('hidden', `${call.name} is not a tool of this screen`);

  if (!(exposure.allowed?.(model) ?? true)) return refuse('forbidden', `${call.name} is not available to you`);
  const args = call.args ?? {};

  if (!Predicate.isObjectOrArray(args) || Array.isArray(args) || Object.hasOwn(args, '_tag')) return refuse('invalid', 'arguments must be an object of the listed fields');
  // The variant decodes its encoded form, which carries the tag: the tool name gives it, the args never do (checked above).
  const encoded = Object.fromEntries([...Object.entries(args), ['_tag', tag]]);
  const decoded = Schema.decodeUnknownExit(exposure.variant, { onExcessProperty: 'error' })(encoded);

  if (Exit.isFailure(decoded)) return refuse('invalid', `arguments do not match ${call.name}'s schema`);
  const message = decoded.value;
  const notOffered = exposure.offered?.(model, message) ?? null;

  if (notOffered === null) return Admission.Accepted({ message });

  return Predicate.isString(notOffered) ? refuse('unavailable', notOffered) : Admission.Refused({ refusal: notOffered });
};

/**
 * Decides one secret fill. Same order as `admit`: a name that is not a secret tool of this screen is `hidden`
 * before the args are read; then `allowed` (`forbidden`); then args, which must be exactly `{ value }` with a
 * string of 1 to MAX_SECRET characters (`invalid`); then `offered`. `value` is checked and never returned.
 * With `value` undefined only the name, `allowed` and `offered` are checked: the root's second admission, which
 * never sees the value. `toolList` lists secret tools after the exposures, with the `{ value }` input schema.
 * `admit` refuses a secret tool name as `hidden`, so a tour plan cannot hold one.
 */
export const admitSecret = <Model, Msg>(
  policy: Policy<Model, Msg>, model: Model, call: Readonly<{ name: string; args: unknown }>, withValue: boolean,
): SecretAdmission<Msg> => {
  const prefix = `${policy.screen}.`;
  const tag = call.name.startsWith(prefix) ? call.name.slice(prefix.length) : null;
  const exposure = tag !== null && policy.secrets && Object.hasOwn(policy.secrets, tag) ? policy.secrets[tag] : undefined;
  const refused = (code: RefusalCode, reason: string): SecretAdmission<Msg> => SecretAdmission.Refused({ refusal: { code, reason } });

  if (!exposure) return refused('hidden', `${call.name} is not a tool of this screen`);

  if (!(exposure.allowed?.(model) ?? true)) return refused('forbidden', `${call.name} is not available to you`);

  if (withValue) {
    const args = call.args;

    if (!args || !Predicate.isObjectOrArray(args) || Array.isArray(args) || Object.keys(args).length !== 1
      || !('value' in args) || !Predicate.isString(args.value) || !args.value.length || args.value.length > MAX_SECRET)
      return refused('invalid', 'arguments must be exactly { value: string } with 1 to 4096 characters');
  }

  const notOffered = exposure.offered?.(model) ?? null;

  if (notOffered !== null) return Predicate.isString(notOffered) ? refused('unavailable', notOffered) : SecretAdmission.Refused({ refusal: notOffered });

  return SecretAdmission.Accepted({ target: exposure.target, filled: exposure.filled });
};

/** What the agent reads of the screen. */
export const readView = <Model, Msg>(policy: Policy<Model, Msg>, model: Model): Schema.JsonObject => policy.view(model);
