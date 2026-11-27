// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Schema, Data } from 'effect';
import i18next from 'i18next';
import { expect, it } from 'vitest';
import english from '../../i18n/en.json';
import { startHost, undoAgent, type HostConfig, type Notice } from './host.pure';
import { emptyUndo, observeStep } from './undo.pure';
import { agentUndo, panelOf, type Appliers } from '../root/agentHost';
import { observeScreen, SCREENS, withAgentHost } from '../root/agentHostState';
import { rootAt } from '../root/acceptance.steps';
import { type Model as Root } from '../root/model';
import { fixtureModel } from '../../sidebar/page/agentFixture';
import { init as headerInit } from '../../header/native/model';
import { Message as HeaderMessage } from '../../header/native/message';
import { update as headerUpdate } from '../../header/native/update';

type Ui = { rows: string[] };

type Msg = Data.TaggedEnum<{ 'Restore': { rows: string[] } }>;

const Msg = Data.taggedEnum<Msg>();

const surface = { screen: 'notice', exposures: {}, view: (model: Ui) => model };

const config: HostConfig<Ui, Msg, Ui> = {
  surface, record: { screen: 'notice', scrubModel: model => model, scrubMessage: message => message, personTags: new Set() },
  tour: { surface, personSteps: {}, typing: {}, step: model => model },
  ui: model => model,
  restore: (_model, patch) => {
    const rows = patch.rows ?? [];

    return Msg.Restore({ rows: [...rows] });
  },
  scope: () => 'one',
};

const noticeFor = (local: number, barriers: number) => {
  let state = emptyUndo<Ui>();
  let model: Ui = { rows: [] };

  for (let index = 0; index < local + barriers; index++) {
    const after = index < local ? { rows: [...model.rows, `row-${index}`] } : model;
    state = observeStep(state, { index, origin: 'agent', tag: 'AgentStep', before: model, after, effects: index < local ? [] : ['Save'] });
    model = after;
  }

  const notice = undoAgent(config, { ...startHost(config, model), undo: state }, model).host.notice;

  if (!notice) throw new Error('Undo must produce a notice');

  return notice;
};

const translator = i18next.createInstance();

await translator.init({ lng: 'en', fallbackLng: false, resources: { en: { app: english } }, defaultNS: 'app', interpolation: { escapeValue: false } });

const text = (notice: Notice) => translator.t(notice.key, notice.values);

it('N1 kept barriers name the number of saved steps that stay in English', () => {
  for (const local of [0, 1, 3]) for (const kept of [1, 2]) {
    const notice = noticeFor(local, kept);
    expect(notice.values).toEqual({ count: local, kept });
    expect(text(notice)).toMatch(new RegExp(`saved steps stay saved: ${kept}\\.`));
    expect(text(notice)).not.toContain('{{');
  }
});

it('N2 no kept barriers omit saved steps and an empty undo says agentNothing', () => {
  for (const count of [1, 3]) {
    const notice = noticeFor(count, 0);
    expect(text(notice)).toContain(String(count));
    expect(text(notice)).not.toMatch(/saved/i);
  }

  expect(noticeFor(0, 0).key).toBe('agentSurface.undo.agentNothing');
});

it('N3 every English agentUndone variant covers all screens without naming the sidebar', () => {
  const variants = Object.entries(english.agentSurface.undo).filter(([key]) => key.startsWith('agentUndone'));
  expect(variants.length).toBeGreaterThan(0);

  for (const [key, value] of variants) for (const screen of SCREENS) expect(value, key).not.toMatch(new RegExp(`\\b${screen}\\b`, 'i'));
});

it('N4 a person or agent step on screen B clears screen A notice but a system reply preserves it', () => {
  const sidebar = fixtureModel();
  const header = headerInit({ generation: 1, lifetime: 1, locale: 'en', viewer: { subject: 'user-ada', isAdmin: false }, timer: null, icon: null, actions: null });

  const initial: Root = { ...rootAt('/s/one'), agentSurface: true,
    session: { branch: 1, reporter: 1, subject: 'user-ada', isAdmin: false },
    sidebar: { lifetime: 1, model: sidebar }, header: { lifetime: 1, model: header } };

  const root = withAgentHost(initial, { model: initial }).model;
  const unreachable = () => { throw new Error('Empty undo must not request a restore'); };

  const apply: Appliers = { sidebar: unreachable, header: unreachable, settings: unreachable };
  const noticed = withAgentHost(root, agentUndo(root, 1, false, false, apply)).model;
  expect(panelOf(noticed)?.notice?.key).toBe('agentSurface.undo.nothing');
  const reply = HeaderMessage.GotConnectivity({ state: 'online', running: false, locals: [], dirty: 0, refused: 0 });
  const replied = observeScreen(noticed, 'header', reply, header, headerUpdate(header, reply).model, 'page');
  expect(panelOf(replied)?.notice).toEqual(panelOf(noticed)?.notice);
  const message = HeaderMessage.BellClosed({ restoreFocus: false });

  for (const sender of ['page', 'agent'] as const) {
    const stepped = observeScreen(noticed, 'header', message, header, headerUpdate(header, message).model, sender);
    expect(panelOf(stepped)?.notice, sender).toBeNull();
  }
});

it('N5 machine translations have their language plural forms and kept placeholders', () => {
  const output = execFileSync(process.execPath, ['--import', 'tsx', 'scripts/translate-i18n.ts', '--dry-run', '--bundle', 'web/src/app/i18n/en.json'], { encoding: 'utf8' });
  const languages = /^1 English bundles, languages ([a-z ]+) \(dry run\)$/m.exec(output)?.[1]?.split(' ');

  if (!languages?.length) throw new Error('Translation dry run must list its target languages for the app bundle');
  const bundleSchema = Schema.Struct({ agentSurface: Schema.Struct({ undo: Schema.Record(Schema.String, Schema.String) }) });

  const families = [...new Set(Object.keys(english.agentSurface.undo).filter(key => key.startsWith('agentUndone'))
    .map(key => key.replace(/_(zero|one|two|few|many|other)$/, '')))];

  for (const language of languages) {
    const bundle = Schema.decodeUnknownSync(bundleSchema)(JSON.parse(readFileSync(`web/src/app/i18n/${language}.json`, 'utf8')));
    const notices = bundle.agentSurface.undo;

    for (const family of families) for (const category of new Intl.PluralRules(language).resolvedOptions().pluralCategories) {
      expect(notices, `${language}:${family}_${category}`).toHaveProperty(`${family}_${category}`, expect.stringMatching(/\S/));
    }

    expect(notices, `${language}:agentNothing`).toHaveProperty('agentNothing', expect.stringMatching(/\S/));

    for (const [key, value] of Object.entries(notices)) {
      if (key.startsWith('agentUndoneKept_')) expect(value, `${language}:${key}`).toContain('{{kept}}');
    }
  }
});
