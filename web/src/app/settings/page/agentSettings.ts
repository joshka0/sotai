import { AppearanceState } from './model';
import { HomeState as HomeStateConstructor } from './model';
import { PublicState as PublicStateConstructor } from './model';
import { SpacesState as SpacesStateConstructor } from './model';
// Spike (malleable UI): settings policy (ADR 0049, STATUS.md J13).
// The route owns the tab: rebuild this configuration with its tab, never copy it into Model.
// Switching tabs drops the stage marker; edited values stay unsaved, as the person's edits do.
// Navigation is outside Cmd-Z; its UI state is the conflict diff toggle only.
// Tours run within one tab: the pure page update cannot dry-run a route change.
// PressedInsert stays person-only: agents replace text with EditedFile, which preserves agent origin without a DOM insertion.
import { Schema, Predicate, Match } from 'effect';
import { type HostConfig } from '../../fk/agentSurface/host.pure';
import { type Exposure, type Policy } from '../../fk/agentSurface/surface.pure';
import { type FormFields, type FormPolicy } from '../../fk/agentSurface/stage.pure';
import { type RecordPolicy } from '../../fk/agentSurface/log.pure';
import { COMMON_LANGUAGES, TAB_FILES, TAB_KEYS, parseSiteJson, siteString, type SettingsTab } from '../appearanceLogic';
import { Message } from './message';
import { SettingsFormPatch, type Model } from './model';
import { canSave, screenOf, tabDirty, valueOf } from './rules';
import { OTHER_LANGUAGE, update } from './update';

const SpacesStateVariants = SpacesStateConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const PublicStateVariants = PublicStateConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const HomeStateVariants = HomeStateConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

export type SettingsUi = Readonly<{ diffOpen: boolean }>;

const SITE_FIELDS = ['title', 'tagline', 'description', 'lang', 'ogImage', 'favicon', 'logo'] as const;

const mayEdit = (model: Model): boolean => screenOf(model) === 'Page';

const ready = (model: Model): boolean => mayEdit(model) && Predicate.isTagged(model.appearance, 'Ready');

const siteFields = (model: Model): Readonly<Record<typeof SITE_FIELDS[number], string>> => {
  const parsed = parseSiteJson(valueOf(model, 'site.json'));
  const values = parsed.ok ? parsed.value : {};

  return { title: siteString(values, 'title'), tagline: siteString(values, 'tagline'), description: siteString(values, 'description'),
    lang: siteString(values, 'lang'), ogImage: siteString(values, 'ogImage'), favicon: siteString(values, 'favicon'), logo: siteString(values, 'logo') };
};

const fieldsOf = (model: Model, tab: SettingsTab): FormFields => tab === 'site'
  ? { ...siteFields(model), otherLanguage: model.otherLanguage }
  : Object.fromEntries(TAB_FILES[tab].map(file => [file, valueOf(model, file)]));

const otherLanguage = (model: Model): boolean => model.otherLanguage
  || (siteFields(model).lang !== '' && !COMMON_LANGUAGES.some(item => item.code === siteFields(model).lang));

type E = Exposure<Model, Message>;

const expose = (variant: E['variant'], description: string, offered?: E['offered']): E =>
  ({ variant, description, offered, allowed: mayEdit });

const editableSite = (model: Model, tab: SettingsTab): string | null => tab !== 'site' || !ready(model)
  || !parseSiteJson(valueOf(model, 'site.json')).ok ? 'the site form is not available' : null;

