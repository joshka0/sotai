import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Sigma } from 'lucide-react';
import type { PropertyType } from '@shared/contracts';
import type { BaseCell, BaseColumn, BaseQueryResponse, BaseRow } from '@shared/bases/types';
import { BoardLayout } from './BoardLayout';
import { CellView } from './CellView';
import type { PageHref } from './CellView';
import { EditableCell } from './EditableCell';
import type { CommitCell } from './EditableCell';
import { cellText, columnLabel, layOut } from './model';
import type { BoardValue } from './model';
import './i18n/register';

export interface BaseResultsProps {
  response: BaseQueryResponse;
  space: string;
  pageHref: PageHref;
  /** Cells of editable rows/columns become editors. */
  editing?: boolean;
  /** Space types by key (the editor of a cell). */
  types?: Record<string, PropertyType>;
  onCommit?: CommitCell;
  /** Moves one card of a board: the page's `key` property goes from the value of the column it was dragged from to the value of the column it was dropped on (null = "No value"). Resolves when written; rejects with a message to show. Cards of a board without it stay in place. */
  onMove?: (row: BaseRow, key: string, from: BoardValue | null, to: BoardValue | null) => Promise<void>;
  /** Adds a card to a board column (the Add task button of its header): the new page gets the column's value for the group key. Without it, a board has no such button. */
  onAddTask?: (value: BoardValue | null) => void;
  /** A compact rendering (an embedded block). */
  compact?: boolean;
  /** Page links as plain anchors instead of router links (outside the app's router). */
  plainLinks?: boolean;
}

const PlainLinks = createContext(false);

function Cell(props: { row: BaseRow; column: BaseColumn } & Pick<BaseResultsProps, 'editing' | 'types' | 'onCommit' | 'pageHref'>) {
  const { row, column, editing, onCommit, pageHref } = props;
  const plain = useContext(PlainLinks);

  if (editing && onCommit && column.editable && row.canEdit) return <EditableCell row={row} column={column} types={props.types} pageHref={pageHref} onCommit={onCommit} />;

  return <CellView cell={row.cells[column.id]} pageHref={pageHref} plain={plain} />;
}

function HeaderLabel({ column }: { column: BaseColumn }) {
  const { t } = useTranslation('bases');

  return (
    <span className="inline-flex items-center gap-1">
      {column.source === 'formula' && <Sigma size={12} className="opacity-50" aria-hidden="true" />}
      <span>{columnLabel(column, t)}</span>
      {column.unsupported && (
        <span className="rounded bg-warning-muted px-1 text-[10px] font-normal text-warning dark:bg-warning-muted dark:text-warning" title={column.unsupported}>
          {t('cell.formulaUnsupported')}
        </span>
      )}
    </span>
  );
}

function SummaryText({ name, value, pageHref }: { name: string; value: BaseCell; pageHref: PageHref }) {
  const { t } = useTranslation('bases');
  const known = ['Average', 'Min', 'Max', 'Sum', 'Range', 'Median', 'Stddev', 'Earliest', 'Latest', 'Checked', 'Unchecked', 'Empty', 'Filled', 'Unique'];
  const label = known.includes(name) ? t(`summary.${name}`) : name;

  return (
    <span className="inline-flex items-baseline gap-1 text-xs text-muted dark:text-muted">
      <span>{label}</span>
      <span className="font-medium text-foreground dark:text-foreground">
        <CellView cell={value} pageHref={pageHref} />
      </span>
    </span>
  );
}

function GroupLabel({ cell, pageHref }: { cell: BaseCell; pageHref: PageHref }) {
  const { t } = useTranslation('bases');

  if (cell === null) return <span className="italic text-muted dark:text-muted">{t('group.none')}</span>;

  return <CellView cell={cell} pageHref={pageHref} />;
}

// ---------------------------------------------------------------------------
// layouts
// ---------------------------------------------------------------------------

function useCollapsed() {
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());

  const toggle = (i: number) =>
    setCollapsed((prev) => {
      const next = new Set(prev);

      if (next.has(i)) next.delete(i);
      else next.add(i);

      return next;
    });

  return { collapsed, toggle };
}

function GroupToggle({ index, count, cell, collapsed, onToggle, pageHref, children }: { index: number; count: number; cell: BaseCell; collapsed: boolean; onToggle: (i: number) => void; pageHref: PageHref; children?: ReactNode }) {
  const { t } = useTranslation('bases');

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <button
        type="button"
        onClick={() => onToggle(index)}
        aria-expanded={!collapsed}
        className="inline-flex items-center gap-1 font-medium text-foreground dark:text-foreground"
      >
        {collapsed ? <ChevronRight size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
        <GroupLabel cell={cell} pageHref={pageHref} />
      </button>
      <span className="text-xs text-muted dark:text-muted">{t('group.count', { count })}</span>
      {children}
    </div>
  );
}

