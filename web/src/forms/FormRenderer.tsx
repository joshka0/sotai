import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { FormField, FormFieldChoices } from '@shared/contracts';
import { formatDraftTime, removeDraft, useBeforeUnloadWarning, useDraftAutosave } from './draftStorage';
import { hasAnswers, loadAnswersDraft, toAnswersDraft } from './answersDraft';
import { InlineChoices, LinkInput, RADIO_MAX, SearchableChoices, SelectDropdown } from './FormChoiceInputs';
import type { ChoiceItem } from './FormChoiceInputs';
import { Checkbox } from '../app/ui/Checkbox';
import { DatePicker } from '../app/ui/DatePicker';
import { NumberField } from '../app/ui/NumberField';
import { TextArea } from '../app/ui/TextArea';
import './i18n/register';

export interface FormSubmitOutcome {
  ok: boolean;
  /** Set on failure — a generic message shown above the form. */
  message?: string;
  /** Set on a 400 validation failure — columnId -> 'required' | 'invalid', rendered under each field. */
  fieldErrors?: Record<string, string>;
}

export interface FormRendererProps {
  title: string;
  description?: string;
  fields: readonly FormField[];
  /**
   * What each field needs beyond its `kind` (the bound column's options and
   * `multiple`, the members of a `user` field), by columnId — `PageDoc.
   * formChoices`. Without an entry a select/status/user field is a plain text
   * input, as before; `hidden: true` leaves the field out (a `user` field of
   * an anonymous respondent).
   */
  choices?: Record<string, FormFieldChoices>;
  submitButtonLabel?: string;
  /**
   * Deliberately IO-free (see this module's own header note): the page
   * route wires this to `api.submitForm` (app/api.ts), the `::form{id}`
   * embed widget wires it to a plain `fetch` — same "no app/ <-> markdown/
   * import edge" rule web/src/markdown/PageTree.tsx already follows.
   */
  onSubmit: (values: Record<string, unknown>) => Promise<FormSubmitOutcome>;
  /** Show the form but do not let it be sent (a public site's anonymous reader: the form is filled in inside Sotai). */
  submitDisabled?: boolean;
  /**
   * localStorage slot for this respondent's half-filled answers (see
   * draftStorage.answersDraftKey — per form AND per user / share token).
   * Undefined = nothing is kept and no leave-warning is shown.
   */
  draftKey?: string;
}

/**
 * Round FORMS — the one place that actually renders a form's fields and
 * collects a submission. Mounted from TWO places with otherwise nothing in
 * common (the form's own page route, and the `::form{id}` embed widget
 * inline in any other page) — kept in `web/src/forms/` rather than either
 * `app/` or `markdown/` so neither has to depend on the other to share it.
 *
 * Choice kinds (select/status -> radio group up to RADIO_MAX options, a
 * dropdown above it, checkboxes / a searchable list for `multiple`; user -> a
 * searchable member picker; link -> URL + label) take their options from
 * `choices`; a field with no entry there falls back to a plain text input.
 */
