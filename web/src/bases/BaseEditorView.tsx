/** The View tab of the base editor: name, layout, columns, sort, group, limit, summaries of the selected view. */
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BaseConfig, BaseView } from '@shared/bases/types';
import { KNOWN_BASE_VIEW_TYPES, SUPPORTED_BASE_VIEW_TYPES } from '@shared/bases/types';
import { columnsToText, parseColumnsText } from './model';
import { NumberField } from '../app/ui/NumberField';
import { Select } from '../app/ui/Select';
import { Field, PropertyInput, PropertyName, iconButton, inputClass, smallButton } from './editorParts';
import './i18n/register';

const BUILTIN_SUMMARIES = ['Average', 'Min', 'Max', 'Sum', 'Range', 'Median', 'Stddev', 'Earliest', 'Latest', 'Checked', 'Unchecked', 'Empty', 'Filled', 'Unique'];

function move<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;

  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];

  return next;
}

export interface BaseEditorViewProps {
  draft: BaseConfig;
  view: BaseView;
  viewIndex: number;
  /** The id of the datalist of property choices. */
  listId: string;
  setView: (patch: Partial<BaseView>) => void;
  renameView: (name: string) => void;
  setLayout: (type: string) => void;
  deleteView: () => void;
}

export function BaseEditorView({ draft, view, viewIndex, listId, setView, renameView, setLayout, deleteView }: BaseEditorViewProps) {
  const { t } = useTranslation('bases');

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('editor.viewName')}>
          <input value={view.name} onChange={(e) => renameView(e.target.value)} className={inputClass} />
        </Field>
        <Field
          label={t('editor.layout')}
          hint={(SUPPORTED_BASE_VIEW_TYPES as readonly string[]).includes(view.type) ? undefined : t('notSupportedType', { type: view.type })}
        >
          <Select size="sm" className="w-full" value={view.type} onChange={(e) => setLayout(e.target.value)}>
            {[...KNOWN_BASE_VIEW_TYPES, ...((KNOWN_BASE_VIEW_TYPES as readonly string[]).includes(view.type) ? [] : [view.type])].map((type) => (
              <option key={type} value={type}>
                {(SUPPORTED_BASE_VIEW_TYPES as readonly string[]).includes(type) ? t(`layout.${type}`) : t('layout.unsupported', { type: t(`layout.${type}`, { defaultValue: type }) })}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">{t('editor.columns')}</h3>
        <ol className="space-y-1">
          {(view.order ?? []).map((id, i, all) => (
            <li key={`${id}-${i}`} className="flex items-center gap-1">
              <PropertyInput value={id} listId={listId} label={t('editor.column')} onChange={(v) => setView({ order: all.map((x, j) => (j === i ? v : x)) })} />
              <button type="button" className={iconButton} disabled={i === 0} onClick={() => setView({ order: move(all, i, -1) })} aria-label={t('editor.moveUp')}>
                <ArrowUp size={14} />
              </button>
              <button type="button" className={iconButton} disabled={i === all.length - 1} onClick={() => setView({ order: move(all, i, 1) })} aria-label={t('editor.moveDown')}>
                <ArrowDown size={14} />
              </button>
              <button type="button" className={iconButton} onClick={() => setView({ order: all.filter((_, j) => j !== i) })} aria-label={t('editor.remove')}>
                <X size={14} />
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className={smallButton} onClick={() => setView({ order: [...(view.order ?? []), ''] })}>
          <Plus size={12} aria-hidden="true" />
          {t('editor.addColumn')}
        </button>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">{t('editor.sort')}</h3>
        {(view.sort ?? []).map((s, i, all) => (
          <div key={i} className="flex items-center gap-1">
            <PropertyInput value={s.property} listId={listId} label={t('editor.sortProperty')} onChange={(v) => setView({ sort: all.map((x, j) => (j === i ? { ...x, property: v } : x)) })} />
            <Select size="sm" value={s.direction} aria-label={t('editor.sortDirection')} onChange={(e) => setView({ sort: all.map((x, j) => (j === i ? { ...x, direction: e.target.value as 'ASC' | 'DESC' } : x)) })}>
              <option value="ASC">{t('editor.asc')}</option>
              <option value="DESC">{t('editor.desc')}</option>
            </Select>
            <button type="button" className={iconButton} onClick={() => setView({ sort: all.filter((_, j) => j !== i) })} aria-label={t('editor.remove')}>
              <X size={14} />
            </button>
          </div>
        ))}
        <button type="button" className={smallButton} onClick={() => setView({ sort: [...(view.sort ?? []), { property: '', direction: 'ASC' }] })}>
          <Plus size={12} aria-hidden="true" />
          {t('editor.addSort')}
        </button>
      </section>

      <section className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Field label={t('editor.groupBy')} hint={t('editor.groupHint')}>
          <PropertyInput
            value={view.groupBy?.property ?? ''}
            listId={listId}
            label={t('editor.groupBy')}
            onChange={(v) => setView({ groupBy: v.trim() ? { property: v, direction: view.groupBy?.direction ?? 'ASC' } : undefined })}
          />
        </Field>
        <Field label={t('editor.groupDirection')}>
          <Select size="sm" className="w-full" value={view.groupBy?.direction ?? 'ASC'} disabled={!view.groupBy} onChange={(e) => view.groupBy && setView({ groupBy: { ...view.groupBy, direction: e.target.value as 'ASC' | 'DESC' } })}>
            <option value="ASC">{t('editor.asc')}</option>
            <option value="DESC">{t('editor.desc')}</option>
          </Select>
        </Field>
        <NumberField integer min={1} label={t('editor.limit')} value={view.limit ?? null} onChange={(limit) => setView({ limit: limit ?? undefined })} />
      </section>

      {view.type === 'board' && (
        <Field label={t('editor.boardColumns')} hint={view.groupBy ? t('editor.boardColumnsHint') : t('editor.boardNeedsGroup')}>
          <input
            key={viewIndex}
            defaultValue={columnsToText(view.columns)}
            onChange={(e) => {
              const columns = parseColumnsText(e.target.value);
              setView({ columns: columns.length ? columns : undefined });
            }}
            className={inputClass}
          />
        </Field>
      )}

      {view.type === 'cards' && (
        <Field label={t('editor.image')} hint={t('editor.imageHint')}>
          <PropertyInput value={typeof view.image === 'string' ? view.image : ''} listId={listId} label={t('editor.image')} onChange={(v) => setView({ image: v.trim() ? v : undefined })} />
        </Field>
      )}

      <section className="space-y-2">
        <h3 className="text-sm font-medium">{t('editor.summaries')}</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {(view.order ?? []).filter(Boolean).map((id) => (
            <label key={id} className="flex items-center gap-2 text-sm">
              <PropertyName id={id} widthClass="w-40" />
              <Select size="sm" className="w-full"
                value={view.summaries?.[id] ?? ''}
                onChange={(e) => {
                  const next = { ...(view.summaries ?? {}) };

                  if (e.target.value) next[id] = e.target.value;
                  else delete next[id];
                  setView({ summaries: Object.keys(next).length ? next : undefined });
                }}
              >
                <option value="">{t('editor.noSummary')}</option>
                {[...BUILTIN_SUMMARIES, ...Object.keys(draft.summaries)].map((s) => (
                  <option key={s} value={s}>
                    {BUILTIN_SUMMARIES.includes(s) ? t(`summary.${s}`) : s}
                  </option>
                ))}
              </Select>
            </label>
          ))}
        </div>
      </section>

      {draft.views.length > 1 && (
        <button
          type="button"
          className={`${smallButton} text-danger dark:text-danger`}
          onClick={deleteView}
        >
          <Trash2 size={12} aria-hidden="true" />
          {t('editor.deleteView')}
        </button>
      )}
    </div>
  );
}
