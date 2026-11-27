import { ConfluenceCredentialsDialog, ConfluenceImportDialog } from './accountSchemas';
import { Predicate } from 'effect';
import { confluenceHostFromUrl } from '../../import/confluenceHost';
import { LoadCopyTree } from './dialogCommands';
import { closeDialog, openDialog } from './dialogs';
import { LoadConfluenceCredentials, PollImportJob, StartConfluenceImport } from './confluenceCommand';
import { type Message } from './message';
import { type Dialogs, type Model } from './model';
import { translator } from './createCommands';
import { Out, type Result } from './types';

type Import = Extract<Dialogs, { _tag: 'ConfluenceImport' }>;

export const openConfluenceCredentials = (model: Model): Result => openDialog(model, ConfluenceCredentialsDialog.make({ list: { _tag: 'Loading' }, confirm: null, }), [LoadConfluenceCredentials()]);

/** Opens the import with the open space chosen as an existing target, and its tree on the way. */
export const openConfluenceImport = (model: Model): Result => {
  const space = model.context.space;

  return openDialog(model, ConfluenceImportDialog.make({ pageUrl: '', authKind: 'pat', email: '', hasToken: false, saveForNextTime: true, manualOverride: false,
    target: space ? 'existing' : 'new', existingSpace: space, newSpaceName: '', targetPath: '', includeChildren: true,
    credentials: { _tag: 'Loading' }, tree: { _tag: 'Loading' }, error: null, pending: false, jobId: null, job: null, }), [LoadConfluenceCredentials(), ...(space ? [LoadCopyTree({ space })] : [])]);
};

/**
 * Only a credential for the host that was typed is offered: a token for another host would import with an identity the
 * person did not mean. A failed list has none, so manual entry still works.
 */
export const matchedCredential = (dialog: Import) => {
  const host = confluenceHostFromUrl(dialog.pageUrl);

  return host && Predicate.isTagged(dialog.credentials, 'Ready') ? dialog.credentials.value.find(item => item.host === host) : undefined;
};

export const usingSaved = (dialog: Import): boolean => matchedCredential(dialog) !== undefined && !dialog.manualOverride;

export const running = (dialog: Import): boolean => dialog.jobId !== null && dialog.job?.status !== 'done' && dialog.job?.status !== 'error';

/** The editable import fields shared by admission, the host and its read view. */
export const confluenceForm = (model: Model) => {
  const dialog = model.dialog;

  if (dialog?._tag !== 'ConfluenceImport' || dialog.pending || dialog.jobId !== null) return null;
  const { pageUrl, authKind, email, saveForNextTime, target, existingSpace, newSpaceName, targetPath, includeChildren } = dialog;

  return { id: 'ConfluenceImport' as const, fields: { pageUrl, authKind, email, saveForNextTime, target, existingSpace, newSpaceName, targetPath, includeChildren } };
};

/**
 * Applies a change and keeps two things in step. A new host is a fresh decision, so an earlier "Enter another" no
 * longer applies. When the token field appears or goes, its input is a new empty one: `hasToken` goes back to false.
 */
const changed = (before: Import, patch: Partial<Import>): Import => {
  const next = { ...before, ...patch };
  const fresh = { ...next, manualOverride: confluenceHostFromUrl(before.pageUrl) === confluenceHostFromUrl(next.pageUrl) ? next.manualOverride : false };

  return usingSaved(before) === usingSaved(fresh) ? fresh : { ...fresh, hasToken: false };
};

