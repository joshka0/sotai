import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, X } from 'lucide-react';
import type { PageStatus, PropertyType } from '@shared/contracts';
import {
  STATUS_VALUES,
  addChips,
  chipsOf,
  dateInputValue,
  datetimeInputValue,
  editorKindFor,
  isFlatList,
  parseNumberInput,
  sameValue,
} from './propertyValues';
import { ensureMentionIndex, mentionIndex, mentionName, onMentionsLoaded } from '../../editor/mention-index';
import '../i18n/register';
import { Select } from '../ui/Select';
import { Checkbox } from '../ui/Checkbox';
import { DateField } from '../ui/DatePicker';
import { NumberField } from '../ui/NumberField';

const FIELD_CLASS =
  'w-full min-w-0 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm text-foreground outline-none hover:border-border focus:border-border dark:text-foreground dark:hover:border-border dark:focus:border-border';

/** What every editor reports: the value to store, or "nothing changed" (Esc, or a blur without an edit). */
interface EditorProps {
  name: string;
  value: unknown;
  autoFocus?: boolean;
  onCommit: (value: unknown) => void;
  onUnchanged: () => void;
}

/**
 * A text-like field: Enter commits (by leaving the field, so the blur is the single commit),
 * Esc puts the stored value back, and leaving the field with an edit commits it as well.
 *
 * Live updates (16.10.2026): the stored value can move while the user types — another user's
 * change arrived (properties/propertiesLive.ts). A field with focus AND an edit keeps the user's
 * text; `remote` then holds the new stored value for the "changed by someone else" hint: Enter
 * keeps the user's value, Esc takes the other one. A field without an edit just shows the new value.
 */
function useFieldCommit(initial: string, parse: (text: string) => unknown, onCommit: (value: unknown) => void, onUnchanged: () => void) {
  const [draft, setDraftState] = useState(initial);
  const [remote, setRemote] = useState<string | null>(null);
  const cancelled = useRef(false);
  const focused = useRef(false);
  /** The stored value the current draft started from. */
  const base = useRef(initial);
  /** The draft as of now: a number or date field commits on the same blur that reports it, before a render could. */
  const draftRef = useRef(draft);

  const setDraft = (next: string) => {
    draftRef.current = next;
    setDraftState(next);
  };

  // The stored value moved (our own save landed, another user's change, a reload): show it — unless the user is mid-edit.
  useEffect(() => {
    if (focused.current && draftRef.current !== base.current) {
      setRemote(initial === base.current ? null : initial);

      return;
    }

    base.current = initial;
    setDraft(initial);
    setRemote(null);
  }, [initial]);

  return {
    draft,
    setDraft,
    remote,
    handlers: {
      onFocus: () => {
        focused.current = true;
      },
      onBlur: () => {
        focused.current = false;
        base.current = initial;
        setRemote(null);

        if (cancelled.current) {
          cancelled.current = false;
          setDraft(initial);
          onUnchanged();

          return;
        }

        if (draftRef.current === initial) onUnchanged();
        else onCommit(parse(draftRef.current));
      },
      onKeyDown: (event: KeyboardEvent<Element>) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          (event.target as HTMLElement).blur();
        } else if (event.key === 'Escape') {
          // Esc cancels the field only; it must not reach a dialog or the switcher behind it.
          event.stopPropagation();
          cancelled.current = true;
          (event.target as HTMLElement).blur();
        }
      },
    },
  };
}

/** Under a field being edited while another user changed its stored value. */
function RemoteChangeHint({ value }: { value: string | null }) {
  const { t } = useTranslation('app');

  if (value === null) return null;

  return (
    <p role="status" className="px-1.5 pt-0.5 text-xs text-warning dark:text-warning">
      {value === '' ? t('properties.remoteCleared') : t('properties.remoteChanged', { value })}
    </p>
  );
}

function TextEditor({ name, value, autoFocus, onCommit, onUnchanged }: EditorProps) {
  const initial = value === null || value === undefined ? '' : String(value);
  const field = useFieldCommit(initial, (text) => text, onCommit, onUnchanged);

  return (
    <>
      <input
        aria-label={name}
        value={field.draft}
        autoFocus={autoFocus}
        onChange={(e) => field.setDraft(e.target.value)}
        className={FIELD_CLASS}
        {...field.handlers}
      />
      <RemoteChangeHint value={field.remote} />
    </>
  );
}

