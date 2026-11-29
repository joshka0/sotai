import { useQuery } from '@tanstack/react-query';
import type { AssistantSettings } from '@shared/assistantRuntime';
import { api } from '../api';

/** The assistant exists: a runtime is selected, and Cursor has a key or allows personal keys. */
export function isAssistantEnabled(settings: AssistantSettings | undefined): boolean {
  if (settings?.runtime === 'cursor') return settings.apiKeyConfigured || settings.personalKeysAllowed;

  return settings?.runtime === 'bedrock';
}

/** The assistant exists for this instance (or for `space`, whose shared key counts). */
export function useAssistantEnabled(space: string | null = null) {
  const { data } = useQuery({ queryKey: ['assistant', 'settings', space], queryFn: () => api.getAssistantSettings(space) });

  return isAssistantEnabled(data);
}
