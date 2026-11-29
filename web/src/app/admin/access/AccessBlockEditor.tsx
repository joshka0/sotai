import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { resourceRoles, type ResourceRole } from '../../authorization';
import '../../i18n/register';
import { Select } from '../../ui/Select';

export interface AccessBlockRow {
  id: number;
  space: string;
  role: ResourceRole;
}

let nextRowId = 0;

/** Fresh id for a new row — module-level counter, same pattern as invites/InviteDialog.tsx's own MembershipRow. */
export function nextAccessRowId(): number {
  return nextRowId++;
}

const ROLE_OPTIONS = resourceRoles;

export interface AccessBlockEditorProps {
  rows: AccessBlockRow[];
  onChange: (rows: AccessBlockRow[]) => void;
  spaceOptions: { slug: string; name: string }[];
  disabled?: boolean;

}

/**
 * Repeatable "space + role" rows — round 27 §6.4: shared by AddPersonDialog
 * (the "Add a person" dialog's access block) and invites/InviteDialog.tsx's
 * own membership rows, per the spec's explicit "the same block is reused in
 * the invitation dialog".
 */
export function AccessBlockEditor({ rows, onChange, spaceOptions, disabled }: AccessBlockEditorProps) {
  const { t } = useTranslation('app');

  function addRow() {
    onChange([...rows, { id: nextAccessRowId(), space: '', role: 'viewer' }]);
  }

  function updateRow(id: number, patch: Partial<AccessBlockRow>) {
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function removeRow(id: number) {
    onChange(rows.filter((r) => r.id !== id));
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-muted dark:text-muted">{t('access.block.title')}</span>

      {rows.map((row) => (
        <div key={row.id} className="flex items-center gap-1.5">
          <Select size="sm" className="min-w-0 flex-1"
            value={row.space}
            disabled={disabled}
            onChange={(e) => updateRow(row.id, { space: e.target.value })}
            aria-label={t('access.block.spaceLabel')}
          >
            <option value="">{t('access.block.selectSpace')}</option>
            {spaceOptions.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select size="sm"
            value={row.role}
            disabled={disabled}
            onChange={(e) => updateRow(row.id, { role: e.target.value as ResourceRole })}
            aria-label={t('access.block.roleLabel')}
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
          <button
            type="button"
            disabled={disabled}
            onClick={() => removeRow(row.id)}
            aria-label={t('ui.remove')}
            className="shrink-0 rounded p-1 text-muted hover:bg-surface-muted hover:text-danger disabled:opacity-50 dark:hover:bg-surface-muted"
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}

      <button
        type="button"
        disabled={disabled}
        onClick={addRow}
        className="flex w-fit items-center gap-1 text-xs text-muted hover:text-foreground disabled:opacity-50 dark:text-muted dark:hover:text-foreground"
      >
        <Plus size={12} /> {t('access.block.addSpace')}
      </button>


    </div>
  );
}
