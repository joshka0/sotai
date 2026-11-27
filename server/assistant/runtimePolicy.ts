/**
 * The instance assistant runtime (docs/adr/0016-assistant-runtime.md): `off`,
 * `cursor`, `bedrock` or `agent`, stored in instance_assistant_settings
 * (db/migrations/059_assistant_runtime.sql). This process is the only writer,
 * so the stored value is cached after the first read. Database replies can
 * arrive in any order, so every reply goes through `adopt`: the cache moves
 * only to a newer revision, and a change tells the run manager in the same
 * synchronous step. A run checks its abort signal right before each provider
 * or tool step, so no step can start under a runtime that is no longer
 * selected.
 */
import {
  ASSISTANT_OFF,
  assistantRuntimePolicyBodySchema,
  type AssistantRuntime,
  type AssistantRuntimePolicy,
  type AssistantRuntimePolicyBody,
} from '../../shared/contracts.js';
import { queryOne } from '../db/pool.js';
import { HttpError } from '../errors.js';

interface PolicyRow {
  runtime: string;
  bedrock_model_id: string | null;
  runtime_revision: number;
}

let cached: AssistantRuntimePolicy | undefined;

const listeners = new Set<(policy: AssistantRuntimePolicy) => void>();

function toPolicy(row: PolicyRow | undefined): AssistantRuntimePolicy {
  if (!row) throw new Error('instance_assistant_settings has no row');

  const body = assistantRuntimePolicyBodySchema.parse(
    row.runtime === 'bedrock' ? { runtime: row.runtime, bedrockModelId: row.bedrock_model_id } : { runtime: row.runtime },
  );

  return { ...body, revision: row.runtime_revision };
}

/** Keeps the newer of `policy` and the cache, tells the listeners when the cache moved, and returns the cache. */
function adopt(policy: AssistantRuntimePolicy): AssistantRuntimePolicy {
  if (cached && cached.revision >= policy.revision) return cached;
  cached = policy;

  for (const listener of listeners) listener(policy);

  return policy;
}

/** The stored policy. A failed read refuses (503); it never falls back to a default runtime. */
export async function currentPolicy(): Promise<AssistantRuntimePolicy> {
  if (cached) return cached;
  let stored: AssistantRuntimePolicy;

  try {
    stored = toPolicy(await queryOne<PolicyRow>('SELECT runtime, bedrock_model_id, runtime_revision FROM instance_assistant_settings WHERE id = 1'));
  } catch (error) {
    console.warn('assistant runtime: the stored setting cannot be read:', error instanceof Error ? error.name : 'unknown error');
    throw new HttpError(503, 'The assistant setting cannot be read', 'ASSISTANT_RUNTIME_UNAVAILABLE', 'configuration');
  }

  return adopt(stored);
}

/** The policy, or a 409 when the assistant is off. */
export async function requireRuntimeOn(): Promise<AssistantRuntimePolicy & { runtime: Exclude<AssistantRuntime, 'off'> }> {
  const policy = await currentPolicy();

  if (policy.runtime === 'off') throw new HttpError(409, 'The assistant is off on this instance', ASSISTANT_OFF);

  return policy;
}

/** Refuses (409) a Cursor-only operation — key storage, key check, Cursor model — unless Cursor is the selected runtime. */
export async function requireCursorRuntime(): Promise<void> {
  await currentPolicy();
  assertCursorRuntime();
}

/** The same refusal from the cache, without I/O: an outbound Cursor call checks it in the same synchronous step as the call. */
export function assertCursorRuntime(): void {
  const runtime = cached?.runtime;

  if (runtime !== 'cursor') throw new HttpError(409, 'Cursor is not the assistant runtime of this instance', runtime === 'off' ? ASSISTANT_OFF : 'ASSISTANT_RUNTIME_UNAVAILABLE');
}

/** Called synchronously each time the cache moves to a newer revision, before the call that moved it resolves. */
export function onPolicyChange(listener: (policy: AssistantRuntimePolicy) => void): void {
  listeners.add(listener);
}

/** The cached policy without I/O, for checks that must not yield; undefined before the first read. */
export function cachedPolicy(): AssistantRuntimePolicy | undefined {
  return cached;
}

/** Stores `body` and returns the policy in effect: this save, or a newer one whose reply arrived first. */
export async function savePolicy(body: AssistantRuntimePolicyBody, actorId: string): Promise<AssistantRuntimePolicy> {
  const row = await queryOne<PolicyRow>(
    `UPDATE instance_assistant_settings
        SET runtime = $1, bedrock_model_id = $2, runtime_revision = runtime_revision + 1, updated_by = $3, updated_at = now()
      WHERE id = 1
      RETURNING runtime, bedrock_model_id, runtime_revision`,
    [body.runtime, body.runtime === 'bedrock' ? body.bedrockModelId : null, actorId],
  );

  return adopt(toPolicy(row));
}
