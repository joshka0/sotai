export type Translate = (key: string, values?: Record<string, unknown>) => string;

/** `now` is the clock of the draw, in milliseconds: the relative dates of the panel read it. */
export interface ViewInputs { t: Translate; locale: string; now: number }