const exposuresFor = (tab: SettingsTab) => ({
  GotTabs: expose(Message.GotTabs, 'Choose a settings tab. Send message {_tag: "SelectedTab", index, value}; tabs are site (0), appearance (1), pdf (2). This changes the address.', (_model, message) =>
    Predicate.isTagged(message, 'GotTabs') && Predicate.isTagged(message.message, 'SelectedTab')
      && TAB_KEYS.some((key, index) => Predicate.isTagged(message.message, 'SelectedTab') && key === message.message.value && index === message.message.index)
      ? null : 'choose a listed tab with its matching index'),
  EditedSite: expose(Message.EditedSite, 'Edit a shown site field: title, tagline, description, lang, ogImage, favicon or logo. The person saves.', (model, message) => {
    const unavailable = editableSite(model, tab);

    if (unavailable) return unavailable;

    if (!Predicate.isTagged(message, 'EditedSite')) return 'choose a shown site field';
    const { key, value } = message;

    if (key === 'title' || key === 'tagline' || key === 'description') return value.length <= Match.value(key).pipe(
      Match.when('title', () => 80),
      Match.when('tagline', () => 160),
      Match.orElse(() => 300),
    ) ? null : 'the value exceeds the field length';

    if (key === 'lang') return otherLanguage(model) && value === value.trim() ? null : 'the custom language field is not available';

    if (key === 'ogImage' || key === 'favicon' || key === 'logo') return value === '' || value === siteFields(model)[key]
      || Predicate.isTagged(model.appearance, 'Ready') && model.appearance.data.assets.some(asset => asset.name === value) ? null : 'choose a listed image';

    return 'choose a shown site field';
  }),
  EditedFile: expose(Message.EditedFile, 'Replace the text of a code editor in this tab. The person saves.', (model, message) =>
    ready(model) && Predicate.isTagged(message, 'EditedFile') && message.file !== 'site.json' && TAB_FILES[tab].includes(message.file) ? null : 'that file editor is not shown'),
  ChoseLanguage: expose(Message.ChoseLanguage, 'Choose the site language from the listed choices, or __other__ to show the custom input.', (model, message) => editableSite(model, tab)
    ?? (Predicate.isTagged(message, 'ChoseLanguage') && (message.value === '' || message.value === OTHER_LANGUAGE || COMMON_LANGUAGES.some(item => item.code === message.value)) ? null : 'choose a listed language')),
  ChangedPublication: expose(Message.ChangedPublication, 'Change indexing or primaryHost in the Site publication card. Each call changes one control and saves it at once.', (model, message) => {
    if (tab !== 'site' || !['Ready', 'Forbidden'].includes(model.appearance._tag) || !Predicate.isTagged(model.publication, 'Ready')
      || model.publication.response.visibility !== 'public' || model.publicSaving) return 'publication controls are not available';

    if (!Predicate.isTagged(message, 'ChangedPublication')) return 'choose one publication control';
    const patch = message.patch;

    if (Object.keys(patch).length !== 1) return 'change one publication control at a time';

    if (patch.indexing !== undefined) return patch.indexing === !model.publication.response.settings.indexing ? null : 'the switch sends the opposite value';
    const host = patch.primaryHost;
    const response = model.publication.response;

    return host !== undefined && (host === response.settings.primaryHost || host === 'auto' || host === 'path'
      || host === 'subdomain' && !!response.urls.subdomain || host === 'domain' && !!response.urls.domain) ? null : 'choose a listed primary address';
  }),
});

const LOCAL_EFFECTS = new Set(['SettingsInsertAtCursor', 'SettingsSyncEditor', 'SettingsShowPreview', 'FocusTab']);

const effects = (model: Model, message: Message): ReadonlyArray<string> =>
  (update(model, message).commands ?? []).map(command => command.name).filter(name => !LOCAL_EFFECTS.has(name));

const formFor = (tab: SettingsTab): FormPolicy<Model, Message> => ({
  form: model => ready(model) && model.saving !== tab ? { id: tab, fields: fieldsOf(model, tab) } : null,
  fieldTags: new Set(['EditedSite', 'EditedFile', 'ChoseLanguage']), secrets: {},
  restore: (model, id, patch) => {
    if (id !== tab) throw new Error('the settings form is no longer open');

    return Message.RestoredForm({ space: model.space, tab, patch: Schema.decodeUnknownSync(SettingsFormPatch)(patch) });
  },
});

