import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatLinkValue, parseLinkValue } from '@shared/tables/values';
import { Chip } from '../tables/cells/Chip';
import type { TableColor } from '../tables/colors';
import './i18n/register';
import { Checkbox } from '../app/ui/Checkbox';
import { RadioGroup } from '../app/ui/RadioGroup';
import type { ChoiceOption } from '../app/ui/RadioGroup';
import { SearchField } from '../app/ui/SearchField';
import { Select } from '../app/ui/Select';

/**
 * Round FORMS — the controls of the "choice" field kinds: select / status
 * (radio group up to RADIO_MAX options, a dropdown above it; checkboxes /
 * a searchable list for `multiple`), user (a searchable member picker) and
 * link (URL + optional label). The choices are the kit's radio and checkbox
 * groups inside a <fieldset> (arrow keys, space, Tab and screen readers work as
 * in any form); "required" is checked by FormRenderer on submit because a group
 * of checkboxes has no native required.
 */

/** Up to this many options a single choice is a radio group; above it, a dropdown. */
export const RADIO_MAX = 6;

/** Above this many items the picker list gets a search box. */
const SEARCH_MIN = 8;

export interface ChoiceItem {
  value: string;
  label: string;
  /** Second line (a member's @username). */
  hint?: string;
  color?: TableColor;
  /** Show the colour as a chip (status always, select only for a non-neutral colour). */
  chip?: boolean;
}

/** A choice as a kit option: the label (a colour chip when the item has one) and its second line. */
function optionOf(item: ChoiceItem): ChoiceOption {
  return {
    value: item.value,
    label: item.chip ? <Chip value={item.label} color={item.color} className="self-start" /> : <span className="truncate">{item.label}</span>,
    hint: item.hint,
  };
}

interface GroupProps {
  /** The group's accessible name: the field's label. */
  label: string;
  items: ChoiceItem[];
  /** The answer: a string, or a list for `multiple`. */
  value: unknown;
  multiple: boolean;
  onChange: (value: string | string[] | '') => void;
  invalid?: boolean;
  describedBy?: string;
}

function asList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);

  if (typeof value === 'string' && value !== '') return [value];

  return [];
}

/** Radio group (single) or checkbox group (multiple): every item visible. */
export function InlineChoices({ label, items, value, multiple, onChange, invalid, describedBy }: GroupProps) {
  const { t } = useTranslation('forms');
  const selected = asList(value);

  if (items.length === 0) return <p className="text-xs text-muted dark:text-muted">{t('choiceNone')}</p>;

  return (
    <div className="flex flex-col gap-1.5">
      <Choices label={label} items={items} selected={selected} multiple={multiple} onChange={onChange} invalid={invalid} describedBy={describedBy} />
      {!multiple && selected.length > 0 && (
        <button type="button" onClick={() => onChange('')} className="self-start text-xs text-muted underline underline-offset-2 hover:text-foreground dark:text-muted">
          {t('choiceClear')}
        </button>
      )}
    </div>
  );
}

/** The kit's checkboxes for `multiple` (the field's <fieldset> is their group), its radio group for a single choice. */
function Choices({ label, items, selected, multiple, onChange, invalid, describedBy }: Omit<GroupProps, 'value'> & { selected: string[] }) {
  const options = items.map(optionOf);

  if (!multiple) return <RadioGroup variant="card" aria-label={label} value={selected[0] ?? ''} onChange={onChange} options={options} invalid={invalid} describedBy={describedBy} />;

  return (
    <div className="kit-choices kit-choices--card flex flex-col" aria-invalid={invalid || undefined} aria-describedby={describedBy}>
      {options.map(({ value, label: text, hint }) => (
        <Checkbox
          key={value}
          value={value}
          label={text}
          hint={hint}
          checked={selected.includes(value)}
          onChange={(on) => onChange(on ? [...selected, value] : selected.filter((v) => v !== value))}
        />
      ))}
    </div>
  );
}

