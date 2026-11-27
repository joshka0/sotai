import { z } from 'zod';

// ---------- AI assistant runtime, 2026-10-27 — docs/adr/0016-assistant-runtime.md ----------
// One instance setting selects who runs the assistant: nobody (`off`), Cursor,
// Amazon Bedrock, or the external agent service (`agent`, docs/adr/0030-agent-runtime.md;
// selectable only when AGENT_SERVICE_URL is set). A new instance starts `off`. Only a cookie-authenticated
// instance administrator reads or changes it:
//   GET /api/admin/assistant/runtime  → AssistantRuntimePolicy
//   PUT /api/admin/assistant/runtime  body AssistantRuntimePolicyBody → AssistantRuntimePolicy,
//       after every active run of a stopped runtime has settled; 503 when that
//       shutdown does not finish in time (the new setting is stored anyway).

export const ASSISTANT_RUNTIMES = ['off', 'cursor', 'bedrock', 'agent'] as const;

export type AssistantRuntime = (typeof ASSISTANT_RUNTIMES)[number];

/** The approved Bedrock inference profiles. The ID goes to AWS unchanged; there is no alias and no fallback. */
export const BEDROCK_MODELS = [{ id: 'eu.anthropic.claude-haiku-5-5', label: 'Claude Haiku 5.5' }] as const;

export type BedrockModelId = (typeof BEDROCK_MODELS)[number]['id'];

const bedrockModelIds = BEDROCK_MODELS.map((model) => model.id) as [BedrockModelId, ...BedrockModelId[]];

/** Unknown fields are refused (400): the body can never carry a key, an endpoint, a region or a provider. */
export const assistantRuntimePolicyBodySchema = z.discriminatedUnion('runtime', [
  z.object({ runtime: z.literal('off') }).strict(),
  z.object({ runtime: z.literal('cursor') }).strict(),
  z.object({ runtime: z.literal('bedrock'), bedrockModelId: z.enum(bedrockModelIds) }).strict(),
  z.object({ runtime: z.literal('agent') }).strict(),
]);

export type AssistantRuntimePolicyBody = z.infer<typeof assistantRuntimePolicyBodySchema>;

/** `revision` counts stored changes; a run records the revision it was admitted under. */
export type AssistantRuntimePolicy = AssistantRuntimePolicyBody & { revision: number };

/**
 * Where the Cursor key a run will use comes from. Resolution order (server/assistant/cursorKeys.ts
 * `resolveApiKey(userId, space)`): `personal` (skipped when the instance policy
 * `personalKeysAllowed` is false) → `space` (the current space's shared key) →
 * `instance` (instance-wide shared key) → `environment` (CURSOR_API_KEY) → `none`.
 */
export type AssistantKeySource = 'personal' | 'space' | 'instance' | 'environment' | 'none';

/** Bedrock credentials: unknown until a request runs; a settings or catalog read never marks them ready. */
export type BedrockCredentialReadiness = 'unchecked' | 'ready' | 'unavailable';

export interface CursorAssistantSettings {
  runtime: 'cursor';
  /** 'auto' or the id of a Cursor model. */
  model: string;
  apiKeyConfigured: boolean;
  apiKeySource: AssistantKeySource;
  /** The name of the key that Cursor returned during the check (personal, space or instance key; null for environment/none). */
  apiKeyName: string | null;
  /** Instance policy: may members use their own personal key? `false` hides the personal-key UI and ignores a stored personal key. */
  personalKeysAllowed: boolean;
  /** SOTAI_SECRET is configured — the key can be saved encrypted. */
  encryptionAvailable: boolean;
  /** Node >= 22.13 — the Cursor SDK can be loaded. */
  runtimeAvailable: boolean;
}

export interface BedrockAssistantSettings {
  runtime: 'bedrock';
  model: BedrockModelId;
  /** The AWS SDK default credential chain of the server; no key is stored or accepted. */
  credentialSource: 'aws-default-chain';
  credentialReadiness: BedrockCredentialReadiness;
}

/** The model name of a conversation under the `agent` runtime: the service chooses the model, and Sotai stores no model ID. */
export const AGENT_SERVICE_MODEL = 'agent-service';

/** The agent service holds its own model and credentials, and Sotai does not check them. */
export interface AgentAssistantSettings {
  runtime: 'agent';
  model: typeof AGENT_SERVICE_MODEL;
  credentialSource: 'agent-service';
  credentialReadiness: 'unchecked';
}

/** GET /api/assistant/settings?space=<slug> — `space` lets the Cursor variant report that space's shared key. */
export type AssistantSettings = { runtime: 'off' } | CursorAssistantSettings | BedrockAssistantSettings | AgentAssistantSettings;

/**
 * The safe category of an `ASSISTANT_PROVIDER_FAILED` error event and of a
 * 503 refusal before admission. Never the provider's own message. Absent for
 * an uncategorized failure.
 */
export type AssistantFailureReason =
  | 'credentials'
  | 'access_denied'
  | 'throttled'
  | 'unavailable'
  | 'protocol'
  | 'stream'
  | 'limit'
  | 'timeout'
  | 'configuration';

/** POST /api/public/spaces/:slug/assistant/runs. Unknown fields are refused (400): a visitor cannot name a mode or an identity. */
export const publicAssistantRunBodySchema = z.object({
  message: z.string().trim().min(1).max(4000),
  conversationId: z.string().uuid().optional(),
  guestToken: z.string().max(128).optional(),
  /** The page the visitor is reading — navigation context for the answer; ignored unless it is a public page of this space. */
  pageId: z.string().trim().max(100).optional(),
}).strict();

export type PublicAssistantRunBody = z.infer<typeof publicAssistantRunBodySchema>;

/** 409 code of a refused start: the runtime is off. */
export const ASSISTANT_OFF = 'ASSISTANT_OFF';
