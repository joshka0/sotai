import type { TableColumn } from '@shared/contracts';

/** i18n key for a column type's human name — `tables:type.<type>`. */
export function typeLabelKey(type: TableColumn['type']): string {
  return `type.${type}`;
}

export const COLUMN_TYPES: TableColumn['type'][] = [
  'text', 'longtext', 'number', 'date', 'checkbox', 'select', 'status', 'user', 'link', 'formula',
];

/** Types whose values come from a managed option list (spec §2.3). */
export function hasOptions(type: TableColumn['type']): boolean {
  return type === 'select' || type === 'status';
}

/** Types where the `multiple` flag is meaningful (spec §3). */
export function supportsMultiple(type: TableColumn['type']): boolean {
  return type === 'select' || type === 'user';
}
