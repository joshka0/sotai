// Case generators for the formula-order differential gate.
//
// A case is a table: columns in table order, each with an id, a dependency list
// in the caller's order, an own error, and the outcome that evaluating its
// expression gives. Every case stays inside the valid input of
// formula-order/INTENT.md: ids are unique, a dependency list has no duplicates
// and names listed columns only, a column may list itself, and an own error is
// #ERROR, #REF or #UNSUPPORTED.

export type Own = '#ERROR' | '#REF' | '#UNSUPPORTED' | null;

export type Outcome = number | '#ERROR' | '#UNSUPPORTED' | '#BUDGET';

export interface CaseColumn {
  id: number;
  deps: number[];
  own: Own;
  outcome: Outcome;
}

export interface Case {
  kind: string;
  columns: CaseColumn[];
}

export const OWN: Own[] = [null, '#ERROR', '#REF', '#UNSUPPORTED'];

export const OUTCOMES = (id: number): Outcome[] => [100 + id, '#ERROR', '#UNSUPPORTED', '#BUDGET'];

export type Rng = () => number;

// mulberry32: a small seeded generator, so the printed seed replays a run.
export function rng(seed: number): Rng {
  let a = seed >>> 0;

  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const below = (r: Rng, n: number): number => Math.floor(r() * n);

function shuffle<T>(r: Rng, xs: readonly T[]): T[] {
  const out = [...xs];

  for (let i = out.length - 1; i > 0; i--) {
    const j = below(r, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }

  return out;
}

function permutations<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [[...xs]];

  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]));
}

function product<T>(lists: readonly (readonly T[])[]): T[][] {
  return lists.reduce<T[][]>((acc, list) => acc.flatMap((prefix) => list.map((x) => [...prefix, x])), [[]]);
}

// Labels 0..n-1 name the vertices of a graph. A shape fixes everything else.
interface Shape {
  deps: number[][]; // by label, in the caller's order
  order: number[]; // table order, as labels
  idOf: number[]; // label to column id
  own: Own[]; // by label
  outcome: Outcome[]; // by label
}

function build(kind: string, s: Shape): Case {
  return {
    kind,
    columns: s.order.map((label) => ({
      id: s.idOf[label],
      deps: s.deps[label].map((dep) => s.idOf[dep]),
      own: s.own[label],
      outcome: s.outcome[label],
    })),
  };
}

const identity = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

// Edge i->j is bit i*n+j of the mask: column i reads column j.
function graph(n: number, mask: number): number[][] {
  return identity(n).map((i) => identity(n).filter((j) => (mask >> (i * n + j)) & 1));
}

const randomOwn = (r: Rng): Own => (r() < 0.4 ? null : OWN[1 + below(r, 3)]);

const randomOutcome = (r: Rng, id: number): Outcome => (r() < 0.55 ? 100 + id : OUTCOMES(id)[1 + below(r, 3)]);

function sampled(kind: string, r: Rng, deps: number[][], idOf: number[], own?: Own[]): Case {
  const n = deps.length;

  return build(kind, {
    deps: deps.map((d) => shuffle(r, d)),
    order: shuffle(r, identity(n)),
    idOf,
    own: own ?? identity(n).map(() => randomOwn(r)),
    outcome: identity(n).map((label) => randomOutcome(r, idOf[label])),
  });
}

// Ids are not always 0..n-1: some cases draw distinct ids from a wider range.
function randomIds(r: Rng, n: number, spread: boolean): number[] {
  return spread ? shuffle(r, identity(3 * n + 1)).slice(0, n) : identity(n);
}

export interface Profile {
  seed: number;
  /** Samples per graph on 4 columns. */
  samples4: number;
  /** Samples per (graph, own errors) on 3 columns. */
  samples3: number;
  /** Random graphs of 5 to 40 columns, per kind. */
  randomEach: number;
}

