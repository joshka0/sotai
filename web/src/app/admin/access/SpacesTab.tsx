import { useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { ChevronDown, Users } from 'lucide-react';
import type { User } from '@shared/contracts';
import type { AccessMatrix } from '@shared/accessBatch';
import { Button } from '../../ui/Button';
import { ComboBox } from '../../ui/ComboBox';
import { Select } from '../../ui/Select';
import { ReadableSpaceDetails } from './ReadableSpaceDetails';
import { accessMatrixKey, accessRoles, cellKey, type AccessRole, type CellState } from './useAccessSave';

type Space = AccessMatrix['spaces'][number];

type Subject = { type: 'user' | 'group'; id: string; name: string; detail?: string };

type Save = (change: { space: string; subject: { type: 'user' | 'group'; id: string }; role: AccessRole }) => Promise<void>;

const roleOf = (space: Space, type: string, id: string): AccessRole => space.grants.find((g) => g.type === type && g.id === id)?.role ?? 'none';

/** A role control that saves on change; it locks while saving and shows a refusal under itself. */
export function RoleSelect({ label, value, cell, onChange }: { label: string; value: AccessRole; cell?: CellState; onChange: (role: AccessRole) => void }) {
  const saving = cell && 'saving' in cell ? cell.saving : undefined;

  return (
    <span className="flex flex-col items-end gap-1" aria-busy={saving ? true : undefined}>
      <Select
        size="sm"
        aria-label={label}
        value={saving ?? value}
        disabled={!!saving}
        className="min-w-32"
        onChange={(e) => {
          const role = accessRoles.find((r) => r === e.target.value);

          if (role && role !== value) onChange(role);
        }}
      >
        {accessRoles.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </Select>
      {cell && 'refused' in cell && (
        <span role="alert" className="max-w-56 text-right text-small text-danger">
          {cell.refused}
        </span>
      )}
    </span>
  );
}

/**
 * Spaces as quiet rows; one opens to its members: Everyone and groups first, then people, each with a role.
 * Personal spaces (ADR 0047) are listed apart, each with its owner's name, under the action that hands them out.
 * Owner exception on main (2026-11-17): this React control stays until a Foldkit admin screen replaces it.
 */
export function SpacesTab({ matrix, users, cells, save }: { matrix: AccessMatrix; users: User[]; cells: Record<string, CellState>; save: Save }) {
  const [open, setOpen] = useState<string | null>(null);
  const groups = [...matrix.groups].sort((a, b) => (a.id === 'everyone' ? -1 : b.id === 'everyone' ? 1 : a.name.localeCompare(b.name)));
  const team = matrix.spaces.filter((space) => space.kind !== 'personal');
  const personal = matrix.spaces.filter((space) => space.kind === 'personal');
  const ownerName = (space: Space) => users.find((user) => user.id === space.owner)?.name ?? 'removed person';

  const row = (space: Space, label?: string) => (
    <SpaceRow
      key={space.id}
      space={space}
      label={label}
      groups={groups}
      users={users}
      cells={cells}
      save={save}
      open={open === space.id}
      onToggle={() => setOpen((current) => (current === space.id ? null : space.id))}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <ul className="flex flex-col gap-2">{team.map((space) => row(space))}</ul>
      <section aria-labelledby="admin-personal-spaces" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h3 id="admin-personal-spaces" className="text-body font-medium text-foreground">Personal spaces</h3>
          <CreatePersonalSpaces />
        </div>
        {personal.length === 0
          ? <p className="text-small text-muted">No personal spaces yet.</p>
          : <ul className="flex flex-col gap-2">{personal.map((space) => row(space, ownerName(space)))}</ul>}
      </section>
    </div>
  );
}

/** Gives each active person without one a personal space; the answer says how many were made and who was refused. */
function CreatePersonalSpaces() {
  const client = useQueryClient();
  const create = useMutation({
    mutationFn: api.createPersonalSpaces,
    onSuccess: () => client.invalidateQueries({ queryKey: accessMatrixKey }),
  });
  const result = create.data;

  return (
    <span className="flex items-center gap-3">
      {result && (
        <span role="status" className="text-small text-muted">
          {result.created.length} created{result.refused.length ? `, ${result.refused.length} refused` : ''}
        </span>
      )}
      {create.isError && <span role="alert" className="text-small text-danger">Could not create personal spaces.</span>}
      <Button variant="secondary" isDisabled={create.isPending} onPress={() => create.mutate()}>
        Create personal spaces
      </Button>
    </span>
  );
}

function SpaceRow({
  space,
  label,
  groups,
  users,
  cells,
  save,
  open,
  onToggle,
}: {
  space: Space;
  /** The owner's name, for a personal space. */
  label?: string;
  groups: AccessMatrix['groups'];
  users: User[];
  cells: Record<string, CellState>;
  save: Save;
  open: boolean;
  onToggle: () => void;
}) {
  const panelId = useId();
  const people = space.grants.filter((g) => g.type === 'user').length;
  const everyone = roleOf(space, 'group', 'everyone');

  const summary =
    everyone === 'none'
      ? 'members only'
      : `everyone can ${everyone === 'viewer' ? 'read' : everyone === 'commenter' ? 'comment' : everyone === 'editor' ? 'edit' : 'manage'}`;

  return (
    <li className={`overflow-hidden rounded-xl border ${open ? 'border-accent' : 'border-edge shadow-panel'} bg-panel`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <span aria-hidden className="grid size-8 flex-none place-items-center rounded-lg bg-[var(--kit-secondary)] text-muted">
          <Users size={15} />
        </span>
        <span className="min-w-0 flex-1 text-body font-medium text-foreground">
          {space.name}
          <span className="block truncate text-small font-normal text-muted">
            {label ? `${label} · ` : ''}{people} {people === 1 ? 'person' : 'people'} · {summary}
          </span>
        </span>
        <ChevronDown aria-hidden size={14} className={`flex-none text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={panelId} className="flex flex-col gap-3 border-t border-edge px-3 py-3">
          <MembersPanel space={space} groups={groups} users={users} cells={cells} save={save} />
          <footer className="flex justify-end border-t border-edge pt-3">
            <ReadableSpaceDetails space={space.id} />
          </footer>
        </div>
      )}
    </li>
  );
}

function MembersPanel({
  space,
  groups,
  users,
  cells,
  save,
}: {
  space: Space;
  groups: AccessMatrix['groups'];
  users: User[];
  cells: Record<string, CellState>;
  save: Save;
}) {
  const [query, setQuery] = useState(''),
    [picked, setPicked] = useState<Subject | null>(null),
    [role, setRole] = useState<AccessRole>('viewer');

  const groupRows: Subject[] = groups
    .filter((g) => g.id === 'everyone' || roleOf(space, 'group', g.id) !== 'none')
    .map((g) => ({
      type: 'group',
      id: g.id,
      name: g.id === 'everyone' ? 'Everyone' : g.name,
      detail: g.id === 'everyone' ? 'Every signed-in person' : 'Group',
    }));

  const personRows: Subject[] = users
    .filter((u) => roleOf(space, 'user', u.id) !== 'none')
    .map((u) => ({ type: 'user', id: u.id, name: u.name, detail: u.email }));

  const candidates: Subject[] = [
    ...groups
      .filter((g) => g.id !== 'everyone' && roleOf(space, 'group', g.id) === 'none')
      .map((g) => ({ type: 'group' as const, id: g.id, name: g.name, detail: 'Group' })),
    ...users.filter((u) => roleOf(space, 'user', u.id) === 'none').map((u) => ({ type: 'user' as const, id: u.id, name: u.name, detail: u.email })),
  ];

  const typed = query.trim().toLowerCase();
  const matches = typed && !picked ? candidates.filter((c) => `${c.name} ${c.detail ?? ''}`.toLowerCase().includes(typed)).slice(0, 8) : [];

  const row = (s: Subject) => {
    const value = roleOf(space, s.type, s.id);

    return (
      <li key={`${s.type}:${s.id}`} className="flex items-center gap-3 py-1">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body text-foreground">{s.name}</span>
          {s.detail && <span className="truncate text-small text-muted">{s.detail}</span>}
        </span>
        <RoleSelect
          label={`${space.name}, ${s.name === 'Everyone' ? 'everyone' : s.name}`}
          value={value}
          cell={cells[cellKey(space.id, s.type, s.id)]}
          onChange={(r) => void save({ space: space.id, subject: { type: s.type, id: s.id }, role: r })}
        />
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();

          if (!picked) return;
          void save({ space: space.id, subject: { type: picked.type, id: picked.id }, role }).then(() => {
            setPicked(null);
            setQuery('');
          });
        }}
      >
        <div className="min-w-0 flex-1">
          <ComboBox
            listboxId={`add-${space.id}`}
            ariaLabel={`Add people or groups to ${space.name}`}
            placeholder="Add people or groups"
            value={query}
            onChange={(v) => {
              setQuery(v);
              setPicked(null);
            }}
            onSelect={(o) => {
              const c = candidates.find((x) => `${x.type}:${x.id}` === o.value);

              if (c) {
                setPicked(c);
                setQuery(c.name);
              }
            }}
            options={matches.map((c) => ({ value: `${c.type}:${c.id}`, label: c.name, hint: c.detail }))}
          />
        </div>
        <Select aria-label="Role for the new member" value={role} onChange={(e) => setRole(e.target.value as AccessRole)}>
          {accessRoles
            .filter((r) => r !== 'none')
            .map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
        </Select>
        <Button type="submit" variant="primary" isDisabled={!picked}>
          Add
        </Button>
      </form>
      <h3 className="text-small font-semibold uppercase tracking-wider text-muted">Everyone and groups</h3>
      <ul className="flex flex-col">{groupRows.map(row)}</ul>
      <h3 className="text-small font-semibold uppercase tracking-wider text-muted">People · {personRows.length}</h3>
      {personRows.length ? <ul className="flex flex-col">{personRows.map(row)}</ul> : <p className="text-small text-muted">No one is added by name yet.</p>}
    </div>
  );
}

/** The open person row's list: every space where the person has a role, each with its role control. */
export function PersonSpaces({ user, matrix, cells, save }: { user: User; matrix: AccessMatrix; cells: Record<string, CellState>; save: Save }) {
  const spaces = matrix.spaces.filter((s) => roleOf(s, 'user', user.id) !== 'none');

  if (!spaces.length) return <p className="basis-full text-small text-muted">No space role of their own; groups may still give access.</p>;

  return (
    <ul className="flex basis-full flex-col">
      {spaces.map((space) => (
        <li key={space.id} className="flex items-center gap-3 py-1">
          <span className="min-w-0 flex-1 truncate text-body text-foreground">{space.name}</span>
          <RoleSelect
            label={`${space.name}, ${user.name}`}
            value={roleOf(space, 'user', user.id)}
            cell={cells[cellKey(space.id, 'user', user.id)]}
            onChange={(r) => void save({ space: space.id, subject: { type: 'user', id: user.id }, role: r })}
          />
        </li>
      ))}
    </ul>
  );
}
