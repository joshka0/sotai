/**
 * The value of a `person` property (ADR 0018): `@username`, or a list of them.
 * Any other item (a name without `@`, a number, a nested value) is not a
 * person: it is kept in the file and shown as plain text, and it names nobody.
 */
const PERSON_ITEM = /^@([A-Za-z0-9][A-Za-z0-9._-]{1,31})$/;

/** The usernames of a `person` value, lower case, without `@`, each once, in order. */
export function personUsernames(value: unknown): string[] {
  const items = Array.isArray(value) ? value : [value];
  const out: string[] = [];

  for (const item of items) {
    if (typeof item !== 'string') continue;
    const match = PERSON_ITEM.exec(item.trim());
    const username = match?.[1].toLowerCase();

    if (username !== undefined && !out.includes(username)) out.push(username);
  }

  return out;
}
