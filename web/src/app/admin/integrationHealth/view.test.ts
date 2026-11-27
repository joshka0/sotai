// @vitest-environment jsdom
// ADR 0042 (H16, H17): the Integration checks section of the admin Access page.
import type { HtmlBuilder } from 'foldkit/html';
import { expect as sceneExpect, given, role, scene, selector } from 'foldkit/scene';
import i18next from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import '../../i18n/register';
import { text, useEnglish } from '../../sidebar/page/dialogs.steps';
import { Message, type Check, type Model } from './model';
import { init, update } from './update';
import { integrationChecksView } from './view';

beforeAll(useEnglish);

const t = (key: string, values?: Record<string, unknown>) => String(i18next.getFixedT('en', 'app')(key, values));

const sceneOf = { update, view: (model: Model, h: HtmlBuilder<Message>) => integrationChecksView(model, t, h) };

const FAILING: Check = {
  kind: 'graph-domains', label: 'Microsoft Graph domain read', permission: 'Domain.Read.All', state: 'failing', checkedAt: '2026-11-10T09:00:00.000Z',
  reason: 'Graph refused GET /domains (403): the app registration lacks the application permission Domain.Read.All.',
  fix: 'Grant admin consent for Domain.Read.All on the app registration.',
};

const loaded = (checks: Check[], emailSharing = true) => update(init('en').model, Message.Loaded({ health: { checks, emailSharing } })).model;

describe('ADR 0042 the Integration checks section', () => {
  it('reads the route once when it opens', () => {
    expect(init('en').commands?.map(command => command.name)).toEqual(['LoadIntegrationHealth']);
  });

  it('shows a failing check with its state, label, permission, reason and fix (H17)', () => {
    scene(sceneOf, given(loaded([FAILING], false)),
      sceneExpect(role('heading', { name: text('integrationHealth.title') })).toExist(),
      sceneExpect(selector('[data-integration-checks]')).toContainText('Failing'),
      sceneExpect(selector('[data-integration-checks]')).toContainText('Microsoft Graph domain read'),
      sceneExpect(selector('[data-integration-checks]')).toContainText('Domain.Read.All'),
      sceneExpect(selector('[data-integration-checks]')).toContainText(FAILING.reason!),
      sceneExpect(selector('[data-integration-checks]')).toContainText(`Fix: ${FAILING.fix}`));
  });

  it('draws no section without configured checks, while loading, or when the read fails (H16)', () => {
    for (const model of [loaded([]), init('en').model, update(init('en').model, Message.Failed()).model])
      scene(sceneOf, given(model), sceneExpect(role('heading', { name: text('integrationHealth.title') })).not.toExist());
  });
});