/** A single choice out of many: the native dropdown (the best control on a phone). */
export function SelectDropdown({ id, items, value, onChange, invalid, describedBy, className }: Omit<GroupProps, 'multiple' | 'label'> & { id: string; className: string }) {
  const { t } = useTranslation('forms');
  const current = asList(value)[0] ?? '';
  const item = items.find((i) => i.value === current);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select className="min-w-0 max-w-full flex-1"
        id={id}
        value={current}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      >
        <option value="">{t('choicePlaceholder')}</option>
        {items.map((i) => (
          <option key={i.value} value={i.value}>
            {i.label}
          </option>
        ))}
      </Select>
      {item?.chip && <Chip value={item.label} color={item.color} />}
    </div>
  );
}

/**
 * Many items (a long multiple select, the members of a space): the chosen
 * ones as chips on top, a search box, and a scrollable list of radios /
 * checkboxes below. Single choice keeps radios, so one pick replaces another.
 */
export function SearchableChoices({ label, items, value, multiple, onChange, invalid, describedBy }: GroupProps) {
  const { t } = useTranslation('forms');
  const [search, setSearch] = useState('');
  const selected = asList(value);
  const needle = search.trim().toLowerCase();

  const shown = useMemo(
    () => (needle ? items.filter((i) => i.label.toLowerCase().includes(needle) || i.hint?.toLowerCase().includes(needle)) : items),
    [items, needle],
  );

  if (items.length === 0) return <p className="text-xs text-muted dark:text-muted">{t('choiceNone')}</p>;
  const byValue = new Map(items.map((i) => [i.value, i]));

  return (
    <div className="flex flex-col gap-2">
      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {selected.map((v) => {
            const item = byValue.get(v);

            return (
              <Chip
                key={v}
                value={item?.label ?? v}
                color={item?.color}
                onRemove={() => onChange(multiple ? selected.filter((s) => s !== v) : '')}
                removeLabel={t('choiceRemove', { value: item?.label ?? v })}
              />
            );
          })}
        </div>
      )}
      {items.length >= SEARCH_MIN && (
        <SearchField value={search} onChange={setSearch} placeholder={t('choiceSearch')} aria-label={t('choiceSearch')} />
      )}
      <div className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-md border border-border p-1 dark:border-border">
        {shown.length === 0 && <p className="px-2 py-1.5 text-xs text-muted dark:text-muted">{t('choiceNothingFound')}</p>}
        {shown.length > 0 && <Choices label={label} items={shown} selected={selected} multiple={multiple} onChange={onChange} invalid={invalid} describedBy={describedBy} />}
      </div>
    </div>
  );
}

/**
 * `link`: a URL and an optional label. The answer is the table's own link
 * encoding (`[label](url)`, or the bare URL), so it lands in the cell as is.
 * The two boxes keep their own state — a label typed before the URL is not
 * lost — and the form's answer is empty until the URL is.
 */
export function LinkInput({ value, onChange, required, invalid, describedBy, className }: { value: unknown; onChange: (value: string) => void; required: boolean; invalid?: boolean; describedBy?: string; className: string }) {
  const { t } = useTranslation('forms');
  const initial = typeof value === 'string' ? parseLinkValue(value) : null;
  const [url, setUrl] = useState(initial?.url ?? '');
  const [caption, setCaption] = useState(initial?.caption ?? '');

  function emit(nextUrl: string, nextCaption: string) {
    const u = nextUrl.trim();
    onChange(u ? formatLinkValue(u, nextCaption.replace(/[[\]\r\n]/g, ' ').replace(/\s+/g, ' ').trim() || undefined) : '');
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <input
        type="url"
        inputMode="url"
        required={required}
        value={url}
        onChange={(e) => {
          setUrl(e.target.value);
          emit(e.target.value, caption);
        }}
        placeholder="https://"
        aria-label={t('linkUrl')}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={`${className} min-w-0 flex-[2]`}
      />
      <input
        type="text"
        value={caption}
        onChange={(e) => {
          setCaption(e.target.value);
          emit(url, e.target.value);
        }}
        placeholder={t('linkLabel')}
        aria-label={t('linkLabel')}
        className={`${className} min-w-0 flex-1`}
      />
    </div>
  );
}
