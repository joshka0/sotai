export type Translate = (key: string, values?: Record<string, unknown>) => string;

export interface ViewInputs { t: Translate }
