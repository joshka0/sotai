import { Schema } from 'effect';

/** Where a control is drawn: the desktop row, or the phone's More actions menu. A panel opens at the control that was pressed. */
export const Placement = Schema.Literals(['desktop', 'mobile']);

export type Placement = typeof Placement.Type;

/** The id of a control: each place draws its own, so that a panel can open at the one the person pressed. */
export const controlId = (name: string, placement: Placement): string => `header-action-${name}-${placement}`;
