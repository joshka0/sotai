/**
 * "The sidebar tree changed" live signal (02.10.2026), the coalescer alone: no PG, no
 * sockets, fake timers. A dense burst is one flush after the quiet window, a burst that
 * never goes quiet still shows progress only a few times, and the last change of a
 * burst is never held back more than the busy quiet window. The sources and delivery
 * of the signal are in treeSignal.test.ts and treeSignalDelivery.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COALESCER_DEFAULTS, createCoalescer, type CoalescerOptions } from './treeSignal.js';

/** Small deterministic generator, so that the "ten busy minutes" below are the same ten minutes on every run. */
function mulberry32(seed: number): () => number {
  let a = seed;

  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('createCoalescer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  /** Feeds `noteTimes` (ms from zero, ascending) to a coalescer built from `options` and returns when it flushed (ms from zero). */
  function simulate(noteTimes: number[], options: Partial<CoalescerOptions> = {}, tailMs = 60_000): number[] {
    const flushed: number[] = [];
    const started = Date.now();
    const coalescer = createCoalescer({ ...COALESCER_DEFAULTS, ...options, onFlush: () => flushed.push(Date.now() - started) });
    let at = 0;

    for (const t of noteTimes) {
      vi.advanceTimersByTime(t - at);
      at = t;
      coalescer.note('space-a');
    }

    vi.advanceTimersByTime(tailMs);

    return flushed;
  }

  const every = (gapMs: number, count: number, from = 0): number[] => Array.from({ length: count }, (_v, i) => from + i * gapMs);
  const D = COALESCER_DEFAULTS;

  it('turns a dense burst of notes for one key into a single flush after the quiet window', () => {
    const flushed = simulate(every(10, 200)); // a git pull: 200 rows in two seconds
    expect(flushed).toEqual([1990 + D.quietMs]);
  });

  it('a lone change after a calm spell is flushed one quiet window after it', () => {
    expect(simulate([5000])).toEqual([5000 + D.quietMs]);
    expect(simulate([0, 60_000, 120_000]).map((t, i) => t - [0, 60_000, 120_000][i])).toEqual([D.quietMs, D.quietMs, D.quietMs]);
  });

  it('a burst that never goes quiet still shows progress, but only a few times (150 pages in a minute)', () => {
    const flushed = simulate(every(400, 150));
    expect(flushed.length).toBeGreaterThanOrEqual(4);
    expect(flushed.length).toBeLessThanOrEqual(10);
    expect(flushed[0]).toBeLessThanOrEqual(D.maxWaitMs);
  });

  it('a slow import — a page every second for 200 s — is a few dozen flushes at most, not 200', () => {
    const flushed = simulate(every(1000, 200));
    expect(flushed.length).toBeGreaterThanOrEqual(10);
    expect(flushed.length).toBeLessThanOrEqual(30);
  });

  it('THE LAST CHANGE OF A BURST is never held back more than the busy quiet window, however long and busy the run before it was', () => {
    const rnd = mulberry32(20261002);
    const notes: number[] = [];
    let t = 0;

    while (t < 600_000) {
      // ten minutes of mixed activity: bursts of 1..80 notes at 5..1500 ms spacing, separated by pauses of 0.3..20 s
      const burst = 1 + Math.floor(rnd() * 80);
      const spacing = [50, 200, 600, 1000, 1500][Math.floor(rnd() * 5)];

      for (let i = 0; i < burst; i++) {
        notes.push(Math.round(t));
        t += 5 + rnd() * spacing;
      }

      t += 300 + rnd() * 20_000;
    }

    const flushed = simulate(notes);
    let checked = 0;
    notes.forEach((at, i) => {
      const nextGap = (notes[i + 1] ?? Number.POSITIVE_INFINITY) - at;

      if (nextGap <= D.busyQuietMs + 10) return; // not the last of its burst: a later note answers for it
      checked++;
      const answered = flushed.find((f) => f >= at);
      expect(answered, `note at ${at} ms was never flushed`).toBeDefined();
      expect(answered! - at, `the last note of a burst at ${at} ms waited ${answered! - at} ms`).toBeLessThanOrEqual(D.busyQuietMs + 5);
    });
    expect(checked).toBeGreaterThan(30);
    // And all that did not cost a flush per note.
    expect(flushed.length).toBeLessThan(notes.length / 4);
  });

  it('a single change right after eight busy minutes is flushed within the busy quiet window (a rename must not wait for a poll)', () => {
    const busy = every(500, 960); // eight minutes, a note every half second
    const rename = busy[busy.length - 1] + 1500; // one more change, 1.5 s after the last note of the run
    const flushed = simulate([...busy, rename]);
    const answered = flushed.find((f) => f >= rename)!;
    expect(answered - rename).toBeLessThanOrEqual(D.busyQuietMs + 5);
  });

  it('a person changing something every few seconds sees every change within the busy quiet window', () => {
    const notes = every(3000, 20);
    const flushed = simulate(notes);
    notes.forEach((at) => {
      const answered = flushed.find((f) => f >= at)!;
      expect(answered - at).toBeLessThanOrEqual(D.busyQuietMs + 5);
    });
  });

  it('the first change of a run is flushed one quiet window after it, the changes that follow within the busy quiet window', () => {
    const flushed = simulate([0, 800, 1600]);
    expect(flushed[0]).toBe(D.quietMs);
    expect(flushed[flushed.length - 1] - 1600).toBeLessThanOrEqual(D.busyQuietMs + 5);
  });

  it('keeps keys apart: a busy space does not delay or swallow another space', () => {
    const flushed: string[] = [];
    const coalescer = createCoalescer({ ...D, quietMs: 100, onFlush: (key) => flushed.push(key) });
    coalescer.note('a');
    vi.advanceTimersByTime(50);
    coalescer.note('b');
    vi.advanceTimersByTime(50);
    expect(flushed).toEqual(['a']);
    vi.advanceTimersByTime(50);
    expect(flushed).toEqual(['a', 'b']);
  });

  it('cancelAll drops pending flushes (shutdown)', () => {
    const flushed: string[] = [];
    const coalescer = createCoalescer({ ...D, onFlush: (key) => flushed.push(key) });
    coalescer.note('a');
    coalescer.cancelAll();
    vi.advanceTimersByTime(5000);
    expect(flushed).toEqual([]);
  });
});
