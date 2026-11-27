import type { FocusEventHandler, KeyboardEventHandler } from 'react';
import { Calendar, DateField as HeroDateField, DatePicker as HeroDatePicker, Label } from '@heroui/react';
import { parseDate, parseDateTime } from '@internationalized/date';
import type { DateValue } from '@internationalized/date';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import '../i18n/register';
import type { GroupName } from './RadioGroup';

/**
 * `day` reads and writes `2026-10-30`; `minute` reads and writes `2026-10-30T14:05`. These are the strings a
 * native `date` / `datetime-local` input used, so stored values and API payloads stay the same.
 */
export type DateGranularity = 'day' | 'minute';

type FieldEvents = {
  onFocus?: FocusEventHandler<Element>;
  onBlur?: FocusEventHandler<Element>;
  onKeyDown?: KeyboardEventHandler<Element>;
};

export type DateInputProps = GroupName & FieldEvents & {
  /** The date as text in the granularity's format; `''` is empty. Text in any other format shows as empty. */
  value: string;
  /** Called with a complete date, or `''` when the field is cleared; never with a half-typed date. */
  onChange: (value: string) => void;
  granularity?: DateGranularity;
  disabled?: boolean;
  required?: boolean;
  autoFocus?: boolean;
  invalid?: boolean;
  /** The id of the element that describes the field (a help line, an error). */
  describedBy?: string;
  className?: string;
};

function toValue(text: string, granularity: DateGranularity): DateValue | null {
  if (text === '') return null;

  try {
    return granularity === 'day' ? parseDate(text) : parseDateTime(text);
  } catch {
    // A stored text that is not a date of this granularity shows as an empty field, as a native date input did.
    return null;
  }
}

function toText(value: DateValue | null, granularity: DateGranularity): string {
  if (value === null) return '';

  return granularity === 'day' ? value.toString().slice(0, 10) : value.toString().slice(0, 16);
}

function fieldProps({ value, onChange, granularity = 'day', disabled, required, autoFocus, invalid, describedBy, className, label, 'aria-label': ariaLabel, 'aria-labelledby': labelledBy, ...events }: DateInputProps, kind: string) {
  return {
    label,
    root: {
      value: toValue(value, granularity),
      onChange: (next: DateValue | null) => onChange(toText(next, granularity)),
      granularity,
      isDisabled: disabled,
      isRequired: required,
      isInvalid: invalid,
      autoFocus,
      'aria-label': ariaLabel,
      'aria-labelledby': labelledBy,
      'aria-describedby': describedBy,
      className: `kit-date-field ${kind} ${className ?? ''}`,
      ...events,
    },
  };
}

/**
 * A date typed in segments (day, month, year, and the time for `minute`), with no calendar. Use it where a pop-up
 * would steal focus: a table cell or a row that saves when the field loses focus.
 */
export function DateField(props: DateInputProps) {
  const { label, root } = fieldProps(props, 'kit-date-field--inline');

  return (
    <HeroDateField {...root}>
      {label !== undefined && <Label>{label}</Label>}
      <HeroDateField.Group>
        <HeroDateField.InputContainer>
          <HeroDateField.Input>{segment => <HeroDateField.Segment segment={segment} />}</HeroDateField.Input>
        </HeroDateField.InputContainer>
      </HeroDateField.Group>
    </HeroDateField>
  );
}

/** A date typed in segments, or picked on a calendar. Clear empties an optional date. */
export function DatePicker(props: DateInputProps) {
  const { t } = useTranslation('app');
  const { label, root } = fieldProps(props, 'kit-date-field--picker');
  const clearable = props.value !== '' && !props.required && !props.disabled;

  return (
    <HeroDatePicker {...root}>
      {label !== undefined && <Label>{label}</Label>}
      <HeroDateField.Group>
        <HeroDateField.InputContainer>
          <HeroDateField.Input>{segment => <HeroDateField.Segment segment={segment} />}</HeroDateField.Input>
        </HeroDateField.InputContainer>
        <HeroDateField.Suffix>
          {clearable && (
            <button type="button" aria-label={t('ui.clear')} onClick={() => props.onChange('')} className="grid size-6 place-items-center rounded text-muted hover:text-foreground">
              <X size={14} />
            </button>
          )}
          <HeroDatePicker.Trigger>
            <HeroDatePicker.TriggerIndicator />
          </HeroDatePicker.Trigger>
        </HeroDateField.Suffix>
      </HeroDateField.Group>
      <HeroDatePicker.Popover>
        <Calendar aria-label={props.label ?? props['aria-label']}>
          <Calendar.Header>
            <Calendar.Heading />
            <Calendar.NavButton slot="previous" />
            <Calendar.NavButton slot="next" />
          </Calendar.Header>
          <Calendar.Grid>
            <Calendar.GridHeader>{day => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}</Calendar.GridHeader>
            <Calendar.GridBody>{date => <Calendar.Cell date={date} />}</Calendar.GridBody>
          </Calendar.Grid>
        </Calendar>
      </HeroDatePicker.Popover>
    </HeroDatePicker>
  );
}