export const submitConfluenceImport = (model: Model): Result => {
  const dialog = model.dialog;

  if (!Predicate.isTagged(dialog, 'ConfluenceImport') || dialog.pending || dialog.jobId) return { model };
  const t = translator(model.context.locale);
  const refuse = (key: string): Result => ({ model: { ...model, dialog: { ...dialog, error: t(key) } } });
  const saved = usingSaved(dialog);
  const targetSpace = (dialog.target === 'new' ? dialog.newSpaceName : dialog.existingSpace).trim();

  if (!dialog.pageUrl.trim()) return refuse('import.errors.requiredUrl');

  if (!saved && (!dialog.hasToken || (dialog.authKind === 'basic' && !dialog.email.trim()))) return refuse('import.errors.required');

  if (dialog.target === 'new' && !targetSpace) return refuse('import.errors.spaceName');

  return { model: { ...model, dialog: { ...dialog, pending: true, error: null } }, commands: [StartConfluenceImport({
    pageUrl: dialog.pageUrl.trim(), credentialId: saved ? matchedCredential(dialog)?.id ?? null : null, authKind: dialog.authKind, email: dialog.email.trim(),
    save: dialog.saveForNextTime, targetSpace, targetPath: dialog.target === 'existing' ? dialog.targetPath.trim() : '', includeChildren: dialog.includeChildren,
    locale: model.context.locale,
  })] };
};

/** The Confluence credentials list and the Confluence import. Null for a message that is not their own. */
export const confluenceUpdate = (model: Model, message: Message): Result | null => {
  const dialog = model.dialog;

  if (Predicate.isTagged(dialog, 'ConfluenceCredentials')) {
    if (!Predicate.isTagged(message, 'LoadedConfluenceCredentials')) return null;

    return { model: { ...model, dialog: { ...dialog, list: message.credentials ? { _tag: 'Ready', value: message.credentials } : { _tag: 'Failed' } } } };
  }

  if (!Predicate.isTagged(dialog, 'ConfluenceImport')) return null;
  const set = (patch: Partial<Import>, commands: Result['commands'] = []): Result => ({ model: { ...model, dialog: changed(dialog, patch) }, commands });

  switch (message._tag) {
    case 'RestoredForm': return confluenceForm(model) && message.form === 'ConfluenceImport' ? set(message.patch) : { model };
    case 'LoadedConfluenceCredentials': return set({ credentials: message.credentials ? { _tag: 'Ready', value: message.credentials } : { _tag: 'Failed' } });
    case 'LoadedCopyTree': return message.space === dialog.existingSpace ? set({ tree: message.tree ? { _tag: 'Ready', value: message.tree } : { _tag: 'Failed' } }) : { model };
    case 'EditedConfluenceField': return set({ [message.field]: message.value, error: null });
    case 'TypedConfluenceToken': return set({ hasToken: message.filled });
    case 'PickedAuthKind': return set({ authKind: message.kind });
    case 'ToggledConfluenceFlag': return set({ [message.flag]: !dialog[message.flag] });
    case 'UsedManualCredential': return set({ manualOverride: true });
    case 'PickedConfluenceTarget': return set({ target: message.target });
    // A path picked in the earlier space's tree means nothing in another one: back to the root of the new space.
    case 'PickedConfluenceSpace': return set({ existingSpace: message.space, targetPath: '', tree: { _tag: 'Loading' } }, message.space ? [LoadCopyTree({ space: message.space })] : []);
    case 'PickedConfluencePath': return set({ targetPath: message.path });
    case 'SubmittedConfluenceImport': return submitConfluenceImport(model);
    case 'ConfluenceImportStarted': {
      if (!dialog.pending) return { model };

      return message.id ? set({ pending: false, jobId: message.id, job: null, error: null }, [PollImportJob({ id: message.id, wait: false })]) : set({ pending: false, error: message.text });
    }

    // The next read is asked for only here: it stops with the job, and with the dialog, whose messages no longer reach this case.
    case 'PolledImportJob': {
      if (dialog.jobId !== message.id) return { model };
      const job = message.job ?? dialog.job;
      const finished = job?.status === 'done' || job?.status === 'error';

      return set({ job }, finished ? [] : [PollImportJob({ id: message.id, wait: true })]);
    }

    case 'OpenedImportedSpace': {
      const space = dialog.job?.status === 'done' ? dialog.job.targetSpace : null;

      return space ? { ...closeDialog(model), outs: [Out.Navigate({ url: `/s/${space}` })] } : { model };
    }

    default: return null;
  }
};
