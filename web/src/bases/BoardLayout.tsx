import { useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { BaseQueryResponse, BaseRow } from '@shared/bases/types';
import { Select } from '../app/ui/Select';
import { CellView } from './CellView';
import type { PageHref } from './CellView';
import { boardColumnValue, cellText, type BoardValue } from './model';
import './i18n/register';

export interface BoardLayoutProps {
  response: BaseQueryResponse;
  pageHref: PageHref;
  /** Moves one card; without it, or without the edit right on a page, a card stays where it is. See BaseResultsProps.onMove. */
  onMove?: (row: BaseRow, key: string, from: BoardValue | null, to: BoardValue | null) => Promise<void>;
  /** Adds a card to the column with this value (null = "No value"). Without it, no column has an Add task button. */
  onAddTask?: (value: BoardValue | null) => void;
  /** The title and fields of a card, drawn the way the other layouts draw a row. */
  renderCard: (row: BaseRow) => ReactNode;
}

/** Where a drag started: the card and the column it was taken from. */
interface Dragged {
  rowId: string;
  from: number;
}

export function BoardLayout({ response, pageHref, onMove, onAddTask, renderCard }: BoardLayoutProps) {
  const { t } = useTranslation('bases');
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const groups = response.groups ?? [];
  const values = groups.map((g) => boardColumnValue(g.key));
  const key = response.board?.key ?? null;
  // Every column must be a value Sotai can write, else a card could be dropped where nothing can be stored.
  const movable = onMove !== undefined && key !== null && values.every((v) => v !== undefined);
  const cardsOf = (column: number) => response.rows.filter((row) => (row.groups ?? (row.group !== undefined ? [row.group] : [])).includes(column));

  // A checkbox column is named by its state: cellText gives "" for false, which would read as the No value column.
  const labelOf = (column: number) => {
    const group = groups[column].key;

    if (group !== null && group.t === 'bool') return t(group.v ? 'cell.checked' : 'cell.unchecked');

    return cellText(group) || t('group.none');
  };

  const move = async (rowId: string, from: number, to: number) => {
    const row = response.rows.find((r) => r.id === rowId);

    if (!movable || !row || !row.canEdit || from === to || busy) return;
    setBusy(true);
    setError(null);

    try {
      await onMove(row, key, values[from] as BoardValue | null, values[to] as BoardValue | null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (groups.length === 0) return <p className="py-6 text-center text-sm text-muted dark:text-muted">{t('empty')}</p>;

  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="rounded-md border border-danger bg-danger-muted px-3 py-2 text-sm text-danger dark:border-danger dark:bg-danger-muted dark:text-danger">
          {error}
        </p>
      )}
      <div className="sotai-base-board flex items-start gap-3 overflow-x-auto pb-2" aria-busy={busy}>
        {groups.map((group, column) => (
          <section
            key={column}
            aria-label={labelOf(column)}
            data-board-column={labelOf(column)}
            onDragOver={(e) => {
              if (!dragged) return;
              e.preventDefault();
              setOver(column);
            }}
            onDragLeave={() => setOver((current) => (current === column ? null : current))}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);

              if (dragged) void move(dragged.rowId, dragged.from, column);
              setDragged(null);
            }}
            className={`w-64 shrink-0 space-y-2 rounded-lg border bg-surface-muted p-2 dark:bg-surface-muted ${over === column ? 'border-accent dark:border-accent' : 'border-border dark:border-border'}`}
          >
            <header className="flex items-baseline justify-between gap-2 px-1 text-sm font-medium text-foreground dark:text-foreground">
              {group.key === null ? <span className="italic text-muted dark:text-muted">{t('group.none')}</span> : <CellView cell={group.key} pageHref={pageHref} />}
              <span className="ml-auto text-xs font-normal text-muted dark:text-muted">{group.count}</span>
              {onAddTask && values[column] !== undefined && (
                <button
                  type="button"
                  aria-label={t('board.addTask')}
                  title={t('board.addTask')}
                  onClick={() => onAddTask(values[column] as BoardValue | null)}
                  className="-my-1 rounded p-1 text-muted hover:bg-surface hover:text-foreground dark:hover:bg-surface"
                >
                  <Plus size={14} aria-hidden="true" />
                </button>
              )}
            </header>
            <ul className="space-y-2">
              {cardsOf(column).map((row) => {
                const draggable = movable && row.canEdit;

                return (
                  <li
                    key={row.id}
                    draggable={draggable}
                    data-board-card={row.id}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', row.id);
                      setDragged({ rowId: row.id, from: column });
                    }}
                    onDragEnd={() => {
                      setDragged(null);
                      setOver(null);
                    }}
                    className={`sotai-base-card space-y-1.5 rounded-md border border-border bg-surface p-2.5 shadow-sm dark:border-border dark:bg-surface ${draggable ? 'cursor-grab' : ''}`}
                  >
                    {renderCard(row)}
                    {draggable && (
                      <Select
                        size="sm"
                        className="w-full"
                        aria-label={t('board.moveTo', { title: row.title })}
                        value={column}
                        disabled={busy}
                        onChange={(e) => void move(row.id, column, Number(e.target.value))}
                      >
                        {groups.map((_, to) => (
                          <option key={to} value={to}>
                            {labelOf(to)}
                          </option>
                        ))}
                      </Select>
                    )}
                  </li>
                );
              })}
            </ul>
            {group.count === 0 && <p className="px-1 py-2 text-center text-xs text-muted dark:text-muted">{t('board.emptyColumn')}</p>}
          </section>
        ))}
      </div>
    </div>
  );
}