function NumberEditor({ name, value, autoFocus, onCommit, onUnchanged }: EditorProps) {
  const initial = typeof value === 'number' ? String(value) : '';
  const field = useFieldCommit(initial, parseNumberInput, onCommit, onUnchanged);

  return (
    <>
      <NumberField
        aria-label={name}
        value={parseNumberInput(field.draft)}
        autoFocus={autoFocus}
        onChange={(next) => field.setDraft(next === null ? '' : String(next))}
        {...field.handlers}
      />
      <RemoteChangeHint value={field.remote} />
    </>
  );
}

function DateEditor({ name, value, kind, autoFocus, onCommit, onUnchanged }: EditorProps & { kind: 'date' | 'datetime' }) {
  const initial = kind === 'date' ? dateInputValue(value) : datetimeInputValue(value);
  const field = useFieldCommit(initial, (text) => (text ? text : null), onCommit, onUnchanged);

  return (
    <>
      <DateField
        aria-label={name}
        granularity={kind === 'date' ? 'day' : 'minute'}
        value={field.draft}
        autoFocus={autoFocus}
        onChange={field.setDraft}
        className="max-w-[16rem]"
        {...field.handlers}
      />
      <RemoteChangeHint value={field.remote} />
    </>
  );
}

function CheckboxEditor({ name, value, autoFocus, onCommit }: EditorProps) {
  return (
    <Checkbox label={name} hideLabel autoFocus={autoFocus} checked={value === true} onChange={onCommit} className="mx-1.5 my-1" />
  );
}

function StatusEditor({ name, value, autoFocus, onCommit, onUnchanged }: EditorProps) {
  const { t } = useTranslation('app');
  const current = typeof value === 'string' ? value : '';

  return (
    <Select size="sm" className="w-full min-w-0 max-w-[12rem]"
      aria-label={name}
      value={current}
      autoFocus={autoFocus}
      onChange={(e) => (e.target.value === current ? onUnchanged() : onCommit(e.target.value))}
    >
      {current === '' && <option value="" />}
      {STATUS_VALUES.map((status: PageStatus) => (
        <option key={status} value={status}>
          {t(`properties.status.${status}`)}
        </option>
      ))}
    </Select>
  );
}

function Chip({ label, onRemove, removeLabel, title }: { label: string; onRemove?: () => void; removeLabel?: string; title?: string }) {
  return (
    <span title={title} className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-xs text-foreground dark:bg-surface-muted dark:text-muted">
      <span className="truncate">{label}</span>
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel}
          title={removeLabel}
          onClick={onRemove}
          className="rounded-full text-muted hover:text-foreground dark:hover:text-foreground"
        >
          <X size={11} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

function ChipsEditor({ name, type, value, autoFocus, onCommit, onUnchanged }: EditorProps & { type: PropertyType }) {
  const { t } = useTranslation('app');
  const chips = chipsOf(value, type);
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const cancelled = useRef(false);

  function add(raw: string) {
    if (!raw.trim()) return;
    const next = addChips(chips, raw, type);

    if (next.length === chips.length) {
      // Already there, or not something that can be this kind of chip (a tag has no spaces or `?`): say so, keep the text.
      setInvalid(true);

      return;
    }

    setText('');
    setInvalid(false);
    onCommit(next);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',' || (event.key === ' ' && type === 'tags' && text.trim())) {
      event.preventDefault();
      add(text);
    } else if (event.key === 'Backspace' && text === '' && chips.length > 0) {
      onCommit(chips.slice(0, -1));
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      cancelled.current = true;
      setText('');
      setInvalid(false);
      event.currentTarget.blur();
    }
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1 px-1">
      {chips.map((chip) => (
        <Chip
          key={chip}
          label={type === 'tags' ? `#${chip}` : chip}
          removeLabel={t('properties.removeChip', { chip })}
          onRemove={() => onCommit(chips.filter((item) => item !== chip))}
        />
      ))}
      <input
        aria-label={name}
        aria-invalid={invalid || undefined}
        title={invalid ? t('properties.chipRejected') : undefined}
        value={text}
        autoFocus={autoFocus}
        placeholder={t(type === 'tags' ? 'properties.addTagPlaceholder' : 'properties.addItemPlaceholder')}
        onChange={(e) => {
          setText(e.target.value);
          setInvalid(false);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          if (cancelled.current) {
            cancelled.current = false;
            onUnchanged();

            return;
          }

          if (text.trim()) add(text);
          else onUnchanged();
        }}
        className="min-w-[7rem] flex-1 bg-transparent px-1 py-0.5 text-sm text-foreground outline-none placeholder:text-muted dark:text-foreground"
      />
    </div>
  );
}

