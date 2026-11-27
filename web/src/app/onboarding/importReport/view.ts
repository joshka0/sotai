import { type Html, type HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import { Message } from './message';
import { type Model } from './model';

export const view = (model: Model, h: HtmlBuilder<Message>): Html => {
  const t = i18next.getFixedT(model.locale, 'app');
  const job = model.state._tag === 'Loaded' || model.state._tag === 'RefreshFailed' ? model.state.job : undefined;
  const alert = model.state._tag === 'Failed' || model.state._tag === 'RefreshFailed' ? model.state.text : undefined;
  const report = job?.report;
  const terminal = job?.status === 'done' || job?.status === 'error';
  const jobError = job?.status === 'error' && job.error ? job.error : undefined;
  const warnings = job?.warnings ?? [];
  const destination = job?.targetSpace ? `/s/${job.targetSpace}` : '/';

  return h.main([h.Class('mx-auto max-w-2xl space-y-6 p-6 text-foreground')], [
    h.h1([h.Class('text-2xl font-semibold')], [t('onboarding.report.title')]),
    alert !== undefined ? h.p([h.Role('alert'), h.Class('text-danger')], [alert]) : null,
    !report && alert === undefined && !terminal ? h.p([h.Role('status')], [t('onboarding.working')]) : null,
    jobError ? h.p([h.Role('alert'), h.Class('text-danger')], [t('importReport.error', { error: jobError })]) : null,
    !report && terminal && !jobError ? h.p([h.Role('alert'), h.Class('text-danger')], [t('errors.status.unknown')]) : null,
    report ? h.dl([h.Class('flex flex-wrap gap-6')], (['imported', 'skipped', 'failed'] as const).map(key =>
      h.div([h.Key(key)], [
        h.dt([], [t(`onboarding.report.${key}`)]),
        h.dd([h.DataAttribute('testid', `import-${key}-count`), h.Class('text-2xl')], [String(report[key].length)]),
      ]))) : null,
    report ? h.ul([h.DataAttribute('testid', 'import-pages'), h.Class('space-y-2')], report.imported.map((page, index) =>
      h.li([h.Key(`${page.id}:${index}`)], [h.a([h.Class('text-accent underline'), h.Href(page.url), h.OnClick(Message.RequestedNavigation({ url: page.url }))], [page.title])]))) : null,
    report && report.failed.length > 0 ? h.h2([h.Class('font-semibold')], [t('importReport.failed')]) : null,
    report ? h.ul([h.DataAttribute('testid', 'import-failures'), h.Class('space-y-2')], report.failed.map((page, index) =>
      h.li([h.Key(String(index))], [`${page.title}: ${page.reason}`]))) : null,
    report && report.skipped.length > 0 ? h.h2([h.Class('font-semibold')], [t('importReport.skipped')]) : null,
    report ? h.ul([h.DataAttribute('testid', 'import-skipped'), h.Class('space-y-2')], report.skipped.map((page, index) =>
      h.li([h.Key(String(index))], [`${page.title}: ${page.reason}`]))) : null,
    report && warnings.length > 0 ? h.h2([h.Class('font-semibold')], [t('importReport.warnings')]) : null,
    report && warnings.length > 0 ? h.ul([h.DataAttribute('testid', 'import-warnings'), h.Class('space-y-2')], warnings.map((warning, index) =>
      h.li([h.Key(String(index))], [warning]))) : null,
    h.a([
      h.Class('text-accent underline'),
      h.Href(destination),
      h.OnClick(Message.RequestedNavigation({ url: destination })),
    ], [t('onboarding.report.back')]),
  ]);
};
