// The built-in guided tours (ADR 0050), one per feature area, in the owner's order. Pure: no DOM, no I/O.
//
// A tour is drafted at the moment the person starts it, from the sidebar's read view (the same view an agent reads):
// it uses what this person's space has, never a fixed id. A draft that the space cannot carry says why. Every draft
// then goes through the cross-screen check like an agent's plan (`tours.pure.ts`), so a step the person may not do
// here, or a screen that is not shown, makes the tour unavailable instead of failing on the way.
import { type PlanInput } from '../agentSurface/tour.pure';
import { Schema } from 'effect';
import { type sidebarView } from '../../sidebar/page/agentPolicy';
import { Popup } from '../../sidebar/page/model';

const PopupVariants = Popup.pipe(Schema.toTaggedUnion('_tag')).cases;

export const TOUR_IDS = ['welcome', 'findYourWay', 'makeItYours', 'stayInTouch', 'workOffline', 'bringContentIn'] as const;

export type TourId = typeof TOUR_IDS[number];

type SidebarView = ReturnType<typeof sidebarView>;

type Row = SidebarView['tree']['rows'][number];

/** Translates a `tours.*` key with values. */
export type Say = (key: string, values?: Readonly<Record<string, string>>) => string;

/**
 * A plan to check, with the `tours.unavailable.*` key to show if the screens refuse it now (`refused`); or the key
 * that says why this space cannot carry the tour.
 */
export type TourDraft = Readonly<{ ok: true; plan: PlanInput; refused: string }> | Readonly<{ ok: false; reason: string }>;

const USER_MENU = { popup: PopupVariants.UserMenu.make({}) };

const rowsOf = (rows: ReadonlyArray<Row>): ReadonlyArray<Row> => rows.flatMap(row => [row, ...rowsOf(row.children ?? [])]);

/** The first folder that holds a page, with that page. */
const folderWithPage = (rows: ReadonlyArray<Row>): Readonly<{ folder: Row; page: Row }> | null => {
  for (const folder of rowsOf(rows).filter(row => row.kind === 'folder')) {
    const page = (folder.children ?? []).find(child => child.kind !== 'folder');

    if (page) return { folder, page };
  }

  return null;
};

const firstPage = (rows: ReadonlyArray<Row>): Row | null => rowsOf(rows).find(row => row.kind !== 'folder') ?? null;

const plan = (question: string, steps: PlanInput['steps'], refused = 'tours.unavailable.step'): TourDraft =>
  ({ ok: true, plan: { question, steps }, refused });

const welcome = (view: SidebarView, say: Say): TourDraft => {
  const found = folderWithPage(view.tree.rows);

  if (!found) return { ok: false, reason: 'tours.unavailable.noPages' };
  const open = found.folder.expanded ? [] : [{ tool: 'sidebar.RowToggled', args: { id: found.folder.id }, say: say('tours.welcome.openFolder', { title: found.folder.title }) }];

  return plan(say('tours.welcome.title'), [
    ...open,
    { tool: 'sidebar.RowClicked', args: { id: found.page.id }, say: say('tours.welcome.openPage', { title: found.page.title }) },
    { tool: 'sidebar.HomeClicked', args: {}, say: say('tours.welcome.home') },
    { tool: 'sidebar.OpenedPopup', args: USER_MENU, say: say('tours.welcome.account') },
  ]);
};

const findYourWay = (view: SidebarView, say: Say): TourDraft => {
  const page = firstPage(view.tree.rows);

  if (!page) return { ok: false, reason: 'tours.unavailable.noPages' };
  const starred = view.starred.pages.some(entry => entry.id === page.id);
  const star = starred ? [] : [{ tool: 'sidebar.ToggledStar', args: { kind: 'page', id: page.id }, say: say('tours.findYourWay.star', { title: page.title }) }];
  // The Tags section is offered only when the space has tags; an open one needs no step.
  const tags = view.tags.list.length === 0 || view.tags.open ? [] : [{ tool: 'sidebar.ToggledTags', args: {}, say: say('tours.findYourWay.tags') }];

  return plan(say('tours.findYourWay.title'), [...star, ...tags, { tool: 'sidebar.GraphClicked', args: {}, say: say('tours.findYourWay.graph') }]);
};

const makeItYours = (view: SidebarView, say: Say): TourDraft => {
  const density = view.layout.density === 'compact' ? 'comfortable' : 'compact';

  return plan(say('tours.makeItYours.title'), [
    { tool: 'sidebar.OpenedPopup', args: USER_MENU, say: say('tours.makeItYours.menu') },
    { tool: 'sidebar.PickedItem', args: { item: 'user:layout' }, say: say('tours.makeItYours.layout') },
    { tool: 'sidebar.ChoseDensity', args: { density }, say: say(`tours.makeItYours.${density}`) },
    { tool: 'sidebar.ToggledLayoutEditor', args: {}, say: say('tours.makeItYours.done') },
  ]);
};

const stayInTouch = (_view: SidebarView, say: Say): TourDraft => plan(say('tours.stayInTouch.title'), [
  { tool: 'header.BellToggled', args: {}, say: say('tours.stayInTouch.bell') },
  { tool: 'header.BellToggled', args: {}, say: say('tours.stayInTouch.bellClose') },
  { tool: 'header.TimerToggled', args: {}, say: say('tours.stayInTouch.timer') },
]);

// The connection status shows only while the person is offline or changes wait to sync (`agentHeader.ts`).
const workOffline = (_view: SidebarView, say: Say): TourDraft => plan(say('tours.workOffline.title'), [
  { tool: 'header.ToggledConnectivity', args: {}, say: say('tours.workOffline.status') },
  { tool: 'header.ToggledConnectivity', args: {}, say: say('tours.workOffline.close') },
], 'tours.unavailable.online');

const bringContentIn = (view: SidebarView, say: Say): TourDraft => {
  if (!view.you.canEdit) return { ok: false, reason: 'tours.unavailable.cannotEdit' };

  return plan(say('tours.bringContentIn.title'), [
    { tool: 'sidebar.OpenedPopup', args: USER_MENU, say: say('tours.bringContentIn.menu') },
    { tool: 'sidebar.PickedItem', args: { item: 'user:import' }, say: say('tours.bringContentIn.open') },
  ]);
};

const DRAFTS: Readonly<Record<TourId, (view: SidebarView, say: Say) => TourDraft>> = {
  welcome, findYourWay, makeItYours, stayInTouch, workOffline, bringContentIn,
};

/** The plan of one built-in tour for this space, or why it cannot run here. No sidebar shown: `tours.unavailable.noSidebar`. */
export const draftTour = (id: TourId, view: SidebarView | null, say: Say): TourDraft =>
  view ? DRAFTS[id](view, say) : { ok: false, reason: 'tours.unavailable.noSidebar' };
