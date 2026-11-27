import { type PublicPrimaryHost } from '@shared/contracts';
import { type Html } from 'foldkit/html';
import { visibilityLabelKey } from '../../admin/access/logic';
import { select } from '../../fk/kit/select';
import { Message } from './message';
import { type Model } from './model';
import { glyph, HEADING, LINK, SECTION, smallButton } from './viewParts';
import { type H, type Translate } from './viewTypes';

const PRIMARY_HOSTS: ReadonlyArray<PublicPrimaryHost> = ['auto', 'path', 'subdomain', 'domain'];

const PRIMARY_HOST_LABEL: Readonly<Record<PublicPrimaryHost, string>> = {
  auto: 'publish.primaryHostAuto', path: 'publish.primaryHostPath', subdomain: 'publish.primaryHostSubdomain', domain: 'publish.primaryHostDomain',
};

const toggle = (h: H, config: { id: string; label: string; hint: string; checked: boolean; disabled: boolean; onChange: Message }): Html =>
  h.label([h.For(config.id), h.Class('flex items-start gap-3 text-sm')], [
    h.input([h.Id(config.id), h.Type('checkbox'), h.Attribute('role', 'switch'), h.Checked(config.checked), h.Disabled(config.disabled), h.OnChange(() => config.onChange), h.Class('mt-0.5')]),
    h.span([h.Class('flex flex-col')], [h.span([h.Class('text-foreground dark:text-foreground')], [config.label]), h.span([h.Class('text-xs text-muted dark:text-muted')], [config.hint])]),
  ]);

/**
 * Who sees the site and where. It is kept in Sotai's database, not in git. The addresses and the visibility are read here and
 * changed in the sidebar's publish dialog (**Change**); indexing and the primary address apply at once.
 */
export const publicationView = (h: H, model: Model, t: Translate): Html => {
  const state = model.publication;
  const response = state._tag === 'Ready' ? state.response : null;
  const isPublic = response?.visibility === 'public';

  const addresses = response === null ? [] : [
    { key: 'path', label: t('publish.site.pathUrl'), url: response.urls.path },
    ...(response.urls.subdomain ? [{ key: 'subdomain', label: t('publish.site.subdomain'), url: response.urls.subdomain }] : []),
    ...(response.urls.domain ? [{ key: 'domain', label: t('publish.site.domain'), url: response.urls.domain }] : []),
  ];

  return h.section([h.AriaLabelledBy('settings-publication'), h.Class(SECTION)], [
    h.div([h.Class('flex flex-wrap items-center gap-2')], [
      h.h2([h.Id('settings-publication'), h.Class(HEADING)], [t('spaceSettings.publication.title')]),
      smallButton(h, { label: t('spaceSettings.publication.change'), onClick: Message.PressedChange(), disabled: response === null, className: 'ml-auto' }),
    ]),
    state._tag === 'Loading' ? h.p([h.Class('mt-3 text-sm text-muted')], [t('ui.loading')]) : null,
    state._tag === 'Failed' ? h.p([h.Class('mt-3 text-sm text-danger dark:text-danger')], [t('publish.loadFailed')]) : null,
    response === null ? null : h.div([h.Class('mt-3 space-y-4')], [
      h.p([h.Class('text-sm text-foreground dark:text-muted')], [
        h.span([h.Class('text-muted dark:text-muted')], [`${t('spaceSettings.publication.visibility')}: `]),
        h.span([h.Class('font-medium')], [t(visibilityLabelKey(response.visibility))]),
      ]),
      h.div([], [
        h.p([h.Class('mb-1 text-xs font-medium text-muted dark:text-muted')], [t('spaceSettings.publication.addresses')]),
        h.ul([h.Class('space-y-1')], addresses.map(address => h.li([h.Key(address.key), h.Class('flex flex-wrap items-center gap-x-2 text-sm')], [
          h.span([h.Class('text-xs text-muted dark:text-muted')], [address.label]),
          isPublic
            ? h.a([h.Href(address.url), h.Target('_blank'), h.Rel('noopener noreferrer'), h.Class(LINK)], [address.url, glyph(h, 'externalLink', 'size-[11px]')])
            : h.span([h.Class('font-mono text-xs text-muted')], [address.url]),
        ]))),
      ]),
      isPublic ? null : h.p([h.Class('text-xs text-muted dark:text-muted')], [t('spaceSettings.publication.needsPublic')]),
      toggle(h, {
        id: 'settings-indexing', label: t('publish.indexing'), hint: t('publish.indexingHint'), checked: response.settings.indexing,
        disabled: !isPublic || model.publicSaving, onChange: Message.ChangedPublication({ patch: { indexing: !response.settings.indexing } }),
      }),
      h.div([], [
        select(h, {
          id: 'settings-primary-host', label: t('publish.primaryHost'), value: response.settings.primaryHost, className: 'w-full max-w-sm', isDisabled: !isPublic || model.publicSaving,
          // The kit select has no disabled option: an address the space does not have is left out, unless it is the chosen one.
          options: PRIMARY_HOSTS.filter(host => host === response.settings.primaryHost || (host !== 'subdomain' || response.urls.subdomain) && (host !== 'domain' || response.urls.domain))
            .map(host => ({ value: host, label: t(PRIMARY_HOST_LABEL[host]) })),
          onChange: value => Message.ChangedPublication({ patch: { primaryHost: PRIMARY_HOSTS.find(host => host === value) ?? response.settings.primaryHost } }),
        }),
        h.p([h.Class('mt-1 text-xs text-muted dark:text-muted')], [t('publish.primaryHostHint')]),
      ]),
    ]),
  ]);
};
