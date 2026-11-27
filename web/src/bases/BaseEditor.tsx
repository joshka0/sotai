/**
 * The visual editor of a base: views (name, layout, columns, sort, group,
 * summaries, limit, card image), filters for all views and for this view
 * (and / or / not groups, conditions drawn as property · operator · value, any
 * other expression kept as text), formulas and display names, and the raw
 * YAML. Saving sends the edited config; the server writes it back into the
 * file keeping what did not change (comments, unknown keys) — one commit,
 * authored by the user. Lazy-loaded.
 */
import { useEffect, useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { BaseConfig, BaseSourceResponse, BaseView } from '@shared/bases/types';
import { parseBaseConfig } from '@shared/bases/parse';
import { updateBaseSource } from '@shared/bases/writer';
import { api, ApiError } from '../app/api';
import { Modal } from '../app/ui/Modal';
import { propertyChoices, propertyLabel } from './model';
import { PropertyLabels, inputClass, smallButton } from './editorParts';
import { FilterSection } from './FilterEditor';
import { BaseEditorProperties, uniqueName } from './BaseEditorProperties';
import { BaseEditorView } from './BaseEditorView';
import './i18n/register';
import { TextArea } from '../app/ui/TextArea';

export interface BaseEditorProps {
  pageId: string;
  space: string;
  viewName?: string;
  initialTab: 'view' | 'yaml';
  onClose: () => void;
  /** After a save: the name of the view to show (it may have been renamed / added). */
  onSaved: (viewName?: string) => void;
}

type Tab = 'view' | 'filters' | 'properties' | 'yaml';

// ---------------------------------------------------------------------------
// the editor
// ---------------------------------------------------------------------------

/** Blank rows the editor added and left empty are not written. */
export function cleanConfig(config: BaseConfig): BaseConfig {
  const formulas = Object.fromEntries(Object.entries(config.formulas).filter(([n, x]) => n.trim() && x.trim()));

  return {
    ...config,
    formulas,
    views: config.views.map((v) => {
      const next: BaseView = { ...v, name: v.name.trim() };

      if (v.order) next.order = v.order.map((x) => x.trim()).filter(Boolean);

      if (v.sort) {
        const sort = v.sort.filter((x) => x.property.trim());

        if (sort.length) next.sort = sort;
        else delete next.sort;
      }

      for (const k of Object.keys(next) as Array<keyof BaseView>) if (next[k] === undefined) delete next[k];

      return next;
    }),
  };
}

/** A copy of the parsed config to edit; a base without views gets one. */
function toDraft(parsed: BaseConfig, defaultViewName: string): BaseConfig {
  const config = structuredClone(parsed);

  if (config.views.length === 0) config.views.push({ type: 'table', name: defaultViewName, order: ['file.name'] });

  return config;
}

export default function BaseEditor({ pageId, space, viewName, initialTab, onClose, onSaved }: BaseEditorProps) {
  const { t } = useTranslation('bases');
  const listId = useId();
  const source = useQuery({ queryKey: ['base-source', pageId], queryFn: () => api.getBaseSource(pageId), staleTime: 0 });
  const types = useQuery({ queryKey: ['property-types', space], queryFn: () => api.getSpacePropertyTypes(space), staleTime: 60_000 });
  const [loaded, setLoaded] = useState<BaseSourceResponse | null>(null);
  const [draft, setDraft] = useState<BaseConfig | null>(null);
  const [viewIndex, setViewIndex] = useState(0);
  const [tab, setTab] = useState<Tab>(initialTab);
  // The file text the draft is written onto: the loaded file, or the YAML typed in and then taken into the draft.
  const [baseText, setBaseText] = useState('');
  // The YAML tab's text. While `yamlDirty` it was typed in and is the newest; leaving the tab parses it into the draft.
  const [yaml, setYaml] = useState('');
  const [yamlDirty, setYamlDirty] = useState(false);
  const [yamlError, setYamlError] = useState<string | null>(null);
  // Names of views that still carry the name this editor gave them (their layout); the user's own names are not in it.
  const [autoNamed, setAutoNamed] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  useEffect(() => {
    if (!source.data || loaded) return;
    setLoaded(source.data);
    setBaseText(source.data.source);
    setYaml(source.data.source);
    setYamlDirty(false);
    setYamlError(null);
    setAutoNamed([]);
    const config = source.data.config ? toDraft(source.data.config, t('defaultView')) : null;
    setDraft(config);

    if (config) setViewIndex(Math.max(0, config.views.findIndex((v) => v.name === viewName)));

    if (!config) setTab('yaml');
  }, [source.data, loaded, viewName, t]);

  const choices = useMemo(
    () => propertyChoices(types.data?.known.map((k) => k.key) ?? [], Object.keys(draft?.formulas ?? {}), draft?.views[viewIndex]?.order ?? []),
    [types.data, draft, viewIndex],
  );

  const labelOf = useMemo(() => (id: string) => propertyLabel(id, draft?.properties, t), [draft?.properties, t]);
  const defaultLabelOf = (id: string) => propertyLabel(id, undefined, t);

  const view: BaseView | undefined = draft?.views[viewIndex];

  const setView = (patch: Partial<BaseView>) =>
    setDraft((d) => (d ? { ...d, views: d.views.map((v, i) => (i === viewIndex ? { ...v, ...patch } : v)) } : d));

  const layoutName = (type: string) => t(`layout.${type}`, { defaultValue: type });

  const renameView = (name: string) => {
    if (view) setAutoNamed((names) => names.filter((n) => n !== view.name));
    setView({ name });
  };

  /** A new view is named by its layout until the user renames it; changing the layout renames it too. */
  const setLayout = (type: string) => {
    if (!view || !draft || !autoNamed.includes(view.name)) return setView({ type });
    const name = uniqueName(layoutName(type), draft.views.filter((_, i) => i !== viewIndex).map((v) => v.name));
    setAutoNamed((names) => names.map((n) => (n === view.name ? name : n)));
    setView({ type, name });
  };

  const deleteView = () => {
    if (!draft || !view) return;
    setAutoNamed((names) => names.filter((n) => n !== view.name));
    setDraft({ ...draft, views: draft.views.filter((_, i) => i !== viewIndex) });
    setViewIndex(0);
  };

  const showTab = (next: Tab) => {
    if (tab === 'yaml' && next !== 'yaml' && yamlDirty) {
      // The typed YAML becomes the draft; text that is not a base stays on the YAML tab.
      const parsed = parseBaseConfig(yaml);

      if (!parsed.config) return setYamlError(errorText(parsed.error!));
      const config = toDraft(parsed.config, t('defaultView'));
      setDraft(config);
      setBaseText(yaml);
      setYamlDirty(false);
      setAutoNamed([]);
      setViewIndex(Math.max(0, config.views.findIndex((v) => v.name === view?.name)));
    } else if (next === 'yaml' && draft && !yamlDirty) {
      // The YAML tab shows the file as a Save would write it now, visual edits included.
      setYaml(updateBaseSource(baseText, cleanConfig(draft)));
    }

    setYamlError(null);
    setTab(next);
  };

  const errorText = (error: { message: string; line?: number }) => `${error.message}${error.line ? ` (${t('error.line', { line: error.line })})` : ''}`;

  // The parse error of the YAML just typed, else that of the file as loaded (until the typed text replaces it).
  const yamlMessage = yamlError ?? (loaded && baseText === loaded.source && loaded.error ? errorText(loaded.error) : null);

  const save = async (mode: 'config' | 'yaml') => {
    if (!loaded) return;
    setSaving(true);
    setError(null);

    try {
      if (mode === 'config' && draft) {
        const names = draft.views.map((v) => v.name.trim());

        if (names.some((n) => !n)) throw new Error(t('editor.viewNameRequired'));

        if (new Set(names).size !== names.length) throw new Error(t('editor.viewNameUnique'));
      }

      const source = mode === 'config' ? updateBaseSource(baseText, cleanConfig(draft!)) : yaml;
      await api.updateBase(pageId, { etag: loaded.etag, source });
      onSaved(mode === 'config' ? draft?.views[viewIndex]?.name : undefined);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setConflict(true);
      else setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const reload = async () => {
    setConflict(false);
    setLoaded(null);
    setDraft(null);
    await source.refetch();
  };

  const footer = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {error && <p className="mr-auto text-sm text-danger dark:text-danger">{error}</p>}
      <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-sm hover:bg-surface-muted dark:hover:bg-surface-muted">
        {t('editor.cancel')}
      </button>
      <button
        type="button"
        disabled={saving || !loaded || (tab !== 'yaml' && !draft)}
        onClick={() => void save(tab === 'yaml' ? 'yaml' : 'config')}
        className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground hover:bg-accent disabled:opacity-50"
      >
        {saving ? t('editor.saving') : tab === 'yaml' ? t('editor.saveYaml') : t('editor.save')}
      </button>
    </div>
  );

  const tabs: Array<{ id: Tab; label: string; disabled?: boolean }> = [
    { id: 'view', label: t('editor.tabView'), disabled: !draft },
    { id: 'filters', label: t('editor.tabFilters'), disabled: !draft },
    { id: 'properties', label: t('editor.tabProperties'), disabled: !draft },
    { id: 'yaml', label: t('editor.tabYaml') },
  ];

  return (
    <Modal title={t('editor.title')} onClose={onClose} footer={footer} size="xl">
      <PropertyLabels.Provider value={labelOf}>
        <datalist id={listId}>
          {choices.map((c) => (
            <option key={c} value={c} label={labelOf(c) === c ? undefined : labelOf(c)} />
          ))}
        </datalist>
        {source.isLoading && <p className="text-sm text-muted">{t('loading')}</p>}
        {conflict && (
          <div role="alert" className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-warning bg-warning-muted p-2 text-sm text-warning dark:border-warning dark:bg-warning-muted dark:text-warning">
            <span>{t('editor.conflict')}</span>
            <button type="button" className={smallButton} onClick={() => void reload()}>
              {t('editor.reload')}
            </button>
          </div>
        )}
        {loaded && (
          <div className="flex min-h-[24rem] flex-col gap-3 md:flex-row">
            {draft && tab !== 'yaml' && (
              <aside className="space-y-1 md:w-48 md:shrink-0">
                <p className="text-xs font-medium text-muted dark:text-muted">{t('views')}</p>
                <ul className="flex flex-wrap gap-1 md:flex-col">
                  {draft.views.map((v, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => setViewIndex(i)}
                        aria-current={i === viewIndex}
                        className={`w-full truncate rounded-md px-2 py-1 text-left text-sm ${i === viewIndex ? 'bg-accent-muted font-medium text-accent dark:bg-accent-muted dark:text-accent' : 'hover:bg-surface-muted dark:hover:bg-surface-muted'}`}
                      >
                        {v.name || '—'}
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className={smallButton}
                  onClick={() => {
                    const name = uniqueName(layoutName('table'), draft.views.map((v) => v.name));
                    setAutoNamed((names) => [...names, name]);
                    setDraft({ ...draft, views: [...draft.views, { type: 'table', name, order: view?.order ?? ['file.name'] }] });
                    setViewIndex(draft.views.length);
                    setTab('view');
                  }}
                >
                  <Plus size={12} aria-hidden="true" />
                  {t('editor.addView')}
                </button>
              </aside>
            )}
            <div className="min-w-0 flex-1 space-y-3">
              <div role="tablist" className="flex flex-wrap gap-1 border-b border-border dark:border-border">
                {tabs.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === x.id}
                    disabled={x.disabled}
                    onClick={() => showTab(x.id)}
                    className={`-mb-px border-b-2 px-3 py-1.5 text-sm disabled:opacity-40 ${tab === x.id ? 'border-accent font-medium text-accent dark:text-accent' : 'border-transparent text-muted hover:text-foreground dark:text-muted'}`}
                  >
                    {x.label}
                  </button>
                ))}
              </div>

              {tab === 'view' && view && draft && (
                <BaseEditorView draft={draft} view={view} viewIndex={viewIndex} listId={listId} setView={setView} renameView={renameView} setLayout={setLayout} deleteView={deleteView} />
              )}

              {tab === 'filters' && draft && view && (
                <div key={viewIndex} className="space-y-5">
                  <FilterSection title={t('editor.filtersAll')} hint={t('editor.filtersAllHint')} filter={draft.filters} onChange={(f) => setDraft((d) => (d ? { ...d, filters: f } : d))} listId={listId} />
                  <FilterSection title={t('editor.filtersView', { name: view.name })} hint={t('editor.filtersViewHint')} filter={view.filters} onChange={(f) => setView({ filters: f })} listId={listId} />
                </div>
              )}

              {tab === 'properties' && draft && view && (
                <BaseEditorProperties draft={draft} view={view} setDraft={setDraft} defaultLabelOf={defaultLabelOf} />
              )}

              {tab === 'yaml' && (
                <div className="space-y-2">
                  {yamlMessage && (
                    <p role="alert" className="text-sm text-danger dark:text-danger">
                      {yamlMessage}
                    </p>
                  )}
                  <p className="text-xs text-muted dark:text-muted">{t('editor.yamlHint')}</p>
                  <TextArea
                    value={yaml}
                    onChange={(e) => {
                      setYaml(e.target.value);
                      setYamlDirty(true);
                      setYamlError(null);
                    }}
                    aria-label={t('editor.tabYaml')}
                    spellCheck={false}
                    rows={20}
                    className="font-mono text-xs leading-5"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </PropertyLabels.Provider>
    </Modal>
  );
}
