// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { importReasonCodeSchema, importReportSchema } from '@shared/contracts';
import { makeImportJobFixture, startImportReport } from './acceptance.steps';
import { jsonResponse } from '../../fk/network.steps';

const runtimes: ReturnType<typeof startImportReport>[] = [];

afterEach(() => { for (const runtime of runtimes.splice(0)) runtime.dispose(); vi.unstubAllGlobals(); });

test.each(importReasonCodeSchema.options)('shared reason code %s reaches both skipped and failed rows through the shipped decoder', async reasonCode => {
  const report = { imported: [], skipped: [{ title: 'Skipped input', reason: 'Reason from server', reasonCode }],
    failed: [{ title: 'Failed input', reason: 'Failure from server', reasonCode }], counts: { imported: 0, skipped: 1, failed: 1, attachments: 2, bytes: 24 } };

  expect(importReportSchema.safeParse(report).success).toBe(true);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(makeImportJobFixture({ sourceKind: 'markdown', report }))));
  runtimes.push(startImportReport());
  expect((await screen.findByTestId('import-skipped')).textContent).toContain('Skipped input: Reason from server');
  expect(screen.getByTestId('import-failures').textContent).toContain('Failed input: Failure from server');
  expect(screen.getByTestId('import-skipped-count').textContent).toBe('1'); expect(screen.getByTestId('import-failed-count').textContent).toBe('1');
  expect(screen.queryByRole('alert')).toBeNull();
});

for (const kind of ['skipped', 'failed'] as const) for (const reasonCode of [undefined, 'not-a-shared-code']) test(`${kind} with ${String(reasonCode)} reason code is rejected independently of its valid reason text`, async () => {
  const report = { imported: [], skipped: [], failed: [], [kind]: [{ title: 'Input', reason: 'Valid text', ...(reasonCode === undefined ? {} : { reasonCode }) }],
    counts: { imported: 0, skipped: kind === 'skipped' ? 1 : 0, failed: kind === 'failed' ? 1 : 0, attachments: 0, bytes: 0 } };

  expect(importReportSchema.safeParse(report).success).toBe(false);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ...makeImportJobFixture(), report })));
  runtimes.push(startImportReport()); await screen.findByRole('alert');
  expect(screen.queryByTestId('import-pages')).toBeNull(); expect(screen.queryByText('Input: Valid text')).toBeNull();
});
