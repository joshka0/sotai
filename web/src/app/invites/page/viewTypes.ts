import { type Visitor } from './model';

export type Translate = (key: string, values?: Record<string, unknown>) => string;

/** The text, and the visitor as the root session sees them: the Model does not copy the session. */
export interface ViewInputs { t: Translate; visitor: Visitor }
