import { Schema } from 'effect';
import { describe, expect, it } from 'vitest';
import { AssistantSettingsValue } from './accountSchemas';

describe('AssistantSettingsValue', () => {
  it('accepts every runtime the settings route answers with', () => {
    const summary = { model: 'm', credentialSource: 'agent-service', credentialReadiness: 'ready' };
    expect(Schema.is(AssistantSettingsValue)({ runtime: 'off' })).toBe(true);
    expect(Schema.is(AssistantSettingsValue)({ runtime: 'bedrock', ...summary })).toBe(true);
    expect(Schema.is(AssistantSettingsValue)({ runtime: 'agent', ...summary })).toBe(true);
  });
});
