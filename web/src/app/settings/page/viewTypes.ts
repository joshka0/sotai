import { type HtmlBuilder } from 'foldkit/html';
import { type SettingsTab } from '../appearanceLogic';
import { type Message } from './message';

export type Translate = (key: string, values?: Record<string, unknown>) => string;

export type H = HtmlBuilder<Message>;

/** The text, and the tab the address names: the Model does not copy the address. */
export interface ViewInputs {
  t: Translate; tab: SettingsTab;
  /** Spike (malleable UI): how many fields the agent filled on this tab that the person has not kept or reverted yet. */
  staged?: number | null;
}
