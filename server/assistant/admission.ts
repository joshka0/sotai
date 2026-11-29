/**
 * Selects the runtime of a run being admitted, after the caller's identity and
 * navigation checks. The selection is immutable for the run's lifetime.
 *
 * After a runtime change, admission stays closed until every run of another
 * runtime has stopped its provider work, so the new provider never starts
 * while the old one still works. It does not wait for their terminal saves.
 * When they do not stop within the shutdown window the answer is 503
 * `ASSISTANT_SHUTDOWN_INCOMPLETE`.
 *
 * - Off: 409. No key, credential or provider is looked at.
 * - Bedrock: the deployment's AWS configuration must pass
 *   bedrock/environment.ts. No Cursor key is read.
 * - Agent: AGENT_SERVICE_URL must be set. No key or AWS configuration is read.
 * - Cursor: the existing key resolution (cursorKeys.ts); a public site never
 *   uses a personal key because its system user has none.
 */
import { randomUUID } from 'node:crypto';
import type { User } from '../../shared/contracts.js';
import { conflict, HttpError } from '../errors.js';
import { AGENT_SERVICE_MODEL, agentServiceUrl } from './agentConfig.js';
import { bedrockEnvironment } from './bedrock/environment.js';
import { resolveApiKey } from './cursorKeys.js';
import { cursorRuntimeAvailable } from './cursorRuntime.js';
import { assistantNoKeyMessage, publicAssistantNoKeyMessage } from './messages.js';
import type { RuntimeSelection } from './runtime.js';
import { requireRuntimeOn } from './runtimePolicy.js';
import { quiesceRunsOutside, RUNTIME_SHUTDOWN_MS } from './runDrain.js';
import * as assistantStore from './store.js';

export async function admitRuntime(user: User, space: string | null, publicSite: boolean): Promise<RuntimeSelection> {
  const policy = await requireRuntimeOn();

  if (!(await quiesceRunsOutside(policy.runtime, RUNTIME_SHUTDOWN_MS))) {
    throw new HttpError(503, 'The assistant is still stopping the runs of its previous runtime', 'ASSISTANT_SHUTDOWN_INCOMPLETE');
  }

  if (policy.runtime === 'agent') {
    if (!agentServiceUrl()) throw new HttpError(503, 'The agent service is not configured on this instance', 'ASSISTANT_RUNTIME_UNAVAILABLE', 'configuration');

    return { runtime: 'agent', revision: policy.revision };
  }

  if (policy.runtime === 'bedrock') {
    return { runtime: 'bedrock', revision: policy.revision, modelId: policy.bedrockModelId, ...(await bedrockEnvironment()) };
  }

  if (!cursorRuntimeAvailable()) throw new HttpError(503, 'Cursor SDK requires Node.js 22.13 or newer');
  const resolved = await resolveApiKey(user.id, space);

  if (!resolved) throw conflict(publicSite ? publicAssistantNoKeyMessage() : assistantNoKeyMessage());

  return { runtime: 'cursor', revision: policy.revision, apiKey: resolved.apiKey };
}

/** The runtime fields of a new conversation under `selection`. A conversation stays with its runtime. */
export async function newConversationRuntime(selection: RuntimeSelection, userId: string) {
  if (selection.runtime === 'agent') return { runtime: 'agent', cursorAgentId: null, model: AGENT_SERVICE_MODEL } as const;

  if (selection.runtime === 'bedrock') return { runtime: 'bedrock', cursorAgentId: null, model: selection.modelId } as const;

  return { runtime: 'cursor', cursorAgentId: `agent-${randomUUID()}`, model: await assistantStore.getModel(userId) } as const;
}
