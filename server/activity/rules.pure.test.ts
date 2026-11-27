/**
 * Audit retention cutoff (admin Activity failure list R01): a row is kept for 365 days of real elapsed time, in
 * UTC milliseconds, whatever the server's time zone. Expected values are written as UTC calendar dates so they do
 * not come from the code under test.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { auditRetentionCutoff } from './rules.pure.js';

const originalTz = process.env.TZ;

afterEach(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

// 365 elapsed days is one calendar year only when no leap day lies between: the leap rows show the difference.
const cases: Array<{ name: string; now: number; cutoff: number }> = [
  { name: 'an ordinary year', now: Date.UTC(2026, 10, 9, 14, 30, 15, 123), cutoff: Date.UTC(2025, 10, 9, 14, 30, 15, 123) },
  { name: 'one leap day back (2024-03-01 reaches 2023-03-02, not 2023-03-01)', now: Date.UTC(2024, 2, 1), cutoff: Date.UTC(2023, 2, 2) },
  { name: 'the day after a leap day, one year on (2025-03-01 reaches 2024-03-01)', now: Date.UTC(2025, 2, 1), cutoff: Date.UTC(2024, 2, 1) },
  { name: 'the end of a leap year (2024-12-31 reaches 2024-01-01)', now: Date.UTC(2024, 11, 31), cutoff: Date.UTC(2024, 0, 1) },
  { name: 'a leap day as now (2024-02-29 reaches 2023-03-01)', now: Date.UTC(2024, 1, 29, 12), cutoff: Date.UTC(2023, 2, 1, 12) },
  { name: 'a US daylight-saving start (2026-03-08)', now: Date.UTC(2026, 2, 8, 12), cutoff: Date.UTC(2025, 2, 8, 12) },
  { name: 'a European daylight-saving end (2026-10-25)', now: Date.UTC(2026, 9, 25, 1), cutoff: Date.UTC(2025, 9, 25, 1) },
];

const zones = ['UTC', 'America/New_York', 'Europe/Kyiv', 'Australia/Lord_Howe', 'Pacific/Auckland'];

describe('R01: auditRetentionCutoff', () => {
  for (const zone of zones) {
    for (const c of cases) {
      it(`R01: cuts at exactly 365 elapsed days across ${c.name} with the server in ${zone}`, () => {
        process.env.TZ = zone;
        expect(auditRetentionCutoff(c.now)).toBe(c.cutoff);
      });
    }
  }

  it('R01: moves by one millisecond when now moves by one millisecond', () => {
    const now = Date.UTC(2026, 10, 9, 14, 30);
    expect(auditRetentionCutoff(now + 1) - auditRetentionCutoff(now)).toBe(1);
    expect(auditRetentionCutoff(now - 1) - auditRetentionCutoff(now)).toBe(-1);
  });
});
