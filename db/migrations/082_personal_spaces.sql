-- Personal spaces (ADR 0047, JOS-38): a space is a team space or one person's personal space.
-- Existing spaces become team spaces. A personal space names its owner; a removed owner leaves it without one
-- (ON DELETE SET NULL), and an administrator deletes or reassigns it. At most one personal space per owner.
-- Identical across both UI builds (operator decision 2026-11-17).
ALTER TABLE spaces
  ADD COLUMN kind text NOT NULL DEFAULT 'team' CHECK (kind IN ('team', 'personal')),
  ADD COLUMN owner_id uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD CONSTRAINT spaces_owner_only_personal CHECK (kind = 'personal' OR owner_id IS NULL);

CREATE UNIQUE INDEX spaces_one_personal_per_owner ON spaces (owner_id) WHERE kind = 'personal';
