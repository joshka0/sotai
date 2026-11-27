-- The welcome tour is offered once per person (ADR 0050): its dismissal is stored as the hint `welcome-tour`.
ALTER TABLE users DROP CONSTRAINT users_dismissed_hints_known;
ALTER TABLE users ADD CONSTRAINT users_dismissed_hints_known
  CHECK (dismissed_hints <@ ARRAY['ask-ai', 'graph', 'table', 'welcome-tour']::text[]);
