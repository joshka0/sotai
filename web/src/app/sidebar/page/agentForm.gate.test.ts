import { Popup as PopupConstructor } from './model';
import { Predicate, Schema } from 'effect';
// Gate tests for the sidebar's fillable form (the Confluence import): W5–W7 and F1–F5 of the failure list, written
// from the contracts in agentForm.ts, message.ts (`RestoredForm`), model.ts (`ConfluenceFormPatch`) and the
// implementer's brief, not from the implementation. The real `update` on the fixture model.
import { describe, expect, it } from 'vitest';
import { observe, startHost, type AgentHost } from '../../fk/agentSurface/host.pure';
import { originOf, toRecording } from '../../fk/agentSurface/log.pure';
import { admit, admitSecret, toolList } from '../../fk/agentSurface/surface.pure';
import { type ConfluenceCredential } from './accountSchemas';
import { fixtureModel } from './agentFixture';
import { sidebarFormPolicy, sidebarHostConfig } from './agentForm';
import { sidebarPolicy, sidebarView } from './agentPolicy';
import { sidebarRecordPolicy } from './agentRecord';
import { Message } from './message';
import { type Model, type SidebarUi } from './model';
import { update } from './update';

const PopupVariants = PopupConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const PAGE = 'https://acme.example/wiki/spaces/ENG/pages/42';

const OTHER_PAGE = 'https://docs.acme.example/wiki/spaces/OPS/pages/7';

const EMAIL = 'ada@acme.example';

const TOKEN = 'TOKEN-EXAMPLE-1';

const SAVED: typeof ConfluenceCredential.Type = { id: 'cred-1', host: 'acme.example', kind: 'cloud', label: 'Acme wiki', email: EMAIL, createdAt: '2026-10-01T09:00:00.000Z' };

const apply = (model: Model, ...messages: Message[]): Model => messages.reduce((current, message) => update(current, message).model, model);

/** The import dialog opened the way the person opens it: the user menu, then "import". */
const opened = (credentials: Array<typeof ConfluenceCredential.Type> = []): Model => apply(fixtureModel(),
  Message.OpenedPopup({ popup: PopupVariants.UserMenu.make({}) }), Message.PickedItem({ item: 'user:import' }),
  Message.LoadedConfluenceCredentials({ credentials }));

const dialog = (model: Model) => {
  if (model.dialog?._tag !== 'ConfluenceImport') throw new Error('the Confluence import is not open');

  return model.dialog;
};

const filledForSubmit = (model: Model) => apply(model,
  Message.EditedConfluenceField({ field: 'pageUrl', value: PAGE }), Message.TypedConfluenceToken({ filled: true }));

const pending = () => apply(filledForSubmit(opened()), Message.SubmittedConfluenceImport());

const running = () => apply(pending(), Message.ConfluenceImportStarted({ id: 'job-1', text: null }));

const credentialsOpen = () => apply(fixtureModel(), Message.OpenedPopup({ popup: PopupVariants.UserMenu.make({}) }), Message.PickedItem({ item: 'user:confluence' }),
  Message.LoadedConfluenceCredentials({ credentials: [SAVED] }));

const FILL = 'sidebar.FillConfluenceToken';

const fill = (model: Model) => admitSecret(sidebarPolicy, model, { name: FILL, args: { value: TOKEN } }, true);

const FIELD_CALLS: ReadonlyArray<readonly [string, unknown]> = [
  ['sidebar.EditedConfluenceField', { field: 'pageUrl', value: PAGE }],
  ['sidebar.PickedAuthKind', { kind: 'basic' }],
  ['sidebar.ToggledConfluenceFlag', { flag: 'includeChildren' }],
  ['sidebar.PickedConfluenceTarget', { target: 'new' }],
  ['sidebar.PickedConfluenceSpace', { space: 'one' }],
  ['sidebar.PickedConfluencePath', { path: 'guides' }],
];