export function FormRenderer({ title, description, fields: allFields, choices, submitButtonLabel, onSubmit, submitDisabled, draftKey }: FormRendererProps) {
  const { t, i18n } = useTranslation('forms');
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFrame = useRef<number | null>(null);

  function cancelFocus() {
    if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    focusFrame.current = null;
  }

  useEffect(() => cancelFocus, []);
  // A field this respondent cannot answer is not on their form at all.
  const fields = useMemo(() => allFields.filter((f) => !choices?.[f.columnId]?.hidden), [allFields, choices]);
  // Bumped when the answers are wiped, so a field with its own inner state (link) starts empty too.
  const [resetNonce, setResetNonce] = useState(0);
  // Answers typed before a reload / a crashed tab come back on their own,
  // with a note and a one-click "Clear". Read once on mount.
  const [restored, setRestored] = useState(() => (draftKey ? loadAnswersDraft(draftKey, fields, choices) : null));
  const [values, setValues] = useState<Record<string, unknown>>(() => restored?.values ?? {});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

  const draft = useMemo(() => toAnswersDraft(values, fields), [values, fields]);
  const unsent = hasAnswers(draft) && !succeeded && !submitDisabled;
  const autosave = useDraftAutosave(draftKey, draft, { enabled: !succeeded && !submitDisabled, persist: hasAnswers(draft) });
  useBeforeUnloadWarning(Boolean(draftKey) && unsent);

  function clearAnswers() {
    setValues({});
    setFieldErrors({});
    setRestored(null);
    setResetNonce((n) => n + 1);

    if (draftKey) removeDraft(draftKey);
  }

  function setValue(columnId: string, value: unknown) {
    setValues((prev) => ({ ...prev, [columnId]: value }));

    if (fieldErrors[columnId]) setFieldErrors((prev) => ({ ...prev, [columnId]: '' }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    cancelFocus();

    if (submitting || submitDisabled) return;
    // Required is checked here for every kind (the form is `noValidate`): one inline message under each empty field,
    // the same look for a text box, a radio group and a member list — a group of checkboxes has no native `required` anyway.
    const missing = fields.filter((f) => f.required && f.kind !== 'checkbox' && isBlank(values[f.columnId]));

    if (missing.length > 0) {
      setFieldErrors(Object.fromEntries(missing.map((f) => [f.columnId, 'required'])));
      setFormError(undefined);
      focusFrame.current = requestAnimationFrame(() => {
        focusFrame.current = null;
        const form = formRef.current;

        if (!form) return;

        const field = Array.from(form.querySelectorAll<HTMLElement>('[data-field]'))
          .find(element => element.dataset.field === missing[0].columnId);

        field?.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea, [role="spinbutton"]')?.focus();
      });

      return;
    }

    setSubmitting(true);
    setFormError(undefined);

    try {
      const result = await onSubmit(values);

      if (result.ok) {
        // Sent — the kept answers must not come back on the next visit.
        autosave.clear();
        setRestored(null);
        setSucceeded(true);
      } else {
        setFormError(result.message ?? t('genericError'));
        setFieldErrors(result.fieldErrors ?? {});
      }
    } catch {
      setFormError(t('genericError'));
    } finally {
      setSubmitting(false);
    }
  }

  if (succeeded) {
    return (
      <div className="rounded-lg border border-success bg-success-muted p-6 text-center dark:border-success dark:bg-success-muted">
        <p className="text-sm font-medium text-success dark:text-success">{t('successTitle')}</p>
        <button
          type="button"
          onClick={() => {
            setValues({});
            setFieldErrors({});
            setResetNonce((n) => n + 1);
            autosave.resume();
            setSucceeded(false);
          }}
          className="mt-3 rounded-md border border-success bg-surface px-3 py-1.5 text-sm text-success hover:bg-success-muted dark:border-success dark:bg-surface dark:text-success dark:hover:bg-success-muted"
        >
          {t('submitAnother')}
        </button>
      </div>
    );
  }

  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground dark:text-foreground">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted dark:text-muted">{description}</p>}
      </div>

      {restored && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-warning bg-warning-muted px-3 py-2 text-xs text-warning dark:border-warning dark:bg-warning-muted dark:text-warning">
          <span>
            {t('answersRestored', { time: formatDraftTime(restored.savedAt, i18n.language) })}
            {restored.skippedLabels.length > 0 && ` ${t('answersSkipped', { fields: restored.skippedLabels.join(', ') })}`}
            {restored.droppedLabels.length > 0 && ` ${t('answersDropped', { fields: restored.droppedLabels.join(', ') })}`}
          </span>
          <button type="button" onClick={clearAnswers} className="font-medium underline underline-offset-2">
            {t('answersClear')}
          </button>
        </div>
      )}

      {formError && (
        <p className="rounded-md border border-danger bg-danger-muted px-3 py-2 text-sm text-danger dark:border-danger dark:bg-danger-muted dark:text-danger">
          {formError}
        </p>
      )}

      {fields.map((field) => (
        <FieldBlock
          key={`${field.columnId}:${resetNonce}`}
          field={field}
          choice={choices?.[field.columnId]}
          idPrefix={uid}
          value={values[field.columnId]}
          onChange={(v) => setValue(field.columnId, v)}
          error={fieldErrors[field.columnId] ? (fieldErrors[field.columnId] === 'required' ? t('fieldRequiredError') : t('fieldInvalidError')) : undefined}
        />
      ))}

      <button
        type="submit"
        disabled={submitting || submitDisabled}
        className="mt-2 self-start rounded-md bg-accent px-4 py-2 text-sm text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground"
      >
        {submitting ? t('submitting') : (submitButtonLabel?.trim() || t('submit'))}
      </button>
    </form>
  );
}

const inputClassName =
  'rounded-md border border-border bg-transparent px-3 py-2 text-sm text-foreground outline-none focus:border-border dark:border-border dark:text-foreground dark:focus:border-border';

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && value.length === 0);
}

type Control = 'plain' | 'radio' | 'dropdown' | 'checks' | 'list' | 'members' | 'link';

/** Which control a field gets, from its kind and what the server told about it. 'plain' = the native-required inputs (text, number, date, …). */
function controlOf(field: FormField, choice: FormFieldChoices | undefined): Control {
  switch (field.kind) {
    case 'select':
    case 'status': {
      if (!choice?.options) return 'plain'; // the paired column could not be read: type the value

      if (choice.multiple) return choice.options.length <= RADIO_MAX ? 'checks' : 'list';

      return choice.options.length <= RADIO_MAX ? 'radio' : 'dropdown';
    }

    case 'user':
      return choice?.users ? 'members' : 'plain';
    case 'link':
      return 'link';
    default:
      return 'plain';
  }
}

function itemsOf(field: FormField, choice: FormFieldChoices | undefined): ChoiceItem[] {
  if (choice?.users) return choice.users.map((u) => ({ value: u.username, label: u.name || u.username, hint: `@${u.username}` }));

  return (choice?.options ?? []).map((o) => ({
    value: o.value,
    label: o.value,
    color: o.color,
    // Status is all about its colour; a select shows one only when the owner picked a real colour.
    chip: field.kind === 'status' ? true : o.color !== undefined && o.color !== 'gray' && o.color !== 'none',
  }));
}