/** The members of the space a person can be picked from, as the `@` mention picker sees them (no one the viewer may not see). */
function useMembers(space: string) {
  const [, refresh] = useState(0);
  useEffect(() => {
    void ensureMentionIndex(space);

    return onMentionsLoaded((loaded) => {
      if (loaded === space) refresh((n) => n + 1);
    });
  }, [space]);

  return mentionIndex(space);
}

/**
 * A `person` value: `@username` or a list. A username of a member of the space shows as the member's
 * name; any other item stays plain text, and names nobody. Adding picks from the space's members.
 */
function PersonEditor({ name, space, value, autoFocus, onCommit, onUnchanged }: EditorProps & { space: string }) {
  const { t } = useTranslation('app');
  const members = useMembers(space);
  const items = chipsOf(value, 'person');
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const listId = useId();
  const cancelled = useRef(false);

  function add(raw: string) {
    if (!raw.trim()) return;
    const next = addChips(items, raw, 'person');

    if (next.length === items.length) {
      setInvalid(true);

      return;
    }

    setText('');
    setInvalid(false);
    onCommit(next);
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1 px-1">
      {items.map((item) => {
        const display = mentionName(space, item.replace(/^@/, ''));

        return (
          <Chip
            key={item}
            label={display ?? item}
            title={display ? item : t('properties.personUnknown')}
            removeLabel={t('properties.removeChip', { chip: display ?? item })}
            onRemove={() => onCommit(items.filter((other) => other !== item))}
          />
        );
      })}
      <input
        aria-label={name}
        aria-invalid={invalid || undefined}
        title={invalid ? t('properties.chipRejected') : undefined}
        list={listId}
        value={text}
        autoFocus={autoFocus}
        placeholder={t('properties.addPersonPlaceholder')}
        onChange={(e) => {
          setText(e.target.value);
          setInvalid(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ',') {
            event.preventDefault();
            add(text);
          } else if (event.key === 'Backspace' && text === '' && items.length > 0) {
            onCommit(items.slice(0, -1));
          } else if (event.key === 'Escape') {
            event.stopPropagation();
            cancelled.current = true;
            setText('');
            setInvalid(false);
            event.currentTarget.blur();
          }
        }}
        onBlur={() => {
          if (cancelled.current) {
            cancelled.current = false;
            onUnchanged();

            return;
          }

          if (text.trim()) add(text);
          else onUnchanged();
        }}
        className="min-w-[7rem] flex-1 bg-transparent px-1 py-0.5 text-sm text-foreground outline-none placeholder:text-muted dark:text-foreground"
      />
      <datalist id={listId}>
        {members
          .filter((member) => !items.includes(`@${member.username}`))
          .map((member) => (
            <option key={member.username} value={`@${member.username}`}>
              {member.name}
            </option>
          ))}
      </datalist>
    </div>
  );
}