function TableLayout(props: BaseResultsProps) {
  const { response, pageHref } = props;
  const { t } = useTranslation('bases');
  const { collapsed, toggle } = useCollapsed();
  const items = layOut(response, collapsed);
  const hasSummary = response.columns.some((c) => c.summary);

  return (
    <div className="sotai-base-table overflow-x-auto rounded-lg border border-border dark:border-border">
      <table className="w-full min-w-max border-collapse text-sm">
        <thead className="bg-surface-muted text-left text-xs font-medium text-muted dark:bg-surface-muted dark:text-muted">
          <tr>
            {response.columns.map((c) => (
              <th key={c.id} scope="col" className="whitespace-nowrap border-b border-border px-3 py-2 dark:border-border">
                <HeaderLabel column={c} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) =>
            item.kind === 'group' ? (
              <tr key={`g${item.index}`} className="bg-surface-muted dark:bg-surface-muted">
                <td colSpan={response.columns.length} className="border-b border-border px-3 py-1.5 dark:border-border">
                  <GroupToggle index={item.index} count={item.group.count} cell={item.group.key} collapsed={collapsed.has(item.index)} onToggle={toggle} pageHref={pageHref}>
                    {item.group.summaries &&
                      Object.entries(item.group.summaries).map(([colId, value]) => {
                        const col = response.columns.find((c) => c.id === colId);

                        return col?.summary ? (
                          <span key={colId} className="text-xs text-muted dark:text-muted">
                            {columnLabel(col, t)}: <SummaryText name={col.summary.name} value={value} pageHref={pageHref} />
                          </span>
                        ) : null;
                      })}
                  </GroupToggle>
                </td>
              </tr>
            ) : (
              <tr key={item.row.id} className="border-b border-border last:border-b-0 hover:bg-surface-muted dark:border-border dark:hover:bg-surface-muted">
                {response.columns.map((c) => (
                  <td key={c.id} className="max-w-[28rem] px-3 py-1.5 align-top">
                    <Cell row={item.row} column={c} editing={props.editing} types={props.types} onCommit={props.onCommit} pageHref={pageHref} />
                  </td>
                ))}
              </tr>
            ),
          )}
          {items.length === 0 && (
            <tr>
              <td colSpan={Math.max(1, response.columns.length)} className="px-3 py-6 text-center text-sm text-muted dark:text-muted">
                {t('empty')}
              </td>
            </tr>
          )}
        </tbody>
        {hasSummary && (
          <tfoot className="bg-surface-muted dark:bg-surface-muted">
            <tr>
              {response.columns.map((c) => (
                <td key={c.id} className="border-t border-border px-3 py-1.5 dark:border-border">
                  {c.summary && <SummaryText name={c.summary.name} value={c.summary.value} pageHref={pageHref} />}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function CardsLayout(props: BaseResultsProps) {
  const { response, pageHref } = props;
  const { t } = useTranslation('bases');
  const { collapsed, toggle } = useCollapsed();
  const items = layOut(response, collapsed);
  const [titleCol, ...fields] = response.columns;
  const aspect = typeof response.options?.imageAspectRatio === 'number' ? (response.options.imageAspectRatio as number) : 0.5;
  const fit = response.options?.imageFit === 'contain' ? 'contain' : 'cover';
  const cardSize = typeof response.options?.cardSize === 'number' ? Math.min(400, Math.max(140, response.options.cardSize as number)) : 220;
  const sections: Array<{ header?: ReactNode; rows: BaseRow[] }> = [];

  for (const item of items) {
    if (item.kind === 'group') {
      sections.push({
        header: <GroupToggle index={item.index} count={item.group.count} cell={item.group.key} collapsed={collapsed.has(item.index)} onToggle={toggle} pageHref={pageHref} />,
        rows: [],
      });
    } else {
      if (sections.length === 0) sections.push({ rows: [] });
      sections[sections.length - 1].rows.push(item.row);
    }
  }

  if (items.length === 0) return <p className="py-6 text-center text-sm text-muted dark:text-muted">{t('empty')}</p>;

  return (
    <div className="space-y-4">
      {sections.map((section, si) => (
        <section key={si} className="space-y-2">
          {section.header}
          {section.rows.length > 0 && (
            <ul className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${cardSize}px), 1fr))` }}>
              {section.rows.map((row) => (
                <li key={row.id} className="sotai-base-card overflow-hidden rounded-lg border border-border bg-surface shadow-sm dark:border-border dark:bg-surface">
                  {row.cover &&
                    (row.cover.startsWith('#') ? (
                      <div style={{ background: row.cover, aspectRatio: String(1 / aspect) }} aria-hidden="true" />
                    ) : (
                      <img src={row.cover} alt="" loading="lazy" className="w-full bg-surface-muted dark:bg-surface-muted" style={{ aspectRatio: String(1 / aspect), objectFit: fit }} />
                    ))}
                  <div className="space-y-1.5 p-3">
                    <div className="font-medium text-foreground dark:text-foreground">
                      {titleCol ? <Cell row={row} column={titleCol} editing={props.editing} types={props.types} onCommit={props.onCommit} pageHref={pageHref} /> : row.title}
                    </div>
                    {fields.length > 0 && (
                      <dl className="space-y-1 text-sm">
                        {fields.map((c) => (
                          <div key={c.id} className="flex gap-2">
                            <dt className="w-24 shrink-0 truncate text-xs text-muted dark:text-muted">{columnLabel(c, t)}</dt>
                            <dd className="min-w-0 flex-1 break-words">
                              <Cell row={row} column={c} editing={props.editing} types={props.types} onCommit={props.onCommit} pageHref={pageHref} />
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

function ListLayout(props: BaseResultsProps) {
  const { response, pageHref } = props;
  const { t } = useTranslation('bases');
  const { collapsed, toggle } = useCollapsed();
  const items = layOut(response, collapsed);
  const [primary, ...rest] = response.columns;
  const markers = response.options?.markers === 'number' ? 'number' : response.options?.markers === 'none' ? 'none' : 'bullet';
  const ListTag = markers === 'number' ? 'ol' : 'ul';
  const listClass = markers === 'number' ? 'list-decimal pl-6' : markers === 'none' ? 'list-none pl-0' : 'list-disc pl-6';

  if (items.length === 0) return <p className="py-6 text-center text-sm text-muted dark:text-muted">{t('empty')}</p>;
  const blocks: Array<{ header?: ReactNode; rows: BaseRow[] }> = [];

  for (const item of items) {
    if (item.kind === 'group') blocks.push({ header: <GroupToggle index={item.index} count={item.group.count} cell={item.group.key} collapsed={collapsed.has(item.index)} onToggle={toggle} pageHref={pageHref} />, rows: [] });
    else {
      if (blocks.length === 0) blocks.push({ rows: [] });
      blocks[blocks.length - 1].rows.push(item.row);
    }
  }

  return (
    <div className="space-y-3">
      {blocks.map((b, i) => (
        <div key={i} className="space-y-1">
          {b.header}
          {b.rows.length > 0 && (
            <ListTag className={`${listClass} space-y-1 text-sm`}>
              {b.rows.map((row) => (
                <li key={row.id}>
                  <span className="font-medium">{primary ? <Cell row={row} column={primary} editing={props.editing} types={props.types} onCommit={props.onCommit} pageHref={pageHref} /> : row.title}</span>
                  {rest.map((c) => (
                    <span key={c.id} className="text-muted dark:text-muted">
                      <span className="px-1.5 text-muted dark:text-muted" aria-hidden="true">
                        ·
                      </span>
                      <span className="sr-only">{columnLabel(c, t)}: </span>
                      <span className="inline-block align-top">
                        <Cell row={row} column={c} editing={props.editing} types={props.types} onCommit={props.onCommit} pageHref={pageHref} />
                      </span>
                    </span>
                  ))}
                </li>
              ))}
            </ListTag>
          )}
        </div>
      ))}
    </div>
  );
}

/** The title and the fields of a board card: the first column is the title, as in the cards layout. */
function BoardCard(props: BaseResultsProps & { row: BaseRow }) {
  const { response, row, pageHref } = props;
  const { t } = useTranslation('bases');
  const [titleCol, ...fields] = response.columns;

  return (
    <>
      <div className="font-medium text-foreground dark:text-foreground">
        {titleCol ? <Cell row={row} column={titleCol} editing={props.editing} types={props.types} onCommit={props.onCommit} pageHref={pageHref} /> : row.title}
      </div>
      {fields.length > 0 && (
        <dl className="space-y-1 text-sm">
          {fields.map((c) => (
            <div key={c.id} className="flex gap-2">
              <dt className="w-20 shrink-0 truncate text-xs text-muted dark:text-muted">{columnLabel(c, t)}</dt>
              <dd className="min-w-0 flex-1 break-words">
                <Cell row={row} column={c} editing={props.editing} types={props.types} onCommit={props.onCommit} pageHref={pageHref} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

export function BaseResults(props: BaseResultsProps) {
  const layout =
    props.response.layout === 'cards' ? (
      <CardsLayout {...props} />
    ) : props.response.layout === 'list' ? (
      <ListLayout {...props} />
    ) : props.response.layout === 'board' ? (
      <BoardLayout
        response={props.response}
        pageHref={props.pageHref}
        onMove={props.onMove}
        onAddTask={props.onAddTask}
        renderCard={(row) => <BoardCard {...props} row={row} />}
      />
    ) : (
      <TableLayout {...props} />
    );

  return <PlainLinks.Provider value={props.plainLinks === true}>{layout}</PlainLinks.Provider>;
}
