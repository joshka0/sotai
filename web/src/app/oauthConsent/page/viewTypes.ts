export type Translate = (key: string, values?: Record<string, unknown>) => string;

/** The signed-in person, from the session: the Model does not copy it. */
export interface ViewInputs { t: Translate; user: Readonly<{ name: string; email: string }> }
