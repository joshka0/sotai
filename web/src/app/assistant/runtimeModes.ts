import type { AssistantSettings, CursorAssistantSettings } from '@shared/contracts';

/** The chat can send: Agent and Bedrock without a key, Cursor with a key and a loadable SDK, never while Off. */
export function runtimeReady(settings: AssistantSettings | undefined): boolean {
  if (settings?.runtime === 'cursor') return settings.apiKeyConfigured && settings.runtimeAvailable;

  return settings?.runtime === 'bedrock' || settings?.runtime === 'agent';
}

/** The Cursor variant of the settings, or undefined under Off and Bedrock. */
export function cursorSettings(settings: AssistantSettings | undefined): CursorAssistantSettings | undefined {
  if (settings?.runtime === 'cursor') return settings;

  return undefined;
}
