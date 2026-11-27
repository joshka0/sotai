import { useMemo, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { FormDoc, FormField, TableColumn } from '@shared/contracts';
import { serializeFormFile } from '@shared/forms/codec';
import { api } from '../api';
import { useApiErrorText } from '../errorText';
import { Modal } from '../ui/Modal';
import { useAuthOptional } from '../auth/AuthProvider';
import { builderDraftKey, formatDraftTime, useBeforeUnloadWarning, useDraftAutosave } from '../../forms/draftStorage';
import { PENDING_PREFIX, loadBuilderDraft, maxPendingCounter, snapshotJson, snapshotOfForm } from './formBuilderDraft';
import type { BuilderSnapshot } from './formBuilderDraft';
import { ColumnTypeIcon } from '../../tables/cells/typeMeta';
import { COLUMN_TYPES, typeLabelKey } from '../../tables/columnTypes';
import { STATUS_PRESET_OPTIONS } from '@shared/tables/columnDefaults';
import '../i18n/register';
import '../../tables/i18n/register';
import { Checkbox } from '../ui/Checkbox';
import { TextArea } from '../ui/TextArea';

export interface FormDefinitionEditorProps {
  pageId: string;
  form: FormDoc;
  /**
   * The paired table's own page id — resolved by FormPageView the same way
   * it resolves "View the table" (`api.resolveFormTable(pageId)`, GET
   * /api/forms/:id/table — server-side, self-healing; see that endpoint's
   * doc comment), a query FormPageView starts on mount rather than only
   * once this dialog opens, so in practice it has already resolved by the
   * time anyone adds a field. Still possibly undefined while that query is
   * still in flight — `save`'s mutationFn checks it right before it would
   * need it (creating the pending fields' columns) and surfaces
   * `tableNotReady` (still loading, worth a retry) or, when `tableError` is
   * set, `tableNotFound` (the resolution genuinely failed — telling the
   * user to wait would be a lie) rather than adding fields the save can
   * never actually commit.
   */
  tableId?: string;
  /** Set when FormPageView's own resolution of `tableId` is in an ERROR state (not just still pending) — the real reason, already localized, to show instead of `tableNotReady`'s "try again" if Save is hit before it recovers. */
  tableError?: string;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Round FORMS follow-up — owner finding #1: the dialog had no way to add a
 * field at all. A field mirrors ONE COLUMN of the paired table (spec: "a
 * form field IS a column"), so "+ Add field" both appends a `FormField` here
 * AND creates the matching column on the table — through
 * `api.addTableColumn`, i.e. `server/tables/service.ts#addColumn`, the SAME
 * writer the table's own AddColumnButton uses (never a second one).
 *
 * The column is created lazily, only on Save (not the instant "+ Add field"
 * is clicked): a newly-added field is held with a local placeholder
 * `columnId` (PENDING_PREFIX-tagged) until then, so hitting Cancel after
 * adding one leaves no orphan column on the table. `save`'s mutationFn walks
 * `fields` and creates a real column for every still-pending one, in order,
 * before writing the form file — see there for why that has to be
 * sequential rather than Promise.all'd.
 *
 * Deleting a field is the opposite trade-off, DELIBERATELY one-directional:
 * it only removes the field from the form's own list (never calls
 * DELETE .../columns/:colId) — answers already collected for that column
 * must not be lost just because the field was removed from the form. Spelled
 * out in the UI itself (deleteFieldHint) so nobody assumes the column is
 * gone too.
 */
const inputClassName =
  'rounded-md border border-border bg-transparent px-3 py-2 text-sm text-foreground outline-none focus:border-border dark:border-border dark:text-foreground dark:focus:border-border';

/**
 * "A React form over the frontmatter, saved through the normal page PUT"
 * (owner brief) — plain and small on purpose: title/description/public/
 * submitButton plus each field's label/help/required/order. `id`/`table`/
 * `body` are round-tripped untouched (server/storage.ts#writeFormDoc
 * re-stamps id/table from the file itself regardless, but `body` — the
 * form's own free prose, if it has any — is this editor's job to preserve).
 */
export function FormDefinitionEditor({ pageId, form, tableId, tableError, onClose, onSaved }: FormDefinitionEditorProps) {
  const { t, i18n } = useTranslation('app');
  const { t: tTables } = useTranslation('tables');
  const errorText = useApiErrorText();
  const auth = useAuthOptional();
  const draftKey = builderDraftKey(pageId, auth?.user.id);
  const baseJson = useMemo(() => snapshotJson(snapshotOfForm(form)), [form]);
  // A stored draft is only OFFERED (banner), never applied silently, and
  // autosave stays paused until the owner picks — otherwise the untouched
  // saved form would overwrite the very draft being offered.
  const [offered, setOffered] = useState(() => loadBuilderDraft(draftKey, form));
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [title, setTitle] = useState(form.title);
  const [description, setDescription] = useState(form.description ?? '');
  const [submitButton, setSubmitButton] = useState(form.submitButton ?? '');
  const [fields, setFields] = useState<FormField[]>(form.fields);
  const [addingField, setAddingField] = useState(false);
  const [newFieldName, setNewFieldName] = useState('');
  const pendingCounterRef = useRef(maxPendingCounter(form.fields));

  function updateField(index: number, patch: Partial<FormField>) {
    setFields((prev) => prev.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }

  function moveField(index: number, dir: -1 | 1) {
    setFields((prev) => {
      const next = [...prev];
      const target = index + dir;

      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];

      return next;
    });
  }

  function deleteField(index: number) {
    // Form-side only — see this file's own doc comment for why the column
    // (and any answers already in it) is deliberately left alone.
    setFields((prev) => prev.filter((_, i) => i !== index));
  }

  function addField(type: TableColumn['type']) {
    pendingCounterRef.current += 1;
    const label = newFieldName.trim() || tTables('column.newName');
    setFields((prev) => [...prev, { columnId: `${PENDING_PREFIX}${pendingCounterRef.current}`, label, required: false, kind: type }]);
    setAddingField(false);
    setNewFieldName('');
  }

  const snapshot = useMemo<BuilderSnapshot>(
    () => ({ title, description, isPublic: form.public, submitButton, fields }),
    [title, description, form.public, submitButton, fields],
  );

  const dirty = snapshotJson(snapshot) !== baseJson;
  const autosave = useDraftAutosave(draftKey, { base: baseJson, snapshot }, { enabled: !offered, persist: dirty });
  useBeforeUnloadWarning(dirty);

  function restoreDraft() {
    if (!offered) return;
    const s = offered.snapshot;
    setTitle(s.title);
    setDescription(s.description);
    setSubmitButton(s.submitButton);
    setFields(s.fields);
    pendingCounterRef.current = Math.max(pendingCounterRef.current, maxPendingCounter(s.fields));
    setOffered(null);
  }

  function discardDraft() {
    autosave.clear();
    autosave.resume();
    setOffered(null);
  }

  /** X / Cancel / Escape / backdrop: with edits on screen ask first, otherwise just close. */
  function requestClose() {
    if (dirty) setConfirmingClose(true);
    else onClose();
  }

  const save = useMutation({
    mutationFn: async () => {
      // Create a real column for every still-pending field, IN ORDER (a
      // sequential loop, not Promise.all — two pending fields hitting
      // POST .../columns concurrently could race server-side id generation,
      // and the fields list is short enough that this costs nothing worth
      // parallelising for).
      const resolved: FormField[] = [];

      for (const field of fields) {
        if (field.columnId.startsWith(PENDING_PREFIX)) {
          if (!tableId) throw new Error(tableError ? t('routes.form.tableNotFound', { message: tableError }) : t('routes.form.tableNotReady'));
          // Same default-options seeding the table page's own add column
          // does for these two types (spec §3's normative status preset,
          // and an empty-but-present list for select) — so a field added
          // here behaves like one added on the table itself, not a
          // second, poorer path.
          const options = field.kind === 'status' ? STATUS_PRESET_OPTIONS.map((o) => ({ ...o })) : field.kind === 'select' ? [] : undefined;
          // eslint-disable-next-line no-await-in-loop -- sequential on purpose, see above
          const column = await api.addTableColumn(tableId, field.label, field.kind, options);
          resolved.push({ ...field, columnId: column.id });
        } else {
          resolved.push(field);
        }
      }

      const doc: FormDoc = {
        ...form,
        title: title.trim() || form.title,
        description: description.trim() || undefined,
        public: form.public,
        submitButton: submitButton.trim() || undefined,
        fields: resolved,
      };

      return api.updatePage(pageId, { markdown: serializeFormFile(doc) });
    },
    onSuccess: () => {
      // Saved for real — the local draft has done its job.
      autosave.clear();
      onSaved();
    },
  });

  return (
    <>
    <Modal
      title={t('routes.form.editDefinition')}
      onClose={requestClose}
      size="lg"
      footer={
        <>
          {dirty && !offered && (
            <span className="mr-auto self-center text-xs text-muted dark:text-muted" role="status">
              {t('routes.form.draftSaved')}
            </span>
          )}
          <button type="button" onClick={requestClose} className="rounded-md px-3 py-1.5 text-sm hover:bg-surface-muted dark:hover:bg-surface-muted">
            {t('ui.cancel')}
          </button>
          <button
            type="button"
            disabled={save.isPending || Boolean(offered)}
            onClick={() => save.mutate()}
            className="rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground"
          >
            {save.isPending ? t('routes.form.saving') : t('routes.form.save')}
          </button>
        </>
      }
    >
      {offered && (
        <div
          role="alert"
          className="mb-3 flex flex-col gap-2 rounded-md border border-warning bg-warning-muted px-3 py-2 text-xs text-warning dark:border-warning dark:bg-warning-muted dark:text-warning"
        >
          <p>
            {t('routes.form.draftBanner', { time: formatDraftTime(offered.savedAt, i18n.language) })}
            {offered.stale && ` ${t('routes.form.draftStale')}`}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={restoreDraft} className="rounded-md bg-accent px-2.5 py-1 text-accent-foreground dark:bg-accent dark:text-accent-foreground">
              {t('routes.form.draftRestore')}
            </button>
            <button type="button" onClick={discardDraft} className="rounded-md px-2.5 py-1 hover:bg-warning-muted dark:hover:bg-warning-muted">
              {t('routes.form.draftDiscard')}
            </button>
          </div>
        </div>
      )}
      <fieldset disabled={Boolean(offered)} className={`m-0 flex min-w-0 flex-col gap-3 border-0 p-0 ${offered ? 'opacity-50' : ''}`}>
        {save.isError && (
          <p className="rounded-md border border-danger bg-danger-muted px-3 py-2 text-xs text-danger dark:border-danger dark:bg-danger-muted dark:text-danger">
            {errorText(save.error)}
          </p>
        )}
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted dark:text-muted">{t('routes.form.fieldTitle')}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClassName} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted dark:text-muted">{t('routes.form.fieldDescription')}</span>
          <TextArea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted dark:text-muted">{t('routes.form.fieldSubmitButton')}</span>
          <input value={submitButton} onChange={(e) => setSubmitButton(e.target.value)} className={inputClassName} placeholder={t('routes.form.submitButtonPlaceholder')} />
        </label>


        <div className="mt-2 flex flex-col gap-2">
          <span className="text-sm font-medium text-foreground dark:text-muted">{t('routes.form.fieldsHeading')}</span>
          {fields.map((field, index) => (
            <div key={field.columnId} className="flex flex-col gap-2 rounded-md border border-border p-3 dark:border-border">
              <div className="flex items-center gap-2">
                <ColumnTypeIcon type={field.kind} />
                <input
                  value={field.label}
                  onChange={(e) => updateField(index, { label: e.target.value })}
                  className={`${inputClassName} flex-1`}
                />
                <button type="button" disabled={index === 0} onClick={() => moveField(index, -1)} className="rounded p-1 text-muted hover:bg-surface-muted disabled:opacity-30 dark:hover:bg-surface-muted">
                  <ArrowUp size={14} />
                </button>
                <button type="button" disabled={index === fields.length - 1} onClick={() => moveField(index, 1)} className="rounded p-1 text-muted hover:bg-surface-muted disabled:opacity-30 dark:hover:bg-surface-muted">
                  <ArrowDown size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => deleteField(index)}
                  title={t('routes.form.deleteFieldHint')}
                  aria-label={t('routes.form.deleteField')}
                  className="rounded p-1 text-muted hover:bg-danger-muted hover:text-danger dark:hover:bg-danger-muted dark:hover:text-danger"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <input
                value={field.help ?? ''}
                onChange={(e) => updateField(index, { help: e.target.value || undefined })}
                placeholder={t('routes.form.fieldHelpPlaceholder')}
                className={inputClassName}
              />
              <Checkbox checked={field.required} onChange={(required) => updateField(index, { required })} label={t('routes.form.fieldRequired')} />
            </div>
          ))}

          {addingField ? (
            <div className="flex flex-col gap-2 rounded-md border border-dashed border-border p-3 dark:border-border">
              <input
                autoFocus
                value={newFieldName}
                onChange={(e) => setNewFieldName(e.target.value)}
                placeholder={t('routes.form.newFieldNamePlaceholder')}
                className={inputClassName}
              />
              <p className="text-[11px] text-muted dark:text-muted">{tTables('column.type')}</p>
              <div role="listbox" aria-label={tTables('column.type')} className="grid grid-cols-3 gap-1">
                {COLUMN_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => addField(type)}
                    className="flex items-center gap-1.5 rounded px-2 py-1.5 text-left text-xs text-foreground hover:bg-surface-muted dark:text-foreground dark:hover:bg-surface-muted"
                  >
                    <ColumnTypeIcon type={type} />
                    <span className="truncate">{tTables(typeLabelKey(type))}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddingField(false);
                  setNewFieldName('');
                }}
                className="self-start text-xs text-muted hover:underline dark:text-muted"
              >
                {t('ui.cancel')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddingField(true)}
              className="flex items-center justify-center gap-1 rounded-md border border-dashed border-border py-1.5 text-xs text-muted hover:bg-surface-muted dark:border-border dark:text-muted dark:hover:bg-surface-muted"
            >
              <Plus size={12} aria-hidden />
              {t('routes.form.addField')}
            </button>
          )}
        </div>
      </fieldset>
    </Modal>
    {confirmingClose && (
      <Modal
        title={t('routes.form.closeTitle')}
        onClose={() => setConfirmingClose(false)}
        footer={
          <>
            <button type="button" onClick={() => setConfirmingClose(false)} className="rounded-md px-3 py-1.5 text-sm hover:bg-surface-muted dark:hover:bg-surface-muted">
              {t('routes.form.closeKeepEditing')}
            </button>
            <button type="button" onClick={onClose} className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-muted dark:border-border dark:hover:bg-surface-muted">
              {t('routes.form.closeKeepDraft')}
            </button>
            <button
              type="button"
              onClick={() => {
                autosave.clear();
                onClose();
              }}
              className="rounded-md bg-danger px-3 py-1.5 text-sm text-danger-foreground hover:bg-danger"
            >
              {t('routes.form.closeDiscard')}
            </button>
          </>
        }
      >
        <p>{t('routes.form.closeBody')}</p>
      </Modal>
    )}
    </>
  );
}
