import { publicDomainSchema, publicSubdomainSchema } from '@shared/contracts';
import { openDialog } from './dialogs';
import { Message } from './message';
import { type Dialogs, type Model, type PublishSettings } from './model';
import { CopyUrl, LoadPublish, SavePublish, SetVisibility } from './publishCommand';
import { type Result } from './types';

type Publish = Extract<Dialogs, { _tag: 'Publish' }>;

/** A pasted URL keeps only its host. */
export const normalizeHost = (value: string): string => value.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/[/?#].*$/, '');

/** What the fields hold, which are valid, and the settings they would save. */
export const draftOf = (dialog: Publish) => {
  const subdomainText = dialog.subdomain.trim();
  const domainText = normalizeHost(dialog.domain);
  const subdomain = subdomainText ? publicSubdomainSchema.safeParse(subdomainText) : null;
  const domain = domainText ? publicDomainSchema.safeParse(domainText) : null;
  // A primary address that is not filled in falls back to automatic.
  const primaryHost = (dialog.primaryHost === 'subdomain' && !subdomainText) || (dialog.primaryHost === 'domain' && !domainText) ? 'auto' : dialog.primaryHost;

  const settings: PublishSettings = {
    subdomain: subdomain?.success ? subdomain.data : null, domain: domain?.success ? domain.data : null,
    allowDownload: dialog.allowDownload, allowAssistant: dialog.allowAssistant, indexing: dialog.indexing, primaryHost,
  };

  const saved = dialog.response._tag === 'Ready' ? dialog.response.value.settings : null;
  const dirty = saved ? JSON.stringify(settings) !== JSON.stringify(saved) : false;

  return { subdomainText, domainText, subdomainInvalid: subdomain !== null && !subdomain.success, domainInvalid: domain !== null && !domain.success, settings, dirty, primaryHost };
};

const fields = (response: NonNullable<ReturnType<typeof ready>>): Partial<Publish> => ({
  subdomain: response.settings.subdomain ?? '', domain: response.settings.domain ?? '', allowDownload: response.settings.allowDownload,
  allowAssistant: response.settings.allowAssistant, indexing: response.settings.indexing, primaryHost: response.settings.primaryHost,
});

const ready = (dialog: Publish) => dialog.response._tag === 'Ready' ? dialog.response.value : null;

export const openPublish = (model: Model): Result => openDialog({ ...model, popup: null }, {
  _tag: 'Publish', response: { _tag: 'Loading' }, subdomain: '', domain: '', allowDownload: false, allowAssistant: false, indexing: true, primaryHost: 'auto',
  confirm: null, publishing: false, saving: false, saveError: null, visibilityError: null, pending: false,
}, [LoadPublish({ space: model.context.space, locale: model.context.locale })]);

export const publishUpdate = (model: Model, message: Message): Result | null => {
  const dialog = model.dialog;

  if (dialog?._tag !== 'Publish') return null;
  const set = (patch: Partial<Publish>, commands: Result['commands'] = []): Result => ({ model: { ...model, dialog: { ...dialog, ...patch } }, commands });
  const where = { space: model.context.space, locale: model.context.locale };
  const current = ready(dialog);

  switch (message._tag) {
    case 'LoadedPublish': return message.response ? set({ response: { _tag: 'Ready', value: message.response }, ...fields(message.response) }) : set({ response: { _tag: 'Failed' }, saveError: message.error });
    case 'RetriedPublish': return set({ response: { _tag: 'Loading' }, saveError: null }, [LoadPublish(where)]);
    case 'ChangedPublishField': return set({ [message.field]: message.value });
    case 'ToggledPublishFlag': return set({ [message.flag]: message.value });
    case 'PickedPrimaryHost': return message.host === 'auto' || message.host === 'path' || message.host === 'subdomain' || message.host === 'domain' ? set({ primaryHost: message.host }) : { model };
    case 'AskedVisibility': return dialog.publishing || !current ? { model } : set({ confirm: message.publish });
    case 'CancelledVisibility': return set({ confirm: null });
    case 'ConfirmedVisibility': return dialog.confirm === null ? { model } : set({ confirm: null, publishing: dialog.confirm, pending: true, visibilityError: null }, [SetVisibility({ ...where, publish: dialog.confirm })]);
    case 'VisibilitySettled': return set({ publishing: false, pending: false, visibilityError: message.text }, message.text ? [] : [LoadPublish(where)]);
    case 'SavedPublishRequested': {
      const draft = draftOf(dialog);

      return dialog.saving || !draft.dirty || draft.subdomainInvalid || draft.domainInvalid ? { model } : set({ saving: true, saveError: null }, [SavePublish({ ...where, settings: draft.settings })]);
    }

    case 'SavedPublish': return message.response ? set({ saving: false, response: { _tag: 'Ready', value: message.response }, ...fields(message.response) }) : set({ saving: false, saveError: message.text });
    case 'CopiedUrl': return { model, commands: [CopyUrl({ url: message.url, locale: model.context.locale })] };
    default: return null;
  }
};
