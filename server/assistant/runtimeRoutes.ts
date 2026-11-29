/**
 * GET and PUT /api/admin/assistant/runtime — the instance assistant runtime
 * (docs/adr/0016-assistant-runtime.md). Cookie session and instance
 * administrator only: a PAT or OAuth token gets 403, like every
 * administrative route. A space administrator cannot select a runtime.
 *
 * PUT stores the new policy first, so admission closes at once, then waits for
 * the runs of a stopped runtime to settle. When they do not settle within the
 * shutdown window the answer is 503, and the new policy stays stored.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { assistantRuntimePolicyBodySchema, type AssistantRuntimePolicy, type User } from '../../shared/contracts.js';
import * as session from '../auth/session.js';
import { recordAudit } from '../audit.js';
import { assertNotDemo } from '../demo.js';
import { HttpError } from '../errors.js';
import { agentServiceUrl } from './agentConfig.js';
import { parseBody } from '../validate.js';
import { RUNTIME_SHUTDOWN_MS, settleRunsOutside } from './runDrain.js';
import { currentPolicy, savePolicy } from './runtimePolicy.js';

function requireRuntimeAdmin(request: FastifyRequest): User {
  session.requireCookieAuth(request);

  return session.requireInstanceAdmin(request);
}

export function registerAssistantRuntimeRoutes(app: FastifyInstance): void {
  app.get('/api/admin/assistant/runtime', async (request): Promise<AssistantRuntimePolicy> => {
    requireRuntimeAdmin(request);

    return currentPolicy();
  });

  app.put('/api/admin/assistant/runtime', async (request): Promise<AssistantRuntimePolicy> => {
    assertNotDemo('Changing the assistant runtime');
    const user = requireRuntimeAdmin(request);
    const body = parseBody(assistantRuntimePolicyBodySchema, request.body);

    if (body.runtime === 'agent' && !agentServiceUrl()) throw new HttpError(409, 'AGENT_SERVICE_URL is not set on this server', 'ASSISTANT_RUNTIME_UNAVAILABLE', 'configuration');
    // The answer is the policy in effect: a newer save that landed first stays in effect. The audit records this save.
    const policy = await savePolicy(body, user.id);
    recordAudit(user.id, 'assistant.runtime', 'instance', { runtime: body.runtime, ...(body.runtime === 'bedrock' ? { model: body.bedrockModelId } : {}) });

    if (!(await settleRunsOutside(policy.runtime, RUNTIME_SHUTDOWN_MS))) {
      throw new HttpError(503, 'The assistant setting is saved, but active runs did not stop in time', 'ASSISTANT_SHUTDOWN_INCOMPLETE');
    }

    return policy;
  });
}
