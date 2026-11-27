-- The assistant runtime `agent` (docs/adr/0030-agent-runtime.md): the external
-- agent service runs the model and the tool loop. A conversation of this
-- runtime has no Cursor session, and a run records the token counts the service
-- reports when it completes.
ALTER TABLE instance_assistant_settings
  DROP CONSTRAINT instance_assistant_settings_runtime_check,
  ADD CONSTRAINT instance_assistant_settings_runtime_check CHECK (runtime IN ('off', 'cursor', 'bedrock', 'agent'));

ALTER TABLE ai_conversations
  DROP CONSTRAINT ai_conversations_runtime_check,
  ADD CONSTRAINT ai_conversations_runtime_check CHECK (runtime IN ('cursor', 'bedrock', 'agent'));

ALTER TABLE ai_runs
  DROP CONSTRAINT ai_runs_runtime_check,
  ADD CONSTRAINT ai_runs_runtime_check CHECK (runtime IN ('cursor', 'bedrock', 'agent')),
  ADD COLUMN input_tokens integer CHECK (input_tokens >= 0),
  ADD COLUMN output_tokens integer CHECK (output_tokens >= 0);
