import * as Tabs from '@foldkit/ui/tabs';
import { AppearanceState as AppearanceStateConstructor } from './model';
import { SpacesState as SpacesStateConstructor } from './model';
import { Predicate, Schema } from 'effect';
// Gate tests for the settings page on the agent surface (`agentSettings`), written from the failure list
// (/share/effect-folio/malleable/failure-list-m6.md, ST1–ST7) and the doc comments, not from the implementation.
// Every step goes through the settings page's real `update`.
import { describe, expect, it } from 'vitest';
import { observe, pressUndo, rejectStage, startHost, type AgentHost, type HostConfig } from '../../fk/agentSurface/host.pure';
import { admit, toolList } from '../../fk/agentSurface/surface.pure';
import { checkPlan } from '../../fk/agentSurface/tour.pure';
import { TAB_KEYS, type SettingsTab } from '../appearanceLogic';
import { settingsHostConfig, type SettingsUi } from './agentSettings';
import { Message } from './message';
import { type FileInfo, type Model, type Role } from './model';
import { valueOf } from './rules';
import { init, update } from './update';

const SpacesStateVariants = SpacesStateConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const AppearanceStateVariants = AppearanceStateConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const file = (name: FileInfo['file'], content: string): FileInfo =>
  ({ file: name, path: `.folio/${name}`, exists: true, etag: 'etag-1', content, source: 'sotai', warnings: [] });

const SITE = '{"v":1,"title":"Acme Docs","tagline":"Notes for the team"}';

const page = (role: Role | null = 'admin'): Model => {
  let model = init({ space: 'one', locale: 'en', role, dialogId: 'settings-dialog', tabsId: 'settings-tabs' }).model;
  model = update(model, Message.GotSpaces({ spaces: SpacesStateVariants.Ready.make({ info: { name: 'One', role } }) })).model;

  return update(model, Message.GotAppearance({ appearance: AppearanceStateVariants.Ready.make({ data: {
    files: [file('site.json', SITE), file('site.css', 'body { color: black; }'), file('export.css', ''), file('pdf-header.html', ''), file('pdf-footer.html', '')],
    assets: [{ name: 'logo.png', size: 10, url: null }], isPublic: false,
  } }) })).model;
};

type Host = AgentHost<Model, Message, SettingsUi>;

type Config = HostConfig<Model, Message, SettingsUi>;

type State = { config: Config; host: Host; model: Model };

const begin = (tab: SettingsTab, model = page()): State => {
  const config = settingsHostConfig(tab);

  return { config, host: startHost(config, model), model };
};

const apply = (state: State, message: Message, viaAgent: boolean, asSystem = false): State => {
  const effects = state.config.surface.effects?.(state.model, message) ?? [];
  const after = update(state.model, message).model;

  return { ...state, model: after, host: observe(state.config, state.host, { at: 0, viaAgent, asSystem, message, before: state.model, after, effects }) };
};

const agent = (state: State, tool: string, args: Schema.Json): State => {
  const admission = admit(state.config.surface, state.model, { name: `settings.${tool}`, args });

  if (!Predicate.isTagged(admission, 'Accepted')) throw new Error(`${tool} refused: ${admission.refusal.reason}`);

  return apply(state, admission.message, true);
};

const person = (state: State, message: Message): State => apply(state, message, false);

const SiteJson = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json));

const siteValue = (model: Model, key: string): Schema.Json | undefined => Schema.decodeSync(SiteJson)(valueOf(model, 'site.json'))[key];

const names = (config: Config, model: Model) => toolList(config.surface, model).map(tool => tool.name);

