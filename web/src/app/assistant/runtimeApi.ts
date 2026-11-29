import type { AssistantRuntimePolicy, AssistantRuntimePolicyBody } from '@shared/contracts';
import { request } from '../api-request';

/** The instance assistant runtime (instance admins, cookie session). */
export const runtimeApi = {
  get: () => request<AssistantRuntimePolicy>('/api/admin/assistant/runtime'),
  save: (body: AssistantRuntimePolicyBody) =>
    request<AssistantRuntimePolicy>('/api/admin/assistant/runtime', { method: 'PUT', body: JSON.stringify(body) }),
};

/** Query key of the runtime policy; the assistant settings depend on it too. */
export const RUNTIME_KEY = ['assistant', 'runtime'] as const;
