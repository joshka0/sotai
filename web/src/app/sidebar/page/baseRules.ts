import { collectBaseLocations, locationLabel, type BaseLocation } from '../../../bases/baseLocations';
import { translate, type T } from './viewTypes';
import { type TreeResponseModel } from './model';
import '../../../bases/i18n/register';

/** The words of the New base and Save as base dialogs, which live in the `bases` bundle. */
export const basesText = (locale: string): T => translate(locale, 'bases');

/** The places a base can go, in tree order, from the server tree. */
export const baseLocations = (tree: TreeResponseModel | null, rootLabel: string): BaseLocation[] => collectBaseLocations(tree ?? undefined, rootLabel);

/** The name of a folder for the toast and the dialog: its tree title, else its last path segment. */
export const labelOf = (tree: TreeResponseModel | null, dir: string, rootLabel: string): string => locationLabel(baseLocations(tree, rootLabel), dir, rootLabel);

/** The places a typed filter keeps: a match in the name or in the folder, ignoring case. All of them while the filter is empty. */
export const filterLocations = (locations: ReadonlyArray<BaseLocation>, filter: string): ReadonlyArray<BaseLocation> => {
  const needle = filter.trim().toLocaleLowerCase();

  return needle ? locations.filter(place => place.label.toLocaleLowerCase().includes(needle) || place.dir.toLocaleLowerCase().includes(needle)) : locations;
};