describe('settings agent surface (failure list ST1–ST7)', () => {
  it('ST1 save, discard, insert, uploads, deletes and conflict choices are not tools', () => {
    const model = page();

    const personOnly = {
      PressedSave: { tab: 'site' }, PressedDiscard: { tab: 'site' }, PressedInsert: { file: 'pdf-header.html', text: '<b>x</b>' },
      PressedUpload: { target: 'logo' }, PickedAsset: { files: [] }, ConfirmedReplace: {}, AskedDelete: { name: 'logo.png' }, ConfirmedDelete: {},
      PressedReload: {}, PressedKeepMine: {}, ToggledDiff: {},
    };

    for (const tab of TAB_KEYS) {
      const config = settingsHostConfig(tab);

      for (const [tag, args] of Object.entries(personOnly)) {
        expect(names(config, model), `${tab} ${tag}`).not.toContain(`settings.${tag}`);
        const admission = admit(config.surface, model, { name: `settings.${tag}`, args });
        expect(Predicate.isTagged(admission, 'Refused') && admission.refusal.code, `${tab} ${tag}`).toBe('hidden');
      }
    }
  });

  it('ST2 no settings tool is offered to someone who may not edit the settings', () => {
    for (const role of ['editor', 'viewer', null] as const) {
      const model = page(role);

      for (const tab of TAB_KEYS) {
        const config = settingsHostConfig(tab);
        expect(names(config, model), `${role} ${tab}`).toEqual([]);

        for (const [tool, args] of [['EditedSite', { key: 'title', value: 'Hacked' }], ['EditedFile', { file: 'site.css', content: '' }],
          ['ChoseLanguage', { value: 'de' }], ['ChangedPublication', { patch: { indexing: true } }],
          ['GotTabs', { message: Tabs.Message.SelectedTab({ index: 1, value: 'appearance' }) }]] as const) {
          const admission = admit(config.surface, model, { name: `settings.${tool}`, args });
          expect(Predicate.isTagged(admission, 'Refused') && admission.refusal.code, `${role} ${tab} ${tool}`).toBe('forbidden');
        }
      }
    }

    expect(names(settingsHostConfig('site'), page('admin'))).toContain('settings.EditedSite');
  });

  it('ST3 the agent edits are staged under the tab; a later person edit leaves the stage', () => {
    let site = agent(begin('site'), 'EditedSite', { key: 'title', value: 'Agent title' });
    expect(site.host.stage).toMatchObject({ form: 'site', after: { title: 'Agent title' } });
    site = person(site, Message.EditedSite({ key: 'title', value: 'Person title' }));
    expect(site.host.stage).toBeNull();

    const look = agent(begin('appearance'), 'EditedFile', { file: 'site.css', content: 'body { color: red; }' });
    expect(look.host.stage).toMatchObject({ form: 'appearance', after: { 'site.css': 'body { color: red; }' } });
  });

  it('ST4 Revert puts back the agent fields and keeps a field the person edited after', () => {
    let state = agent(begin('site'), 'EditedSite', { key: 'title', value: 'Agent title' });
    state = agent(state, 'EditedSite', { key: 'tagline', value: 'Agent tagline' });
    state = person(state, Message.EditedSite({ key: 'tagline', value: 'Person tagline' }));
    const reverted = rejectStage(state.config, state.host, state.model);
    expect(reverted.restore).not.toBeNull();
    const model = update(state.model, reverted.restore!).model;
    expect(siteValue(model, 'title')).toBe('Acme Docs');
    expect(siteValue(model, 'tagline')).toBe('Person tagline');
  });

  it('ST5 switching tab drops the old stage marker and keeps the unsaved values', () => {
    let state = agent(begin('site'), 'EditedSite', { key: 'title', value: 'Agent title' });
    state = agent(state, 'GotTabs', { message: Tabs.Message.SelectedTab({ index: 1, value: 'appearance' }) });
    // The route now holds the appearance tab: the root rebuilds the configuration with it.
    const config = settingsHostConfig('appearance');

    const moved: State = { ...state, config, host: observe(config, state.host, {
      at: 0, viaAgent: false, message: Message.ChangedLocale({ locale: 'en' }), before: state.model, after: state.model, effects: [] }) };

    expect(moved.host.stage).toBeNull();
    expect(rejectStage(config, state.host, state.model).restore).toBeNull();
    expect(siteValue(moved.model, 'title')).toBe('Agent title');
  });

  it('ST6 the tab is not Cmd-Z state, and only the tab click switches it', () => {
    const start = begin('site');
    expect(Object.keys(start.config.ui(start.model))).toEqual(['diffOpen']);
    const switched = agent(start, 'GotTabs', { message: Tabs.Message.SelectedTab({ index: 1, value: 'appearance' }) });
    expect(switched.host.undo.done).toEqual([]);
    expect(pressUndo(switched.config, switched.host, switched.model, false).host.notice?.key).toBe('agentSurface.undo.nothing');

    for (const args of [{ message: Tabs.Message.SelectedTab({ index: 2, value: 'appearance' }) }, { message: Tabs.Message.SelectedTab({ index: 1, value: 'billing' }) }])
      expect(admit(start.config.surface, start.model, { name: 'settings.GotTabs', args })._tag).toBe('Refused');

    for (const tool of names(start.config, start.model).filter(name => name !== 'settings.GotTabs'))
      expect(tool).not.toMatch(/tab/i);
  });

  it('ST7 a tour plan stays within one tab', () => {
    const { config, model } = begin('site');

    const crossing = checkPlan(config.tour, model, { question: 'How do I restyle the site?', steps: [
      { tool: 'settings.EditedSite', args: { key: 'title', value: 'New title' }, say: 'Type the title.' },
      { tool: 'settings.GotTabs', args: { message: Tabs.Message.SelectedTab({ index: 1, value: 'appearance' }) }, say: 'Open Appearance.' },
      { tool: 'settings.EditedFile', args: { file: 'site.css', content: 'body {}' }, say: 'Edit the CSS.' },
    ] });

    expect(crossing.ok).toBe(false);
    expect(!crossing.ok && crossing.at).toBe(1);

    const otherTab = checkPlan(config.tour, model, { question: 'How do I restyle the site?', steps: [
      { tool: 'settings.EditedFile', args: { file: 'site.css', content: 'body {}' }, say: 'Edit the CSS.' },
    ] });

    expect(otherTab.ok).toBe(false);

    const within = checkPlan(config.tour, model, { question: 'How do I rename the site?', steps: [
      { tool: 'settings.EditedSite', args: { key: 'title', value: 'New title' }, say: 'Type the title.' },
      { tool: 'settings.PressedSave', args: { tab: 'site' }, say: 'Save.' },
    ] });

    expect(within.ok).toBe(true);
  });
});
