import { dateLocale } from '../../formatDate';
import { type Failure } from '../../fk/failure';
import { type Listing } from '../../folder/page/model';
import { type Model } from './model';
import { type Translate } from './viewTypes';

/** What the route shows. `Page` is the root page, which the island draws; the panel follows it. `Listing` is a space without a root page. */
export type Screen =
  | Readonly<{ _tag: 'Loading' }>
  | Readonly<{ _tag: 'Failed'; failure: Failure }>
  | Readonly<{ _tag: 'NoAccess' }>
  | Readonly<{ _tag: 'NoSpace' }>
  | Readonly<{ _tag: 'Page'; id: string }>
  | Readonly<{ _tag: 'Listing' }>;

/**
 * A 404 of `index.md` is a question, not a verdict: the tree says whether the space exists, and whether it has a root
 * page. Only a tree that also answers 404 makes the space missing. Any other tree failure is its own error.
 */
export const screenOf = (model: Pick<Model, 'resolve' | 'tree'>): Screen => {
  const { resolve, tree } = model;

  switch (resolve._tag) {
    case 'Ready': return { _tag: 'Page', id: resolve.id };
    case 'Loading': return { _tag: 'Loading' };
    case 'Forbidden': return { _tag: 'NoAccess' };
    case 'Failed': return { _tag: 'Failed', failure: resolve.failure };
    case 'Missing':
      switch (tree._tag) {
        case 'Loading': return { _tag: 'Loading' };
        case 'Missing': return { _tag: 'NoSpace' };
        case 'Failed': return { _tag: 'Failed', failure: tree.failure };
        case 'Ready': return tree.rootPage === null ? { _tag: 'Listing' } : { _tag: 'Page', id: tree.rootPage };
      }
  }
};

/** The id of the page the island draws, or null. */
export const pageOf = (model: Pick<Model, 'resolve' | 'tree'>): string | null => {
  const screen = screenOf(model);

  return screen._tag === 'Page' ? screen.id : null;
};

/** The person reads this space only through folder or page grants: the session's role wins, the space list fills in. */
export const isGuest = (model: Pick<Model, 'role' | 'info'>): boolean => (model.role ?? model.info?.role ?? null) === 'guest';

/** The tree is asked once a page was found or `index.md` is missing. A 403 or another failure asks of the space nothing more. */
export const wantsTree = (model: Pick<Model, 'resolve'>): boolean => model.resolve._tag === 'Ready' || model.resolve._tag === 'Missing';

const NO_ROWS: Extract<Listing, { _tag: 'Ready' }>['rows'] = [];

const NO_PLACES: Extract<Listing, { _tag: 'Ready' }>['destinations'] = [];

/**
 * The space root as the folder screen sees it: its id is the space slug, as the node answer and the write endpoints
 * know it. The rows show only when the space has no root page, because a root page shows above the panel instead.
 */
export const listingOf = (model: Model): Listing => {
  const screen = screenOf(model);
  const tree = model.tree;

  if (tree._tag !== 'Ready' || (screen._tag !== 'Page' && screen._tag !== 'Listing')) return { _tag: 'Loading' };

  return {
    _tag: 'Ready', folder: { id: model.space, path: '', title: model.info?.name ?? model.space },
    rows: screen._tag === 'Listing' ? tree.rows : NO_ROWS, destinations: NO_PLACES,
  };
};

/** The listing the folder screen already holds is the one this model would give it. Rows are compared by reference: they change only with the tree. */
export const sameListing = (before: Listing, after: Listing): boolean =>
  before._tag === 'Ready' && after._tag === 'Ready'
    ? before.folder.title === after.folder.title && before.rows === after.rows
    : before._tag === after._tag;

/** "just now", "5 minutes ago", "2 days ago", then a plain date in the interface language. A date in the future reads as "just now". */
export const relativeDate = (t: Translate, locale: string, iso: string, now: number): string => {
  const date = new Date(iso);
  const seconds = Math.round((now - date.getTime()) / 1000);

  if (seconds < 60) return t('history.justNow');
  const minutes = Math.round(seconds / 60);

  if (minutes < 60) return t('history.minutesAgo', { count: minutes });
  const hours = Math.round(minutes / 60);

  if (hours < 24) return t('history.hoursAgo', { count: hours });
  const days = Math.round(hours / 24);

  if (days < 30) return t('history.daysAgo', { count: days });

  return date.toLocaleDateString(dateLocale(locale), { day: 'numeric', month: 'short', year: 'numeric' });
};
