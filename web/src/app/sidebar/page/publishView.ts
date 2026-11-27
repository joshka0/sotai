import { type ChildAttribute, type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { select } from '../../fk/kit/select';
import { icon, type IconName } from './icons';
import { Message } from './message';
import { type Dialogs, type Model } from './model';
import { draftOf } from './updatePublish';
import { type H, type T } from './viewTypes';

type Publish = Extract<Dialogs, { _tag: 'Publish' }>;

// The React dialog drew these sentences as fixed English, and the bundles are over the file size limit: they have no
// keys yet. Add keys when the bundles are split.
const TEXT = {
  unpublish: 'Unpublish', publishing: 'Publishing…', publishingNote: 'Publishing needs a few seconds.', publish: 'Publish website', tryAgain: 'Try again',
  couldNotSave: 'Could not save.', couldNotPublish: 'Could not publish.', publishingBanner: 'You can close this dialog; publishing continues.',
  published: 'Published.', notPublished: 'Not published.', lockedWhilePublishing: 'Settings are locked while publishing.', lockedUntilPublished: 'Settings turn on when you publish.',
  optional: '(optional)', autoNote: ' Automatic takes the custom domain first, then the subdomain.', everyoneToday: ' Today everyone in this workspace can read it.',
  confirmPublishTitle: 'Publish this space?', confirmUnpublishTitle: 'Unpublish this space?', confirmPublish: 'Publish', confirmUnpublish: 'Unpublish',
  confirmPublishBody: 'Anyone on the internet will be able to read this space. Restricted pages stay private.',
  confirmUnpublishBody: 'Public access from this publication will end. Direct grants and other publications still apply.',
} as const;

const FIELD = 'kit-well h-9 w-full px-3 text-body outline-none placeholder:text-muted aria-[invalid=true]:border-danger disabled:cursor-not-allowed';

const LABEL = 'mb-1.5 block text-body text-foreground';

const HOST_LABEL = { auto: 'publish.primaryHostAuto', path: 'publish.primaryHostPath', subdomain: 'publish.primaryHostSubdomain', domain: 'publish.primaryHostDomain' } as const;

const TONE = {
  neutral: 'border-edge-control bg-band text-foreground', progress: 'border-accent bg-accent-muted text-foreground',
  success: 'border-success bg-success-muted text-foreground', danger: 'border-danger-fill-edge bg-danger-muted text-foreground',
} as const;

const banner = (h: H, tone: keyof typeof TONE, glyph: IconName, content: ReadonlyArray<Html | string>): Html => h.div([
  h.Role(tone === 'danger' ? 'alert' : 'status'), h.Class(`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-body ${TONE[tone]}`),
], [h.span([h.AriaHidden(true), h.Class('mt-0.5 shrink-0')], [icon(h, glyph, 'size-4')]), h.p([h.Class('m-0')], content)]);

const urlRow = (h: H, t: T, url: string, disabled: boolean, id?: string): Html => h.div([h.Class('flex items-center gap-2')], [
  h.input([...(id ? [h.Id(id)] : []), h.Attribute('readonly', ''), h.Value(url), h.Disabled(disabled), h.Class(`${FIELD} font-mono text-small`)]),
  ...(disabled ? [] : [button(h, { onClick: Message.CopiedUrl({ url }), className: 'shrink-0', attributes: [h.AriaLabel(`${t('ui.copy')}: ${url}`)] }, [icon(h, 'copy', 'size-3.5'), ' ', t('ui.copy')])]),
]);

const text = (h: H, id: string, label: Html | string, value: string, placeholder: string, disabled: boolean, invalid: boolean, onInput: (value: string) => Message): Html => h.div([], [
  h.label([h.For(id), h.Class(LABEL)], [label]),
  h.input([h.Id(id), h.Type('text'), h.Value(value), h.Disabled(disabled), h.Placeholder(placeholder), h.Attribute('autocapitalize', 'none'), h.Attribute('autocorrect', 'off'), h.Attribute('spellcheck', 'false'),
    h.AriaInvalid(invalid), h.OnInput(onInput), h.Class(FIELD)]),
]);

const flag = (h: H, label: string, checked: boolean, disabled: boolean, flagName: 'allowDownload' | 'allowAssistant' | 'indexing'): Html => h.label([h.Class('flex items-center gap-2 text-body')], [
  h.input([h.Type('checkbox'), h.Checked(checked), h.Disabled(disabled), h.OnChange(() => Message.ToggledPublishFlag({ flag: flagName, value: !checked }))]), label,
]);

/** The inline confirmation: publishing and unpublishing each ask first, and the question says who can read a published space. */
const confirmation = (h: H, publish: boolean): Html => h.div([h.Role('alertdialog'), h.AriaLabel(publish ? TEXT.confirmPublishTitle : TEXT.confirmUnpublishTitle),
  h.Class('rounded-xl border border-edge-control bg-band p-3.5 text-body')], [
  h.p([h.Class('m-0 font-semibold')], [publish ? TEXT.confirmPublishTitle : TEXT.confirmUnpublishTitle]),
  h.p([h.Class('mb-3 mt-1 text-muted')], [publish ? TEXT.confirmPublishBody : TEXT.confirmUnpublishBody]),
  h.div([h.Class('flex justify-end gap-2')], [
    button(h, { variant: 'ghost', onClick: Message.CancelledVisibility() }, ['Cancel']),
    button(h, { variant: publish ? 'primary' : 'danger', onClick: Message.ConfirmedVisibility() }, [publish ? TEXT.confirmPublish : TEXT.confirmUnpublish]),
  ]),
]);

export const publishBody = (h: H, t: T, model: Model, dialog: Publish): ReadonlyArray<Html> => {
  const loaded = dialog.response;

  if (loaded._tag === 'Loading') return [h.p([h.Class('mt-3 text-muted')], [t('ui.loading')])];

  if (loaded._tag === 'Failed') return [h.p([h.Class('mt-3 text-danger')], [dialog.saveError ?? t('publish.loadFailed'), ' ', button(h, { size: 'sm', onClick: Message.RetriedPublish() }, [t('auth.retry')])])];
  const response = loaded.value;
  const space = model.spaces?.find(entry => entry.slug === model.context.space);
  const pageCount = space?.pageCount;
  const pages = !pageCount ? 'every page' : `all ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`;
  const isPublic = response.visibility === 'public';
  const locked = !isPublic || dialog.publishing;
  const failed = dialog.saveError ?? dialog.visibilityError;
  const draft = draftOf(dialog);
  const showPrimary = draft.subdomainText !== '' || draft.domainText !== '';

  return [h.div([h.Class('mt-3 flex flex-col gap-4')], [
    failed ? banner(h, 'danger', 'bug', [h.b([], [dialog.saveError ? TEXT.couldNotSave : TEXT.couldNotPublish]), ` ${failed}`])
      : dialog.publishing ? banner(h, 'progress', 'refresh', [h.b([], [TEXT.publishing]), ` ${TEXT.publishingBanner}`])
        : isPublic ? banner(h, 'success', 'globe', [h.b([], [TEXT.published]), ` Anyone with the address can read ${pages}, without signing in.`])
          : banner(h, 'neutral', 'lock', [h.b([], [TEXT.notPublished]), ` Publishing lets anyone with the address read ${pages}, without signing in.${response.visibility === 'instance' ? TEXT.everyoneToday : ''}`]),
    ...(locked ? [h.p([h.Class('text-small text-muted')], [dialog.publishing ? TEXT.lockedWhilePublishing : TEXT.lockedUntilPublished])] : []),
    h.div([], [h.label([h.For('publish-path-url'), h.Class(LABEL)], [t('publish.site.pathUrl')]), urlRow(h, t, response.urls.path, locked, 'publish-path-url')]),
    ...(response.sitesDomain !== null ? [h.div([], [
      h.label([h.For('publish-subdomain'), h.Class(LABEL)], [t('publish.site.subdomain')]),
      h.div([h.Class('flex items-center gap-2')], [
        h.input([h.Id('publish-subdomain'), h.Type('text'), h.Value(dialog.subdomain), h.Disabled(locked), h.Placeholder(t('publish.site.subdomainPlaceholder')), h.Attribute('autocapitalize', 'none'),
          h.AriaInvalid(draft.subdomainInvalid), h.OnInput(value => Message.ChangedPublishField({ field: 'subdomain', value })), h.Class(FIELD)]),
        h.span([h.Class('shrink-0 text-body text-muted')], [`.${response.sitesDomain}`]),
      ]),
      ...(draft.subdomainInvalid ? [h.p([h.Class('mt-1 text-small text-danger')], [t('publish.site.subdomainInvalid')])] : []),
      ...(response.urls.subdomain && !draft.dirty ? [h.div([h.Class('mt-1.5')], [urlRow(h, t, response.urls.subdomain, locked)])] : []),
    ])] : []),
    h.div([], [
      text(h, 'publish-domain', t('publish.site.domain') + ` ${TEXT.optional}`, dialog.domain, 'docs.example.com', locked, draft.domainInvalid || dialog.saveError !== null, value => Message.ChangedPublishField({ field: 'domain', value })),
      ...(draft.domainInvalid ? [h.p([h.Class('mt-1 text-small text-danger')], [t('publish.site.domainInvalid')])] : []),
      ...(draft.domainText && !draft.domainInvalid ? [h.p([h.Class('mt-1 text-small text-muted')], [t('publish.site.domainHint', { mainHost: response.mainHost })])] : []),
      ...(response.urls.domain && !draft.dirty ? [h.div([h.Class('mt-1.5')], [urlRow(h, t, response.urls.domain, locked)])] : []),
    ]),
    h.div([h.Class('flex flex-col gap-2.5')], [
      flag(h, t('publish.site.allowDownload'), dialog.allowDownload, locked, 'allowDownload'),
      flag(h, t('publish.site.allowAssistant'), dialog.allowAssistant, locked, 'allowAssistant'),
      flag(h, t('publish.indexing'), dialog.indexing, locked, 'indexing'),
    ]),
    ...(showPrimary ? [h.div([], [
      select(h, { id: 'publish-primary-host', label: t('publish.primaryHost'), value: draft.primaryHost, className: 'w-full', isDisabled: locked,
        options: (['auto', 'path', 'subdomain', 'domain'] as const).filter(host => !((host === 'subdomain' && !draft.subdomainText) || (host === 'domain' && !draft.domainText))).map(host => ({ value: host, label: t(HOST_LABEL[host]) })),
        onChange: host => Message.PickedPrimaryHost({ host }) }),
      h.p([h.Class('mt-1 text-small text-muted')], [t('publish.primaryHostHint') + (draft.primaryHost === 'auto' ? TEXT.autoNote : '')]),
    ])] : []),
    h.a([h.Href(`/s/${encodeURIComponent(model.context.space)}/settings?tab=site`), h.OnClick(Message.PickedItem({ item: 'space:siteAppearance' })), h.Class('self-start text-body text-accent underline underline-offset-2')], [t('publish.appearanceLink')]),
    ...(dialog.confirm !== null ? [confirmation(h, dialog.confirm)] : []),
  ])];
};

/** The footer: Unpublish at the left while published, Close or Cancel, and Save or Publish at the right. */
export const publishFooter = (h: H, t: T, dialog: Publish, closeButton: ReadonlyArray<ChildAttribute>): ReadonlyArray<Html> => {
  const response = dialog.response._tag === 'Ready' ? dialog.response.value : null;
  const isPublic = response?.visibility === 'public';
  const draft = draftOf(dialog);

  return [h.div([h.Class('flex w-full items-center gap-2')], [
    ...(isPublic && !dialog.publishing ? [button(h, { className: 'text-danger', onClick: Message.AskedVisibility({ publish: false }) }, [TEXT.unpublish])] : []),
    ...(dialog.publishing ? [h.span([h.Class('text-small text-muted')], [TEXT.publishingNote])] : []),
    h.span([h.Class('flex-1')], []),
    button(h, { attributes: closeButton }, [isPublic ? t('ui.close') : t('ui.cancel')]),
    isPublic
      ? button(h, { variant: 'primary', isDisabled: !draft.dirty || draft.subdomainInvalid || draft.domainInvalid || dialog.saving, onClick: Message.SavedPublishRequested() }, [dialog.saving ? t('ui.pleaseWait') : t('publish.save')])
      : button(h, { variant: 'primary', isDisabled: dialog.publishing || !response, onClick: Message.AskedVisibility({ publish: true }) }, [dialog.publishing ? TEXT.publishing : dialog.visibilityError ? TEXT.tryAgain : TEXT.publish]),
  ])];
};
