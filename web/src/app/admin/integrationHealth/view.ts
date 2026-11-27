import type { Html, HtmlBuilder } from 'foldkit/html';
import { formatDateTime } from '../../formatDate';
import type { Check, Model } from './model';

type T = (key: string, values?: Record<string, unknown>) => string;

const STATE_CLASS: Record<Check['state'], string> = {
  ok: 'bg-success-muted text-success',
  failing: 'bg-danger-muted text-danger',
  unknown: 'bg-warning-muted text-warning',
};

const checkRow = <M>(h: HtmlBuilder<M>, t: T, locale: string, check: Check): Html => h.li([h.Key(check.label), h.Class('flex flex-col gap-1 py-1')], [
  h.span([h.Class('flex flex-wrap items-center gap-2')], [
    h.span([h.Class(`rounded px-1.5 text-small font-semibold ${STATE_CLASS[check.state]}`)], [t(`integrationHealth.state.${check.state}`)]),
    h.span([h.Class('font-medium')], [check.label]),
    h.span([h.Class('text-small text-muted')], [check.checkedAt
      ? `${check.permission} · ${t('integrationHealth.checkedAt', { when: formatDateTime(check.checkedAt, locale) })}` : check.permission]),
  ]),
  check.reason ? h.span([], [check.reason]) : null,
  check.fix ? h.span([], [h.strong([], [t('integrationHealth.fix')]), ' ', check.fix]) : null,
]);

/**
 * Integration checks beside the Entra sync on the admin Access page. Draws nothing while the answer loads, when it
 * fails, and when no integration is configured (an empty list).
 */
export const integrationChecksView = <M>(model: Model, t: T, h: HtmlBuilder<M>): Html => {
  if (model.health._tag !== 'Ready' || model.health.health.checks.length === 0) return h.div([h.DataAttribute('integration-checks', 'none')], []);
  const checks = model.health.health.checks;
  const failing = checks.some(check => check.state === 'failing');

  return h.section([
    h.AriaLabelledBy('integration-health-title'), h.DataAttribute('integration-checks', ''),
    h.Class(`mb-4 flex flex-col gap-1 rounded-lg border p-4 ${failing ? 'border-danger' : 'border-border'}`),
  ], [
    h.h2([h.Id('integration-health-title'), h.Class('text-body font-semibold')], [t('integrationHealth.title')]),
    h.ul([h.Class('m-0 list-none p-0')], checks.map(check => checkRow(h, t, model.locale, check))),
  ]);
};

/** The sharing dialog's line for an instance admin while email resolution cannot work. */
export const emailSharingHint = <M>(h: HtmlBuilder<M>, t: T): Html =>
  h.p([h.Role('status'), h.Class('rounded bg-warning-muted p-2 text-small text-warning')], [t('integrationHealth.emailSharingHint')]);
