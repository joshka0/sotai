import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { User } from '@shared/contracts';
import type { AccessMatrix as MatrixData } from '@shared/accessBatch';
import { DataGrid } from '../../ui/DataGrid';
import type { DataGridColumn } from '../../ui/DataGrid';
import { request } from '../../api-request';
import { Select } from '../../ui/Select';
import { ReadableSpaceDetails } from './ReadableSpaceDetails';
import { SectionHeading } from './SectionHeading';
import { accessMatrixKey, accessRoles as roles, cellKey as key, useAccessSave } from './useAccessSave';

type Space = MatrixData['spaces'][number];

export function AccessMatrix({ users }: { users: User[] }) {
  const matrix = useQuery({ queryKey: accessMatrixKey, queryFn: () => request<MatrixData>('/api/admin/access/matrix') });
  const [filter, setFilter] = useState('');
  const { cells, save } = useAccessSave();

  if (matrix.isPending) return <p>Loading access matrix…</p>;

  if (matrix.isError) return <p role="alert">Could not load the access matrix.</p>;
  const groups = [...matrix.data.groups].sort((a, b) => a.id === 'everyone' ? -1 : b.id === 'everyone' ? 1 : a.name.localeCompare(b.name));

  const columns: { type: 'user' | 'group'; id: string; name: string; email?: string }[] = [
    ...groups.map(group => ({ type: 'group' as const, ...group })),
    ...users.map(user => ({ type: 'user' as const, id: user.id, name: user.name, email: user.email })),
  ];

  const needle = filter.toLowerCase();
  const shown = columns.filter(column => `${column.name} ${column.email ?? ''}`.toLowerCase().includes(needle));

  const spaceColumn: DataGridColumn<Space> = {
    id: 'space',
    header: <span className="text-small font-semibold text-muted">Space</span>,
    isRowHeader: true,
    pinned: 'start',
    width: 220,
    // DataGrid pins columns but not the header row: the header cells stick to the top of the scroll container here.
    // `z-20!` beats the pinned-cell z-index (theme/kit.css), so this corner stays above the sliding headers.
    headerClassName: 'sticky top-0 z-20! bg-band',
    cell: space => <div className="flex flex-col gap-1.5 whitespace-nowrap font-medium">{space.name}<ReadableSpaceDetails space={space.id}/></div>,
  };

  const gridColumns: DataGridColumn<Space>[] = [spaceColumn, ...shown.map((column): DataGridColumn<Space> => ({
    id: `${column.type}:${column.id}`,
    header: <span className="whitespace-nowrap text-small font-semibold text-foreground">{column.name}{column.email && <span className="block text-small font-normal text-muted">{column.email}</span>}</span>,
    width: 170,
    minWidth: 150,
    headerClassName: 'sticky top-0 z-10 bg-band',
    cell: space => {
      const id = key(space.id, column.type, column.id);
      const original = space.grants.find(grant => grant.type === column.type && grant.id === column.id)?.role ?? 'none';
      const cell = cells[id];
      const saving = cell && 'saving' in cell ? cell.saving : undefined;

      return <div className="min-w-36" aria-busy={saving ? true : undefined}>
        <Select size="sm" aria-label={`${space.name}, ${column.name}`} disabled={!!saving} value={saving ?? original} onChange={event => {
          const role = roles.find(value => value === event.target.value);

          if (!role || role === original) return;
          void save({ space: space.id, subject: { type: column.type, id: column.id }, role });
        }}>{roles.map(role => <option key={role} value={role}>{role}</option>)}</Select>
        {cell && 'refused' in cell && <div role="alert" className="mt-1 max-w-48 text-small text-danger">{cell.refused}</div>}
      </div>;
    },
  }))];

  return <section className="flex flex-col gap-3">
    <SectionHeading title="Spaces" count={matrix.data.spaces.length} />
    <label className="flex max-w-sm flex-col gap-1.5 text-body font-medium text-foreground">Filter people and groups
      <input className="kit-well h-9 px-3 font-normal" value={filter} onChange={event => setFilter(event.target.value)} />
    </label>
    <div className="overflow-hidden rounded-xl border border-edge bg-panel shadow-panel">
      <DataGrid aria-label="Access by space" data={matrix.data.spaces} columns={gridColumns} getRowId={space => space.id} scrollContainerClassName="max-h-[70vh] max-w-full overflow-auto" />
    </div>
  </section>;
}
