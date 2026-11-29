/**
 * The SCIM filters that the Entra provisioning service sends (RFC 7644
 * section 3.4.2.2): one or more `<attribute> eq "<value>"` clauses joined by
 * `and`. Entra uses no other operator. Anything else is an invalid filter.
 */
export interface Clause { attribute: string; value: string }

export class InvalidFilter extends Error {}

/** Attribute paths compare without case and without spaces: `emails[type eq "work"].value` becomes `emails[typeeq"work"].value`. */
function normalize(path: string): string { return path.replace(/\s+/g, '').toLowerCase(); }

export function parseFilter(filter: string): Clause[] {
  const clauses: Clause[] = [];
  let i = 0;
  const skipSpace = () => { while (i < filter.length && /\s/.test(filter[i])) i++; };

  const word = (expected: string) => {
    skipSpace();

    if (filter.slice(i, i + expected.length).toLowerCase() !== expected || !/\s/.test(filter[i + expected.length] ?? '')) throw new InvalidFilter(`expected "${expected}" at ${i}`);
    i += expected.length;
  };

  for (;;) {
    skipSpace();
    const start = i;
    let depth = 0, quoted = false;

    while (i < filter.length && (depth > 0 || !/\s/.test(filter[i]))) {
      const c = filter[i];

      if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; }
      else if (c === '"') quoted = true;
      else if (c === '[') depth++;
      else if (c === ']') depth--;
      i++;
    }

    if (i === start || depth !== 0 || quoted) throw new InvalidFilter(`expected an attribute at ${start}`);
    const attribute = normalize(filter.slice(start, i));
    word('eq');
    skipSpace();

    if (filter[i] !== '"') throw new InvalidFilter(`expected a quoted value at ${i}`);
    let value = '';

    for (i++; ; i++) {
      if (i >= filter.length) throw new InvalidFilter('unterminated value');

      if (filter[i] === '\\') { i++; value += filter[i] ?? ''; continue; }

      if (filter[i] === '"') { i++; break; }

      value += filter[i];
    }

    clauses.push({ attribute, value });
    skipSpace();

    if (i >= filter.length) return clauses;
    word('and');
  }
}
