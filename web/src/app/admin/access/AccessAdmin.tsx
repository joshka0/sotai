import { AccessMatrix } from './AccessMatrix';
import { useState } from 'react';
import { RemoveUserDialog } from '../RemoveUserDialog';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import type { AccessMatrix as MatrixData } from '@shared/accessBatch';
import { request } from '../../api-request';
import { Tabs } from '../../ui/Tabs';
import { SpacesTab, PersonSpaces } from './SpacesTab';
import { accessMatrixKey, useAccessSave } from './useAccessSave';
import type { User } from '@shared/contracts';
import { api } from '../../api';
import { useAuth } from '../../auth/AuthProvider';
import { EditUserDialog } from '../EditUserDialog';
import { InviteDialog } from '../../invites/InviteDialog';
import { AddPersonDialog } from './AddPersonDialog';
import { PeopleList } from './PeopleList';
import { EntraSyncBlock } from './EntraSyncBlock';
import { IntegrationChecksHost } from '../integrationHealth/IntegrationChecksHost';
import { AccessFileDialog } from './AccessFileDialog';
import { Button } from '../../ui/Button';

export function AccessAdmin() {
  const { user } = useAuth();

  if (!user.isAdmin)
    return (
      <div className="p-8">
        <p>You don't have access to this page.</p>
        <Link to="/">Back home</Link>
      </div>
    );

  return <AccessAdminContent />;
}

type AccessTab = 'spaces' | 'people' | 'grid';

const TABS: readonly AccessTab[] = ['spaces', 'people', 'grid'];

/** Access, in three tabs: Spaces (default) and People change roles where they are listed; Grid is the whole matrix. The tab is in the URL (?tab=). */
function AccessAdminContent() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: AccessTab = TABS.find((t) => t === searchParams.get('tab')) ?? 'spaces';
  const [removing, setRemoving] = useState<User | null>(null);
  const users = useQuery({ queryKey: ['users'], queryFn: api.listUsers });
  const matrix = useQuery({ queryKey: accessMatrixKey, queryFn: () => request<MatrixData>('/api/admin/access/matrix'), enabled: tab !== 'grid' });
  const { cells, save } = useAccessSave();

  const [editing, setEditing] = useState<User | null>(null),
    [adding, setAdding] = useState(false),
    [inviting, setInviting] = useState(false),
    [applyingFile, setApplyingFile] = useState(false);

  const [openPerson, setOpenPerson] = useState<string | null>(null);
  const people = users.data?.users;

  return (
    <main className="h-full overflow-auto bg-page p-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <header className="flex flex-wrap items-center gap-2">
          <nav aria-label="Breadcrumb" className="flex flex-1 items-center gap-2 text-body">
            <Link to="/" className="text-accent underline-offset-2 hover:underline">
              Back home
            </Link>
            <span aria-hidden className="text-muted">
              /
            </span>
            <h1 className="font-semibold text-foreground">Access</h1>
          </nav>
          <Button onPress={() => setApplyingFile(true)}>Apply access file</Button>
          <Button onPress={() => setInviting(true)}>Invitations</Button>
          <Button variant="primary" onPress={() => setAdding(true)}>
            Add a person
          </Button>
        </header>
        <Tabs
          active={tab}
          onSelect={(key) =>
            setSearchParams((prev) => {
              const next = new URLSearchParams(prev);

              if (key === 'spaces') next.delete('tab');
              else next.set('tab', key);

              return next;
            })
          }
          items={[
            { key: 'spaces', label: 'Spaces', count: matrix.data?.spaces.length },
            { key: 'people', label: 'People', count: people?.length },
            { key: 'grid', label: 'Grid' },
          ]}
        />
        {(users.isError || matrix.isError) && <p role="alert">Could not load access administration.</p>}
        {(users.isPending || (tab !== 'grid' && matrix.isPending)) && <p>Loading…</p>}
        {tab === 'spaces' && people && matrix.data && (
          <div className="max-w-4xl">
            <SpacesTab matrix={matrix.data} users={people} cells={cells} save={save} />
          </div>
        )}
        {tab === 'people' && people && (
          <div className="max-w-4xl">
            <EntraSyncBlock users={people} />
            <IntegrationChecksHost />
            <PeopleList
              users={people}
              currentUserId={user.id}
              openId={openPerson}
              onToggle={(id) => setOpenPerson((current) => (current === id ? null : id))}
              onEdit={setEditing}
              onRemove={setRemoving}
              details={(person) => matrix.data && <PersonSpaces user={person} matrix={matrix.data} cells={cells} save={save} />}
            />
          </div>
        )}
        {tab === 'grid' && people && <AccessMatrix users={people} />}
      </div>
      {removing && <RemoveUserDialog user={removing} onClose={() => setRemoving(null)} />}
      {editing && <EditUserDialog user={editing} onClose={() => setEditing(null)} />}
      {adding && <AddPersonDialog onClose={() => setAdding(false)} />}
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
      {applyingFile && <AccessFileDialog onClose={() => setApplyingFile(false)} />}
    </main>
  );
}
