import { useId, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { PropertyType } from '@shared/contracts';
import { api } from '../api';
import { PROPERTY_TYPES, normalizeKeyInput } from './propertyValues';
import '../i18n/register';
import { Select } from '../ui/Select';
import { Checkbox } from '../ui/Checkbox';

export interface NewProperty {
  key: string;
  type: PropertyType;
  /** The author asked to keep this key's type in the space's `.folio/properties.json` (space admins only). */
  saveType: boolean;
}

export interface AddPropertyFormProps {
  space: string;
  /** Keys the page already has — they cannot be added twice. */
  existingKeys: readonly string[];
  /** Space admin: may write the space's property types. Everyone else sees the type the key already has (or is inferred to have). */
  canManageTypes: boolean;
  onAdd: (property: NewProperty) => void;
  onClose: () => void;
}

const FIELD =
  'rounded-md border border-border bg-transparent px-2 py-1 text-sm text-foreground outline-none focus:border-border dark:border-border dark:text-foreground';

/**
 * "Add property": a key picked from the space's known keys (GET property-types → `known`)
 * or typed freely, and the type its editor should have. A known key brings its type along
 * and only a space admin can retype it here (the change is then kept for the whole space);
 * a brand-new key gets a type selector and, for a space admin, an offer to keep that type for the whole space.
 * Person is always kept for the space, and only a space admin can pick it.
 */
export function AddPropertyForm({ space, existingKeys, canManageTypes, onAdd, onClose }: AddPropertyFormProps) {
  const { t } = useTranslation('app');
  const listId = useId();
  const [rawKey, setRawKey] = useState('');
  const [chosenType, setChosenType] = useState<PropertyType | null>(null);
  const [saveType, setSaveType] = useState(false);

  const { data } = useQuery({
    queryKey: ['property-types', space],
    queryFn: () => api.getSpacePropertyTypes(space),
    staleTime: 30_000,
    retry: false,
  });

  const key = normalizeKeyInput(rawKey);
  const known = useMemo(() => new Map((data?.known ?? []).map((entry) => [entry.key, entry])), [data]);
  const spaceType = key ? data?.types[key] : undefined;
  // A key the space already types, or has seen with values, brings its type along.
  const knownType = key ? (spaceType ?? known.get(key)?.inferred) : undefined;
  // A space admin may retype a key; everyone else keeps the type the key already has.
  const locked = knownType !== undefined && !canManageTypes;
  const type = locked ? knownType : (chosenType ?? knownType ?? 'text');
  // The space's type decides who is notified (person) and which editor a key gets, so a change of type, and every
  // new person key, is declared for the space: the admin has no way to pick Person and leave the key undeclared.
  const declareRequired = canManageTypes && key !== null && (type === 'person' ? spaceType !== 'person' : knownType !== undefined && type !== knownType);
  const declare = canManageTypes && key !== null && (declareRequired || (saveType && spaceType === undefined));
  const duplicate = key !== null && existingKeys.includes(key);
  const suggestions = (data?.known ?? []).filter((entry) => !existingKeys.includes(entry.key));

  function submit() {
    if (!key || duplicate) return;
    onAdd({ key, type, saveType: declare });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Enter') {
      // A focused button keeps its own Enter (Cancel must not submit).
      if (event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      submit();
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
  }

  return (
    <div role="group" aria-label={t('properties.add')} className="mt-1 flex flex-wrap items-center gap-2 rounded-md bg-surface-muted p-2 dark:bg-surface" onKeyDown={handleKeyDown}>
      <input
        autoFocus
        list={listId}
        value={rawKey}
        onChange={(e) => setRawKey(e.target.value)}
        placeholder={t('properties.keyPlaceholder')}
        aria-label={t('properties.keyLabel')}
        aria-invalid={duplicate || undefined}
        title={duplicate ? t('properties.duplicateKey') : undefined}
        maxLength={100}
        className={`${FIELD} w-44 min-w-0`}
      />
      <datalist id={listId}>
        {suggestions.map((entry) => (
          <option key={entry.key} value={entry.key}>
            {t('properties.knownKey', { type: t(`properties.types.${entry.inferred}`), pages: entry.pages })}
          </option>
        ))}
      </datalist>
      <Select size="sm"
        aria-label={t('properties.typeLabel')}
        value={type}
        disabled={locked}
        title={locked ? t('properties.typeFixed') : undefined}
        onChange={(e) => setChosenType(e.target.value as PropertyType)}
      >
        {PROPERTY_TYPES.map((option) => {
          // Only a space admin can declare a person key.
          const needsAdmin = option === 'person' && !canManageTypes;

          return (
            <option key={option} value={option} disabled={needsAdmin}>
              {needsAdmin ? t('properties.personNeedsAdmin') : t(`properties.types.${option}`)}
            </option>
          );
        })}
      </Select>
      {canManageTypes && key && (spaceType === undefined || declareRequired) && (
        <Checkbox checked={declare} disabled={declareRequired} onChange={setSaveType} label={t('properties.saveType')} />
      )}
      <div className="ml-auto flex items-center gap-1">
        <button type="button" onClick={onClose} className="rounded-md px-2.5 py-1 text-sm hover:bg-surface-muted dark:hover:bg-surface-muted">
          {t('ui.cancel')}
        </button>
        <button
          type="button"
          disabled={!key || duplicate}
          onClick={submit}
          className="rounded-md bg-accent px-2.5 py-1 text-sm text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground"
        >
          {t('properties.addAction')}
        </button>
      </div>
    </div>
  );
}
