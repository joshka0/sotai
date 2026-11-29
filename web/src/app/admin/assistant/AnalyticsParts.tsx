import { useTranslation } from 'react-i18next';
import type { AdminAssistantFilterOptions, AdminAssistantUserRef, AssistantUnansweredReason } from '@shared/contracts';
import { AssistantMessageContent } from '../../assistant/AssistantMessageContent';
import { DateRange } from '../../ui/DateRange';
import { FilterField, FilterRow } from '../../ui/Filters';
import { Select } from '../../ui/Select';
import { spaceOptionLabels, type AnalyticsFilters } from './logic';
import '../../i18n/register';

export interface FilterBarProps {
  filters: AnalyticsFilters;
  /** Patch of the changed fields; the owner resets the page offset. */
  onChange: (patch: Partial<AnalyticsFilters>) => void;
  options: AdminAssistantFilterOptions | undefined;
  withReason?: boolean;
}

/** Space / user / (reason) / date-range filters shared by both analytics lists. */
export function FilterBar({ filters, onChange, options, withReason }: FilterBarProps) {
  const { t } = useTranslation('app');
  const spaces = options?.spaces ?? [];
  const spaceLabels = spaceOptionLabels(spaces, t('assistantAdmin.spaceDeleted'));

  return (
    <div className="mb-4">
      <FilterRow>
        <FilterField label={t('assistantAdmin.filters.space')}>
          <Select value={filters.space} onChange={(e) => onChange({ space: e.target.value })}>
            <option value="">{t('assistantAdmin.filters.allSpaces')}</option>
            {spaces.map(({ slug }) => (
              <option key={slug} value={slug} title={slug}>
                {spaceLabels.get(slug)}
              </option>
            ))}
          </Select>
        </FilterField>
        <FilterField label={t('assistantAdmin.filters.user')}>
          <Select value={filters.userId} onChange={(e) => onChange({ userId: e.target.value })} className="max-w-56">
            <option value="">{t('assistantAdmin.filters.allUsers')}</option>
            {(options?.users ?? []).map((user) => (
              <option key={user.id} value={user.id}>
                {user.name} ({user.email})
              </option>
            ))}
          </Select>
        </FilterField>
        {withReason && (
          <FilterField label={t('assistantAdmin.filters.reason')}>
            <Select value={filters.reason} onChange={(e) => onChange({ reason: e.target.value })}>
              <option value="">{t('assistantAdmin.filters.allReasons')}</option>
              {(['no_answer', 'low_confidence'] as const).map((reason) => (
                <option key={reason} value={reason}>
                  {t(`assistantAdmin.reasons.${reason}`)}
                </option>
              ))}
            </Select>
          </FilterField>
        )}
        <DateRange label={t('assistantAdmin.filters.dates')} value={{ from: filters.from, to: filters.to }} onChange={onChange} />
      </FilterRow>
    </div>
  );
}

export function UserCell({ user }: { user: AdminAssistantUserRef }) {
  return (
    <div className="min-w-0">
      <div className="truncate font-medium text-foreground dark:text-foreground">{user.name}</div>
      <div className="truncate text-xs text-muted dark:text-muted">{user.email}</div>
    </div>
  );
}

/**
 * A space by its name, the slug in the tooltip. A space that no longer exists has no name: its slug, marked as deleted.
 * `inline` = the small variant for a message's caption line.
 */
export function SpaceCell({ space, spaceName, inline }: { space: string | null; spaceName: string | null; inline?: boolean }) {
  const { t } = useTranslation('app');

  if (!space) return <span className="text-muted dark:text-muted">—</span>;
  const size = inline ? '' : 'text-sm';

  if (spaceName) {
    return (
      <span title={space} className={`${size} text-muted dark:text-muted`}>
        {spaceName}
      </span>
    );
  }

  return (
    <span title={t('assistantAdmin.spaceDeletedHint', { slug: space })} className={size}>
      <code className="text-xs text-muted dark:text-muted">{space}</code>{' '}
      <span className="text-xs italic text-muted dark:text-muted">({t('assistantAdmin.spaceDeleted')})</span>
    </span>
  );
}

/**
 * "What's missing" is text written by the assistant, so it carries Markdown (page links, emphasis, lists).
 * Rendered through the chat's sanitizing pipeline; every link opens in a new tab so the table stays put.
 */
export function MissingText({ text, className = '' }: { text: string; className?: string }) {
  return <AssistantMessageContent text={text} newTabLinks className={`[&_a]:text-accent dark:[&_a]:text-accent ${className}`} />;
}

export function ReasonBadge({ reason }: { reason: AssistantUnansweredReason }) {
  const { t } = useTranslation('app');

  const tone =
    reason === 'no_answer'
      ? 'bg-danger-muted text-danger dark:bg-danger-muted dark:text-danger'
      : 'bg-warning-muted text-warning dark:bg-warning-muted dark:text-warning';

  return <span className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-xs ${tone}`}>{t(`assistantAdmin.reasons.${reason}`)}</span>;
}
