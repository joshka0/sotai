import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PropertyType } from '@shared/contracts';
import type { BaseColumn, BaseRow } from '@shared/bases/types';
import { DateField } from '../app/ui/DatePicker';
import { CellView } from './CellView';
import type { PageHref } from './CellView';
import { columnLabel, editText, editorFor, parseEdit, type CellEditor } from './model';
import './i18n/register';

/** Commits one cell; resolves when written (the caller refreshes). Rejects with a message to show. */
export type CommitCell = (row: BaseRow, column: BaseColumn, value: unknown) => Promise<void>;

export function EditableCell({
  row,
  column,
  types,
  pageHref,
  onCommit,
}: {
  row: BaseRow;
  column: BaseColumn;
  types?: Record<string, PropertyType>;
  pageHref: PageHref;
  onCommit: CommitCell;
}) {
  const { t } = useTranslation('bases');
  const cell = row.cells[column.id];
  const editor: CellEditor = editorFor(cell, column.key ? types?.[column.key] : undefined);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [open]);

  const committing = useRef(false);
  const initial = useRef('');

  const commit = async (value: unknown) => {
    if (committing.current) return;
    committing.current = true;
    setBusy(true);
    setError(null);

    try {
      await onCommit(row, column, value);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      committing.current = false;
      setBusy(false);
    }
  };

  /** Enter / blur: write only what changed. */
  const finish = () => {
    if (text === initial.current) setOpen(false);
    else void commit(parseEdit(text, editor));
  };

  if (editor === 'checkbox') {
    const checked = cell?.t === 'bool' ? cell.v : false;

    return (
      <span className="inline-flex items-center gap-1">
        <input
          type="checkbox"
          checked={checked}
          disabled={busy}
          aria-label={t('cell.toggle', { name: columnLabel(column, t) })}
          onChange={() => void commit(!checked)}
          className="h-3.5 w-3.5 cursor-pointer accent-focus"
        />
        {error && <span className="text-xs text-danger dark:text-danger">{error}</span>}
      </span>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        className="sotai-base-editable block min-h-[1.5rem] w-full rounded px-1 text-left hover:bg-accent-muted focus-visible:outline focus-visible:outline-1 focus-visible:outline-focus dark:hover:bg-accent-muted"
        title={t('cell.editHint')}
        onClick={() => {
          initial.current = editText(cell, editor);
          setText(initial.current);
          setError(null);
          setOpen(true);
        }}
      >
        {cell === null || cell === undefined ? <span className="text-muted dark:text-muted">—</span> : <CellView cell={cell} pageHref={pageHref} />}
        {error && <span className="block text-xs text-danger dark:text-danger">{error}</span>}
      </button>
    );
  }

  const onKeyDown = (e: { key: string }) => {
    if (e.key === 'Enter') finish();

    if (e.key === 'Escape') {
      committing.current = true; // the blur that follows must not write
      setOpen(false);
      queueMicrotask(() => (committing.current = false));
    }
  };

  return (
    <span className="block">
      {editor === 'date' || editor === 'datetime' ? (
        // Segments without a pop-up calendar: a calendar would take focus, and losing focus ends the edit.
        <DateField
          autoFocus
          aria-label={columnLabel(column, t)}
          granularity={editor === 'date' ? 'day' : 'minute'}
          value={text}
          disabled={busy}
          onChange={setText}
          onKeyDown={onKeyDown}
          onBlur={finish}
          className="min-w-[10rem]"
        />
      ) : (
        <input
          ref={inputRef}
          inputMode={editor === 'number' ? 'decimal' : undefined}
          value={text}
          disabled={busy}
          aria-label={columnLabel(column, t)}
          placeholder={editor === 'list' || editor === 'person' ? t('cell.listPlaceholder') : undefined}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={finish}
          className="w-full min-w-[6rem] rounded border border-accent bg-surface px-1 py-0.5 text-sm outline-none dark:border-accent dark:bg-surface"
        />
      )}
      {error && <span className="block text-xs text-danger dark:text-danger">{error}</span>}
    </span>
  );
}
