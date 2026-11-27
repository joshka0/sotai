// Converts values between the contract encoding (authz/EVALUATOR-CONTRACT.md)
// and the encoding of the compiled Bend module.
//
// Contract: Nat is a number, List is an array, a constructor is
// { $: "Name", ...fields }. Compiled Bend (2.0.39): Nat is a number, List is a
// chain of Con/Nil cells, and every constructor keeps its bare name, such as
// "Read". Bend does not qualify names, so a name is checked against the
// constructors that authz/kernel/types.bend declares: an unknown name fails.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Value = number | boolean | string | Value[] | { $: string; [field: string]: Value };

// Constructors of the Base library that the kernel uses.
const BASE_TAGS = ['None', 'Some'];

// Every constructor that `type` blocks of authz/kernel/types.bend declare.
function declaredConstructors(): Set<string> {
  const source = readFileSync(join(import.meta.dirname, '../../authz/kernel/types.bend'), 'utf8');
  const names = new Set(BASE_TAGS);
  let inType = false;

  for (const line of source.split('\n')) {
    if (/^type \w+/.test(line)) inType = true;
    else if (/^\S/.test(line)) inType = false;
    const ctor = inType ? /^ {2}([A-Z]\w*)\{/.exec(line) : null;

    if (ctor) names.add(ctor[1]);
  }

  if (names.size <= BASE_TAGS.length) throw new Error('found no constructor in authz/kernel/types.bend');

  return names;
}

export const CONSTRUCTORS = declaredConstructors();

function known(tag: string): string {
  if (!CONSTRUCTORS.has(tag)) throw new Error(`unexpected constructor ${tag}`);

  return tag;
}

export function toBend(value: Value): unknown {
  if (Array.isArray(value)) {
    let list: unknown = { $: 'Nil' };

    for (let i = value.length - 1; i >= 0; i--) list = { $: 'Con', head: toBend(value[i]), tail: list };

    return list;
  }

  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = { $: known(value.$) };

    for (const [key, field] of Object.entries(value)) if (key !== '$') out[key] = toBend(field);

    return out;
  }

  return value;
}

export function fromBend(value: unknown): Value {
  if (typeof value === 'bigint') {
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`Nat ${value} is not a safe integer`);

    return Number(value);
  }

  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') return value;

  if (value !== null && typeof value === 'object' && '$' in value) {
    const tagged = value as { $: string; [field: string]: unknown };

    if (tagged.$ === 'Nil' || tagged.$ === 'Con') {
      const items: Value[] = [];
      let cell = tagged;

      while (cell.$ === 'Con') {
        items.push(fromBend(cell.head));
        cell = cell.tail as typeof tagged;
      }

      return items;
    }

    const out: { $: string; [field: string]: Value } = { $: known(tagged.$) };

    for (const [key, field] of Object.entries(tagged)) if (key !== '$') out[key] = fromBend(field);

    return out;
  }

  throw new Error(`cannot encode ${String(value)}`);
}

// A stable text form: object keys sorted, so equal values print equally.
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v !== null && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort((a, b) => (a === '$' ? -1 : b === '$' ? 1 : a < b ? -1 : a > b ? 1 : 0)).map((k) => [k, v[k]]))
      : v,
  );
}
