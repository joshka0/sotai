import { useId } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Trash2 } from 'lucide-react';
import type { User } from '@shared/contracts';
import { Button } from '../../ui/Button';
import '../../i18n/register';
import { Avatar } from '../../ui/Avatar';

/** A person keeps one avatar color, picked from their id. */
const AVATAR_COLORS = ['accent', 'success', 'warning', 'muted'] as const;

function avatarColor(id: string): (typeof AVATAR_COLORS)[number] {
  let hash = 0;

  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;

  return AVATAR_COLORS[hash % AVATAR_COLORS.length] ?? 'accent';
}

function detail(user: User): string {
  return [user.email, user.isAdmin ? 'Instance administrator' : 'Member', user.disabled ? 'Disabled' : null].filter(Boolean).join(' · ');
}

export interface PeopleListProps {
  users: User[];
  currentUserId: string;
  /** The id of the one open row, or null. */
  openId: string | null;
  onToggle: (id: string) => void;
  onEdit: (user: User) => void;
  onRemove: (user: User) => void;
  /** Extra content of an open row, above its actions (the Access page lists the person's spaces). */
  details?: (user: User) => ReactNode;
}

/** People as quiet rows: avatar, name, one detail line and a chevron. One row at a time opens to Edit and Remove user. */
export function PeopleList({ users, currentUserId, openId, onToggle, onEdit, onRemove, details }: PeopleListProps) {
  return (
    <ul className="flex flex-col gap-2">
      {users.map((user) => (
        <PersonRow
          key={user.id}
          user={user}
          isYou={user.id === currentUserId}
          open={openId === user.id}
          onToggle={() => onToggle(user.id)}
          onEdit={() => onEdit(user)}
          onRemove={() => onRemove(user)}
          details={details?.(user)}
        />
      ))}
    </ul>
  );
}

interface PersonRowProps {
  user: User;
  isYou: boolean;
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onRemove: () => void;
  details?: ReactNode;
}

function PersonRow({ user, isYou, open, onToggle, onEdit, onRemove, details }: PersonRowProps) {
  const { t } = useTranslation('app');
  const panelId = useId();

  return (
    <li
      className={`overflow-hidden rounded-xl border ${open ? 'border-accent bg-accent-muted' : 'border-edge bg-panel shadow-panel'}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <Avatar name={user.name} color={avatarColor(user.id)} />
        <span className="min-w-0 flex-1 text-body font-medium text-foreground">
          <span>{user.name}</span>
          {isYou && <span className="font-normal text-muted"> (you)</span>}
          <span className={`block truncate text-small font-normal ${open ? 'text-accent' : 'text-muted'}`}>{detail(user)}</span>
        </span>
        <ChevronDown aria-hidden size={14} className={`flex-none text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          id={panelId}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-accent bg-accent-muted px-3 py-2.5"
        >
          {details}
          <Button onPress={onEdit}>Edit</Button>
          <Button variant="danger" onPress={onRemove}>
            <Trash2 aria-hidden size={16} />
            {t('admin.removeUser.action')}
          </Button>
          <span className="text-small text-danger">{t('admin.removeUser.warning')}</span>
        </div>
      )}
    </li>
  );
}
