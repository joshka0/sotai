import { type Translate } from './viewTypes';

/** The words a row shows. One object per language, so a memoised row sees the same reference on every render. */
export type CellLabels = Readonly<{
  select: string; expand: string; checked: string; unchecked: string; outOfList: string;
  search: string; addToList: string; nothingFound: string; editHint: string; linkUrl: string; linkLabel: string; create: (value: string) => string; formulaError: (code: string) => string;
}>;

let cached: CellLabels | null = null;

const same = (a: CellLabels, b: Omit<CellLabels, 'create' | 'formulaError'>): boolean => (Object.keys(b) as ReadonlyArray<keyof typeof b>).every(key => a[key] === b[key]);

export const cellLabels = (t: Translate): CellLabels => {
  const words = {
    select: t('row.select'), expand: t('cell.expand'), checked: t('cell.checked'), unchecked: t('cell.unchecked'), outOfList: t('cell.outOfList'),
    search: t('picker.search'), addToList: t('picker.addToList'), nothingFound: t('picker.empty'), editHint: t('cell.editHint'),
    linkUrl: t('cell.linkUrl'), linkLabel: t('cell.linkLabel'),
  };

  if (cached && same(cached, words)) return cached;
  cached = { ...words, create: value => t('picker.create', { value }), formulaError: code => t(`formula.error.${code.slice(1).toLowerCase()}`) };

  return cached;
};