/** Values the panel never edits: scalars as text, flat lists as chips, maps and lists of maps as JSON. */
export function ReadOnlyValue({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === '') return <span className="px-1.5 py-0.5 text-muted">—</span>;

  if (isFlatList(value)) {
    return (
      <div className="flex flex-wrap gap-1 px-1.5 py-0.5">
        {value.map((item, index) => (
          <Chip key={`${index}:${String(item)}`} label={String(item)} />
        ))}
      </div>
    );
  }

  if (typeof value === 'object') {
    return (
      <pre className="max-h-40 overflow-auto rounded bg-surface-muted px-2 py-1 text-xs text-foreground dark:bg-surface-muted dark:text-muted">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  }

  return <span className="break-words px-1.5 py-0.5 text-foreground dark:text-muted">{String(value)}</span>;
}

export interface PropertyRowProps {
  name: string;
  value: unknown;
  type: PropertyType;
  /** The server reports this Sotai key's value as one Sotai would not write: shown with a badge, never edited. */
  foreign?: boolean;
  /** The space of the page: where a `person` value picks its members from. */
  space?: string;
  /** `id`, and `labels:` beside a `tags:` of its own: shown, never edited. */
  locked?: boolean;
  canEdit: boolean;
  /** Just added: nothing is stored yet, so Esc or an unchanged commit drops the row instead of keeping an empty property. */
  draft?: boolean;
  /** `status` is Sotai's own key on this page (draft / published / archived picker); false in a light-footprint space. Default true. */
  sotaiStatus?: boolean;
  /** Another user removed this property while it was being edited here: the row stays, saying so (Enter puts it back). */
  removedRemotely?: boolean;
  onCommit: (key: string, value: unknown) => void;
  onRemove: (key: string) => void;
  onCancelDraft: () => void;
}

/** One front matter property: its name, the editor its type calls for (or a read-only view), and a remove button. */
export function PropertyRow({ name, value, type, space, foreign, locked, canEdit, draft, sotaiStatus = true, removedRemotely, onCommit, onRemove, onCancelDraft }: PropertyRowProps) {
  const { t } = useTranslation('app');
  const readOnly = !canEdit || Boolean(foreign) || Boolean(locked);
  const kind = readOnly ? 'readonly' : editorKindFor(name, type, value, sotaiStatus);

  const editor: EditorProps = {
    name,
    value,
    autoFocus: draft,
    onCommit: (next) => {
      if (sameValue(next, value)) {
        if (draft) onCancelDraft();

        return;
      }

      onCommit(name, next);
    },
    onUnchanged: () => {
      if (draft) onCancelDraft();
    },
  };

  return (
    <div role="group" aria-label={name} data-property={name} className="group grid grid-cols-[minmax(5rem,9rem)_minmax(0,1fr)_1.5rem] items-start gap-x-3 py-0.5 text-sm">
      <div className="flex min-w-0 items-center gap-1 px-1.5 py-0.5 text-muted dark:text-muted" title={`${name} · ${t(`properties.types.${type}`)}`}>
        {locked && <Lock size={11} className="shrink-0 opacity-60" aria-hidden="true" />}
        <span className="truncate">{name}</span>
      </div>
      <div className="min-w-0">
        {kind === 'text' && <TextEditor {...editor} />}
        {kind === 'number' && <NumberEditor {...editor} />}
        {kind === 'checkbox' && <CheckboxEditor {...editor} />}
        {(kind === 'date' || kind === 'datetime') && <DateEditor {...editor} kind={kind} />}
        {kind === 'status' && <StatusEditor {...editor} />}
        {kind === 'chips' && <ChipsEditor {...editor} type={type} />}
        {kind === 'person' && <PersonEditor {...editor} space={space ?? ''} />}
        {removedRemotely && <p role="status" className="px-1.5 pt-0.5 text-xs text-warning dark:text-warning">{t('properties.remoteRemoved')}</p>}
        {kind === 'readonly' && (
          <div className="flex flex-wrap items-start gap-2">
            <ReadOnlyValue value={value} />
            {foreign && (
              <span
                title={t('properties.foreignHint')}
                className="mt-0.5 inline-flex shrink-0 items-center rounded bg-warning-muted px-1.5 py-0.5 text-[11px] font-medium text-warning dark:bg-warning-muted dark:text-warning"
              >
                {t('properties.foreign')}
              </span>
            )}
          </div>
        )}
      </div>
      <div>
        {canEdit && !locked && !foreign && !draft && (
          <button
            type="button"
            aria-label={t('properties.remove', { name })}
            title={t('properties.remove', { name })}
            onClick={() => onRemove(name)}
            className="rounded p-1 text-muted opacity-0 hover:bg-surface-muted hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 dark:hover:bg-surface-muted dark:hover:text-foreground max-md:opacity-100"
          >
            <X size={12} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
