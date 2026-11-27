import { DateField, DateRangePicker, Label, RangeCalendar } from '@heroui/react';
import { parseDate } from '@internationalized/date';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import '../i18n/register';

/** A date range as ISO days (`2026-10-30`); an empty string is an open end. */
export interface DayRange {
  from: string;
  to: string;
}

/** A filter on a date range: one field with a start and an end, and a calendar to pick both. Clear removes the range. */
export function DateRange({ label, value, onChange }: { label: string; value: DayRange; onChange: (range: DayRange) => void }) {
  const { t } = useTranslation('app');
  const range = value.from && value.to ? { start: parseDate(value.from), end: parseDate(value.to) } : null;

  return (
    <DateRangePicker className="kit-date-range" value={range} onChange={next => onChange(next ? { from: next.start.toString(), to: next.end.toString() } : { from: '', to: '' })}>
      <Label>{label}</Label>
      <DateField.Group>
        <DateField.InputContainer>
          <DateField.Input slot="start">{segment => <DateField.Segment segment={segment} />}</DateField.Input>
          <DateRangePicker.RangeSeparator />
          <DateField.Input slot="end">{segment => <DateField.Segment segment={segment} />}</DateField.Input>
        </DateField.InputContainer>
        <DateField.Suffix>
          {range && (
            <button type="button" aria-label={t('ui.clear')} onClick={() => onChange({ from: '', to: '' })} className="grid size-6 place-items-center rounded text-muted hover:text-foreground">
              <X size={14} />
            </button>
          )}
          <DateRangePicker.Trigger>
            <DateRangePicker.TriggerIndicator />
          </DateRangePicker.Trigger>
        </DateField.Suffix>
      </DateField.Group>
      <DateRangePicker.Popover>
        <RangeCalendar aria-label={label}>
          <RangeCalendar.Header>
            <RangeCalendar.Heading />
            <RangeCalendar.NavButton slot="previous" />
            <RangeCalendar.NavButton slot="next" />
          </RangeCalendar.Header>
          <RangeCalendar.Grid>
            <RangeCalendar.GridHeader>{day => <RangeCalendar.HeaderCell>{day}</RangeCalendar.HeaderCell>}</RangeCalendar.GridHeader>
            <RangeCalendar.GridBody>{date => <RangeCalendar.Cell date={date} />}</RangeCalendar.GridBody>
          </RangeCalendar.Grid>
        </RangeCalendar>
      </DateRangePicker.Popover>
    </DateRangePicker>
  );
}