const recordFor = (exposures: Readonly<Record<string, E>>): RecordPolicy<Model, Message> => ({
  screen: 'settings',
  scrubModel: model => {
    const cleanJson = JSON.stringify(siteFields(model));

    const files = Predicate.isTagged(model.appearance, 'Ready') ? model.appearance.data.files.map(file => ({ ...file, warnings: [],
      content: file.file === 'site.json' ? cleanJson : file.content })) : [];

    const drafts = { ...model.drafts };
    const site = drafts['site.json'];

    if (site) drafts['site.json'] = { base: { ...site.base, content: cleanJson }, draft: site.draft === null ? null : cleanJson };

    return { ...model, drafts,
      appearance: Predicate.isTagged(model.appearance, 'Ready')
        ? AppearanceState.members[3].make({ data: { ...model.appearance.data, files, assets: [] } })
        : AppearanceState.members[0].make({}),
      spaces: SpacesStateVariants.Ready.make({ info: null }), publication: PublicStateVariants.Loading.make({}), home: HomeStateVariants.Loading.make({}),
      conflict: null, outcome: null, uploadTarget: null, uploading: false, replacing: null, deleting: null, deleteBusy: false,
      dialog: { ...model.dialog, isOpen: false },
    };
  },
  scrubMessage: message => {
    return Match.value(message).pipe(
    Match.tag('GotTabs', (message) => Predicate.isTagged(message.message, 'SelectedTab') ? message : null),
    Match.tag('EditedSite', (message) => SITE_FIELDS.some(key => key === message.key) ? message : null),
    Match.tag('EditedFile', (message) => message.file === 'site.json' ? null : message),
    Match.tag('PressedInsert', 'ChoseLanguage', 'ChangedPublication', 'RestoredUi', (message) => message),
    Match.orElse((_message) => null),
  );
  },
  personTags: new Set([...Object.keys(exposures), 'PressedInsert', 'PressedSave', 'PressedDiscard', 'PressedTestPdf', 'PressedRetry', 'ToggledDiff',
    'PressedReload', 'PressedKeepMine', 'PressedUpload', 'PickedAsset', 'ConfirmedReplace', 'AskedDelete', 'ConfirmedDelete', 'PressedChange', 'OpenedLink']),
});

export const settingsHostConfig = (tab: SettingsTab): HostConfig<Model, Message, SettingsUi> => {
  const exposures = exposuresFor(tab);

  const surface: Policy<Model, Message> = {
    screen: 'settings', exposures, effects,
    view: model => ({ screen: 'settings', space: model.space, access: screenOf(model),
      tab: mayEdit(model) ? tab : null, navigation: 'The open tab is in the address. Use browser Back to undo navigation.',
      forms: ready(model) ? Object.fromEntries(TAB_KEYS.map(key => [key, { fields: fieldsOf(model, key), dirty: tabDirty(model, key) }])) : {},
      languages: ready(model) && tab === 'site' ? [{ code: '', label: 'Default' }, ...COMMON_LANGUAGES, { code: OTHER_LANGUAGE, label: 'Other' }] : [],
      publication: mayEdit(model) && tab === 'site' && ['Ready', 'Forbidden'].includes(model.appearance._tag) && Predicate.isTagged(model.publication, 'Ready')
        ? { visibility: model.publication.response.visibility, settings: model.publication.response.settings, saving: model.publicSaving } : null,
      diffOpen: mayEdit(model) && (model.conflict?.diffOpen ?? false),
    }),
  };

  return { surface, record: recordFor(exposures), ui: model => ({ diffOpen: model.conflict?.diffOpen ?? false }),
    restore: (model, patch) => Message.RestoredUi({ space: model.space, patch }), scope: model => model.space,
    form: formFor(tab),
    tour: { surface: { ...surface, exposures: Object.fromEntries(Object.entries(exposures).filter(([tag]) => tag !== 'GotTabs')) }, personSteps: {
      PressedSave: expose(Message.PressedSave, 'The person checks and saves this tab.', (model, message) => ready(model)
        && Predicate.isTagged(message, 'PressedSave') && message.tab === tab && canSave(model, tab) ? null : 'this tab cannot be saved'),
      PressedDiscard: expose(Message.PressedDiscard, 'The person discards the edits of this tab.', (model, message) => ready(model)
        && Predicate.isTagged(message, 'PressedDiscard') && message.tab === tab && tabDirty(model, tab) && model.saving !== tab ? null : 'this tab cannot be discarded'),
    }, typing: { EditedSite: message => Predicate.isTagged(message, 'EditedSite') ? message.value : '', EditedFile: message => Predicate.isTagged(message, 'EditedFile') ? message.content : '' },
    step: (model, message) => update(model, message).model },
  };
};