function FieldBlock({ field, choice, idPrefix, value, onChange, error }: { field: FormField; choice: FormFieldChoices | undefined; idPrefix: string; value: unknown; onChange: (v: unknown) => void; error?: string }) {
  const control = controlOf(field, choice);
  const base = `${idPrefix}-${field.columnId}`;
  const helpId = field.help ? `${base}-help` : undefined;
  const errorId = error ? `${base}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(' ') || undefined;

  const title = (
    <>
      {field.label}
      {field.required && <span className="ml-0.5 text-danger" aria-hidden="true">*</span>}
    </>
  );

  const help = field.help && (
    <span id={helpId} className="text-xs text-muted dark:text-muted">
      {field.help}
    </span>
  );

  const errorText = error && (
    <span id={errorId} role="alert" className="text-xs text-danger dark:text-danger">
      {error}
    </span>
  );

  const titleClassName = 'text-foreground dark:text-muted';

  if (control === 'plain') {
    // A text box is labelled by wrapping it; a number, date or checkbox is a composite control (buttons, segments),
    // so its name comes from the title by id and a click on the title must not reach the first button inside it.
    if (field.kind === 'number' || field.kind === 'date' || field.kind === 'checkbox') {
      return (
        <div className="flex flex-col gap-1 text-sm" data-field={field.columnId}>
          <span id={`${base}-title`} className={titleClassName}>{title}</span>
          {help}
          <FieldInput field={field} value={value} onChange={onChange} describedBy={describedBy} labelledBy={`${base}-title`} />
          {errorText}
        </div>
      );
    }

    return (
      <label className="flex flex-col gap-1 text-sm" data-field={field.columnId}>
        <span id={`${base}-title`} className={titleClassName}>{title}</span>
        {help}
        <FieldInput field={field} value={value} onChange={onChange} describedBy={describedBy} labelledBy={`${base}-title`} />
        {errorText}
      </label>
    );
  }

  if (control === 'dropdown') {
    return (
      <div className="flex flex-col gap-1 text-sm" data-field={field.columnId}>
        <label htmlFor={`${base}-input`} className={titleClassName}>
          {title}
        </label>
        {help}
        <SelectDropdown id={`${base}-input`} items={itemsOf(field, choice)} value={value} onChange={onChange} invalid={Boolean(error)} describedBy={describedBy} className={inputClassName} />
        {errorText}
      </div>
    );
  }

  const items = itemsOf(field, choice);

  return (
    <fieldset className="flex min-w-0 flex-col gap-1 border-0 p-0 text-sm" data-field={field.columnId} aria-required={field.required || undefined}>
      <legend className={`${titleClassName} mb-1 p-0`}>{title}</legend>
      {help}
      {control === 'radio' || control === 'checks' ? (
        <InlineChoices label={field.label} items={items} value={value} multiple={control === 'checks'} onChange={onChange} invalid={Boolean(error)} describedBy={describedBy} />
      ) : control === 'link' ? (
        <LinkInput value={value} onChange={onChange} required={field.required} invalid={Boolean(error)} describedBy={describedBy} className={inputClassName} />
      ) : (
        <SearchableChoices
          label={field.label}
          items={items}
          value={value}
          multiple={Boolean(choice?.multiple)}
          onChange={onChange}
          invalid={Boolean(error)}
          describedBy={describedBy}
        />
      )}
      {errorText}
    </fieldset>
  );
}

function FieldInput({ field, value, onChange, describedBy, labelledBy }: { field: FormField; value: unknown; onChange: (v: unknown) => void; describedBy?: string; labelledBy: string }) {
  const { t } = useTranslation('forms');

  switch (field.kind) {
    case 'longtext':
      return (
        <TextArea
          required={field.required}
          value={(value as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          aria-describedby={describedBy}
        />
      );
    case 'number':
      // The answer stays the text the form always sent ('' when empty), whatever the field shows.
      return (
        <NumberField
          aria-labelledby={labelledBy}
          required={field.required}
          value={value === undefined || value === '' ? null : Number(value)}
          onChange={(next) => onChange(next === null ? '' : String(next))}
          describedBy={describedBy}
          className="w-48"
        />
      );
    case 'checkbox':
      return (
        <Checkbox
          checked={Boolean(value)}
          onChange={onChange}
          label={<><span className="sr-only">{field.label}: </span>{t('checkboxYes')}</>}
        />
      );
    case 'date':
      return (
        <DatePicker
          aria-labelledby={labelledBy}
          required={field.required}
          value={(value as string) ?? ''}
          onChange={onChange}
          describedBy={describedBy}
        />
      );
    // 'text', and select/status/user without choices — see the module doc comment.
    default:
      return (
        <input
          type="text"
          required={field.required}
          value={(value as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={describedBy}
          className={inputClassName}
        />
      );
  }
}
