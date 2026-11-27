// Personal spaces (ADR 0047, JOS-38): who the administrator's batch gives a personal space. Pure: no I/O.

export type Person = Readonly<{ id: string; disabled: boolean; isSystem: boolean }>;

/**
 * The people who get a personal space now: active people (not disabled, not a system account) who have none yet.
 * A person who joins later gets theirs at the next batch.
 */
export const needingPersonalSpace = <P extends Person>(people: ReadonlyArray<P>, owners: ReadonlySet<string>): ReadonlyArray<P> =>
  people.filter(person => !person.disabled && !person.isSystem && !owners.has(person.id));
