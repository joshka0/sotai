-- The tool calls and reasoning of the run that wrote an assistant answer
-- (ADR 0027): a JSON array of steps, null when the run had none.
ALTER TABLE ai_messages ADD COLUMN IF NOT EXISTS steps jsonb;