export const KINDS = [
  'full-product-0-to-2',
  'all-graphs-3-own-errors',
  'all-graphs-4-sampled',
  'recorded',
  'random-sparse-5-to-40',
  'random-dense-5-to-40',
  'random-dag-back-edges-5-to-40',
] as const;

// Every graph on 0 to 2 columns with every own error, every outcome, every
// table order and every dependency order.
function* fullProduct(): Generator<Case> {
  for (let n = 0; n <= 2; n++) {
    for (let mask = 0; mask < 2 ** (n * n); mask++) {
      const sets = graph(n, mask);
      const depOrders = product(sets.map(permutations));
      const orders = permutations(identity(n));

      for (const own of product(identity(n).map(() => OWN)))
        for (const outcome of product(identity(n).map((id) => OUTCOMES(id))))
          for (const order of orders)
            for (const deps of depOrders) yield build(KINDS[0], { deps, order, idOf: identity(n), own, outcome });
    }
  }
}

// Every graph on 3 columns with every combination of own errors.
function* graphs3(r: Rng, samples: number): Generator<Case> {
  for (let mask = 0; mask < 2 ** 9; mask++)
    for (const own of product(identity(3).map(() => OWN)))
      for (let s = 0; s < samples; s++) yield sampled(KINDS[1], r, graph(3, mask), randomIds(r, 3, s % 2 === 1), own);
}

// Every graph on 4 columns, with own errors, outcomes and orders sampled.
function* graphs4(r: Rng, samples: number): Generator<Case> {
  for (let mask = 0; mask < 2 ** 16; mask++)
    for (let s = 0; s < samples; s++) yield sampled(KINDS[2], r, graph(4, mask), randomIds(r, 4, s % 2 === 1));
}

// The recorded defect: a->b, a->c, b->a, c->b, with c own #REF. Every column is on a loop.
export function recorded(): Case {
  return {
    kind: KINDS[3],
    columns: [
      { id: 0, deps: [1, 2], own: null, outcome: 100 },
      { id: 1, deps: [0], own: null, outcome: 101 },
      { id: 2, deps: [1], own: '#REF', outcome: 102 },
    ],
  };
}

function randomGraph(r: Rng, kind: (typeof KINDS)[number], n: number): number[][] {
  const deps: number[][] = identity(n).map(() => []);

  const edge = (from: number, to: number) => {
    if (!deps[from].includes(to)) deps[from].push(to);
  };

  if (kind === 'random-dag-back-edges-5-to-40') {
    // A DAG over a random order, then a few edges against that order, so most columns are off every loop.
    const rank = shuffle(r, identity(n));

    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (r() < 2.5 / n) edge(rank[i], rank[j]);

    for (let k = 1 + below(r, 3); k > 0; k--) {
      const a = below(r, n);
      const b = below(r, n);

      if (rank.indexOf(a) <= rank.indexOf(b)) edge(a, b);
    }

    if (r() < 0.3) edge(below(r, n), below(r, n));

    return deps;
  }

  const p = kind === 'random-sparse-5-to-40' ? (1 + 1.5 * r()) / n : 0.15 + 0.5 * r();

  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (r() < p) edge(i, j);

  return deps;
}

function* randomGraphs(r: Rng, kind: (typeof KINDS)[number], count: number): Generator<Case> {
  for (let k = 0; k < count; k++) {
    const n = 5 + below(r, 36);
    yield sampled(kind, r, randomGraph(r, kind, n), randomIds(r, n, true));
  }
}

export function* cases(p: Profile): Generator<Case> {
  yield* fullProduct();
  yield* graphs3(rng(p.seed ^ 0x3333), p.samples3);
  yield* graphs4(rng(p.seed ^ 0x4444), p.samples4);
  yield recorded();

  for (const [i, kind] of KINDS.slice(4).entries()) yield* randomGraphs(rng(p.seed ^ (0x5550 + i)), kind, p.randomEach);
}