describe('sidebar form gate', () => {
  it('W5: FillConfluenceToken is offered only while the token input is shown', () => {
    expect(dialog(pending()).pending).toBe(true);
    expect(dialog(running()).jobId).toBe('job-1');
    {
      const actual = fill(opened());

      expect(actual).toHaveProperty('_tag', 'Accepted');
      expect(actual).toMatchObject({ filled: Message.TypedConfluenceToken({ filled: true }) });
    }

    const saved = apply(opened([SAVED]), Message.EditedConfluenceField({ field: 'pageUrl', value: PAGE }));

    for (const [name, model] of [['saved credential', saved], ['pending', pending()], ['running', running()], ['closed', fixtureModel()],
      ['another dialog', credentialsOpen()]] as const) {
      const result = fill(model);
      expect(result._tag, name).toBe('Refused');
      expect(JSON.stringify(result), name).not.toContain(TOKEN);
    }

    // "Enter another" brings the token input back, and with it the tool.
    expect(fill(apply(saved, Message.UsedManualCredential()))._tag).toBe('Accepted');
  });

  it('W6: the read view never holds the token; a recording holds no token, page URL or e-mail address', () => {
    const config = sidebarHostConfig();
    let model = opened();
    let host: AgentHost<Model, Message, SidebarUi> = startHost(config, model);

    const take = (message: Message, viaAgent: boolean) => {
      const after = update(model, message).model;
      host = observe(config, host, { at: 0, viaAgent, message, before: model, after, effects: [] });
      model = after;
    };

    take(Message.EditedConfluenceField({ field: 'pageUrl', value: PAGE }), true);
    take(Message.PickedAuthKind({ kind: 'basic' }), true);
    take(Message.EditedConfluenceField({ field: 'email', value: EMAIL }), true);
    take(Message.TypedConfluenceToken({ filled: true }), true);
    take(Message.EditedConfluenceField({ field: 'pageUrl', value: OTHER_PAGE }), false);
    take(Message.RestoredForm({ form: 'ConfluenceImport', patch: { pageUrl: PAGE, email: EMAIL } }), false);
    const view = JSON.stringify(sidebarView(model));
    expect(view).not.toContain(TOKEN);
    expect(sidebarView(model)).toMatchObject({ form: { id: 'ConfluenceImport', hasToken: true } });
    const recording = JSON.stringify(toRecording(config.record, host.log));

    for (const secret of [TOKEN, PAGE, OTHER_PAGE, EMAIL, 'acme.example']) expect(recording, secret).not.toContain(secret);
    // Field messages and RestoredForm are kept by tag only; the token message keeps its `filled` boolean.
    const entries = host.log.entries;

    for (const entry of entries.filter(item => item.tag === 'EditedConfluenceField' || item.tag === 'RestoredForm')) expect(entry.message, entry.tag).toBeNull();
    expect(entries.find(entry => entry.tag === 'TypedConfluenceToken')?.message).toEqual(Message.TypedConfluenceToken({ filled: true }));
  });

  it('W7: TypedConfluenceToken({ filled: true }) sent by the agent is recorded as agent and staged as a secret', () => {
    const config = sidebarHostConfig();
    const model = opened();
    const message = Message.TypedConfluenceToken({ filled: true });
    const after = update(model, message).model;
    const host = observe(config, startHost(config, model), { at: 0, viaAgent: true, message, before: model, after, effects: [] });
    expect(host.log.entries.at(-1)).toMatchObject({ origin: 'agent', tag: 'TypedConfluenceToken' });
    expect(host.stage?.secrets).toEqual(['TypedConfluenceToken']);
    const admitted = fill(model);
    expect(Predicate.isTagged(admitted, 'Accepted') && admitted.filled).toEqual(message);
  });

  it('F1: the agent cannot submit the import', () => {
    const model = filledForSubmit(opened());
    const names = toolList(sidebarPolicy, model).map(tool => tool.name);
    expect(names).not.toContain('sidebar.SubmittedConfluenceImport');
    expect(names).not.toContain('sidebar.SubmittedDialog');

    for (const name of ['sidebar.SubmittedConfluenceImport', 'sidebar.SubmittedDialog'])
      {
        const actual = admit(sidebarPolicy, model, { name, args: {} });

        expect(actual, name).toHaveProperty('_tag', 'Refused');
        expect(actual, name).toMatchObject({ refusal: { code: 'hidden' } });
      }
  });

  it('F2: RestoredForm applies only while the import is open, not pending and not running', () => {
    const restore = Message.RestoredForm({ form: 'ConfluenceImport', patch: { newSpaceName: 'Restored name', includeChildren: false } });
    const open = apply(opened(), Message.EditedConfluenceField({ field: 'newSpaceName', value: 'Engineering archive' }));
    expect(dialog(apply(open, restore))).toMatchObject({ newSpaceName: 'Restored name', includeChildren: false });

    for (const [name, model] of [['pending', pending()], ['running', running()], ['another dialog', credentialsOpen()], ['closed', fixtureModel()]] as const)
      expect(apply(model, restore), name).toEqual(model);
    expect(sidebarFormPolicy().form(pending())).toBeNull();
    expect(sidebarFormPolicy().form(running())).toBeNull();
    expect(sidebarFormPolicy().form(credentialsOpen())).toBeNull();
    expect(sidebarFormPolicy().form(open)).toMatchObject({ id: 'ConfluenceImport', fields: { newSpaceName: 'Engineering archive' } });
  });

  it('F3: RestoredForm that changes the page URL\'s host resets manualOverride, and hasToken when the token input comes or goes', () => {
    const overridden = apply(opened([SAVED]), Message.EditedConfluenceField({ field: 'pageUrl', value: PAGE }), Message.UsedManualCredential(),
      Message.TypedConfluenceToken({ filled: true }));

    expect(dialog(overridden)).toMatchObject({ manualOverride: true, hasToken: true });
    const otherHost = apply(overridden, Message.RestoredForm({ form: 'ConfluenceImport', patch: { pageUrl: OTHER_PAGE } }));
    expect(dialog(otherHost).manualOverride).toBe(false);
    // Same host: the person's "Enter another" stays.
    const sameHost = apply(overridden, Message.RestoredForm({ form: 'ConfluenceImport', patch: { pageUrl: `${PAGE}/Runbook` } }));
    expect(dialog(sameHost)).toMatchObject({ manualOverride: true, hasToken: true });
    // From a host without a saved credential (token input shown, filled) to one with it: the input goes, hasToken false.
    const manual = apply(opened([SAVED]), Message.EditedConfluenceField({ field: 'pageUrl', value: OTHER_PAGE }), Message.TypedConfluenceToken({ filled: true }));
    expect(dialog(manual).hasToken).toBe(true);
    expect(dialog(apply(manual, Message.RestoredForm({ form: 'ConfluenceImport', patch: { pageUrl: PAGE } }))).hasToken).toBe(false);
  });

  it('F4: RestoredForm is no agent tool and no person tag', () => {
    const model = opened();
    expect(toolList(sidebarPolicy, model).map(tool => tool.name)).not.toContain('sidebar.RestoredForm');
    {
      const actual = admit(sidebarPolicy, model, { name: 'sidebar.RestoredForm', args: { form: 'ConfluenceImport', patch: { pageUrl: PAGE } } });

      expect(actual).toHaveProperty('_tag', 'Refused');
      expect(actual).toMatchObject({ refusal: { code: 'hidden' } });
    }

    expect(sidebarRecordPolicy.personTags.has('RestoredForm')).toBe(false);
    expect(originOf(sidebarRecordPolicy, 'RestoredForm', false)).toBe('system');
    expect(sidebarFormPolicy().restore(model, 'ConfluenceImport', { pageUrl: PAGE })).toEqual(Message.RestoredForm({ form: 'ConfluenceImport', patch: { pageUrl: PAGE } }));
  });

  it('F5: no field tool is offered while the form is closed, pending or running', () => {
    const open = opened();

    for (const [name, args] of FIELD_CALLS) {
                                              const actual = admit(sidebarPolicy, open, { name, args });

                                              expect(actual, `${name} open`).toHaveProperty('_tag', 'Accepted');
                                            }

    for (const [state, model] of [['closed', fixtureModel()], ['pending', pending()], ['running', running()], ['another dialog', credentialsOpen()]] as const)
      for (const [name, args] of FIELD_CALLS) expect(admit(sidebarPolicy, model, { name, args })._tag, `${name} ${state}`).toBe('Refused');
  });
});
