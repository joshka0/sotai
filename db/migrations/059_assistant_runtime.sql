-- Assistant runtime selection (2026-10-27, docs/adr/0016-assistant-runtime.md).
-- The instance selects one runtime: off, cursor or bedrock. Every instance,
-- new or existing, starts off: a stored key or AWS credentials never select a
-- runtime by themselves. An instance administrator selects one explicitly.
ALTER TABLE instance_assistant_settings
  ADD COLUMN runtime text NOT NULL DEFAULT 'off' CHECK (runtime IN ('off', 'cursor', 'bedrock')),
  ADD COLUMN bedrock_model_id text,
  ADD COLUMN runtime_revision integer NOT NULL DEFAULT 0 CHECK (runtime_revision >= 0),
  ADD CONSTRAINT instance_assistant_bedrock_model CHECK ((runtime = 'bedrock') = (bedrock_model_id IS NOT NULL));

-- Conversation provenance: existing conversations are Cursor conversations;
-- the server always names the runtime of a new one.
-- A Bedrock conversation has no Cursor session; a conversation never moves to
-- another runtime (a start under another runtime creates a new conversation).
ALTER TABLE ai_conversations ADD COLUMN runtime text NOT NULL DEFAULT 'cursor' CHECK (runtime IN ('cursor', 'bedrock'));
ALTER TABLE ai_conversations ALTER COLUMN cursor_agent_id DROP NOT NULL;
ALTER TABLE ai_conversations ADD CONSTRAINT ai_conversations_cursor_session
  CHECK ((runtime = 'cursor') = (cursor_agent_id IS NOT NULL));

-- Run provenance: the runtime and the configuration the run was admitted
-- under. Earlier runs are Cursor runs whose model and revision were not kept.
ALTER TABLE ai_runs
  ADD COLUMN runtime text NOT NULL DEFAULT 'cursor' CHECK (runtime IN ('cursor', 'bedrock')),
  ADD COLUMN model_id text,
  ADD COLUMN region text,
  ADD COLUMN config_revision integer;
ALTER TABLE ai_runs ADD CONSTRAINT ai_runs_bedrock_provenance
  CHECK (runtime <> 'bedrock' OR (model_id IS NOT NULL AND region IS NOT NULL AND config_revision IS NOT NULL));
