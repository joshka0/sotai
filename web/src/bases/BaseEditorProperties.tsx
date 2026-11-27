/** The Properties tab of the base editor: display names of the view's columns and the base's formulas. */
import { Plus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BaseConfig, BaseView } from '@shared/bases/types';
import { PropertyName, iconButton, inputClass, smallButton } from './editorParts';
import './i18n/register';

/** `base` unless a name in `taken` already is `base`, then `base 2`, `base 3`… */
export function uniqueName(base: string, taken: string[]): string {
  if (!taken.includes(base)) return base;

  for (let n = 2; ; n++) if (!taken.includes(`${base} ${n}`)) return `${base} ${n}`;
}

export interface BaseEditorPropertiesProps {
  draft: BaseConfig;
  view: BaseView;
  setDraft: (config: BaseConfig) => void;
  /** The name a column has without a display name. */
  defaultLabelOf: (id: string) => string;
}

export function BaseEditorProperties({ draft, view, setDraft, defaultLabelOf }: BaseEditorPropertiesProps) {
  const { t } = useTranslation('bases');

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h3 className="text-sm font-medium">{t('editor.displayNames')}</h3>
        {(view.order ?? []).filter(Boolean).map((id) => (
          <label key={id} className="flex items-center gap-2 text-sm">
            <PropertyName id={id} widthClass="w-48" />
            <input
              value={typeof draft.properties[id]?.displayName === 'string' ? (draft.properties[id].displayName as string) : ''}
              placeholder={defaultLabelOf(id)}
              onChange={(e) => {
                const properties = { ...draft.properties };
                const rest = { ...(properties[id] ?? {}) };

                if (e.target.value) rest.displayName = e.target.value;
                else delete rest.displayName;

                if (Object.keys(rest).length) properties[id] = rest;
                else delete properties[id];
                setDraft({ ...draft, properties });
              }}
              className={inputClass}
            />
          </label>
        ))}
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-medium">{t('editor.formulas')}</h3>
        <p className="text-xs text-muted dark:text-muted">{t('editor.formulasHint')}</p>
        {Object.entries(draft.formulas).map(([name, expr], i) => (
          <div key={i} className="flex flex-col gap-1 sm:flex-row sm:items-center">
            <input
              value={name}
              aria-label={t('editor.formulaName')}
              onChange={(e) => {
                const entries = Object.entries(draft.formulas).map(([n, x], j) => (j === i ? [e.target.value, x] : [n, x]));
                setDraft({ ...draft, formulas: Object.fromEntries(entries) });
              }}
              className={`${inputClass} sm:w-40`}
            />
            <input
              value={expr}
              aria-label={t('editor.formulaExpression')}
              onChange={(e) => setDraft({ ...draft, formulas: { ...draft.formulas, [name]: e.target.value } })}
              className={`${inputClass} flex-1 font-mono text-xs`}
              spellCheck={false}
            />
            <button
              type="button"
              className={iconButton}
              aria-label={t('editor.remove')}
              onClick={() => {
                const formulas = { ...draft.formulas };
                delete formulas[name];
                setDraft({ ...draft, formulas });
              }}
            >
              <X size={14} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className={smallButton}
          onClick={() => setDraft({ ...draft, formulas: { ...draft.formulas, [uniqueName('formula', Object.keys(draft.formulas))]: '' } })}
        >
          <Plus size={12} aria-hidden="true" />
          {t('editor.addFormula')}
        </button>
      </section>
    </div>
  );
}
