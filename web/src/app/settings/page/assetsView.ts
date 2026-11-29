import { type Html } from 'foldkit/html';
import { select } from '../../fk/kit/select';
import { modal } from '../../fk/kit/modal';
import { button } from '../../fk/kit/button';
import { icon } from '../../sidebar/page/icons';
import { formatBytes } from '../appearanceLogic';
import { ASSET_INPUT } from './command';
import { Message } from './message';
import { type Model, type UploadTarget } from './model';
import { SMALL_CAPS, smallButton } from './viewParts';
import { type H, type Translate } from './viewTypes';

const ASSET_ACCEPT = '.png,.jpg,.jpeg,.webp,.gif,.svg,.ico,.woff,.woff2';

/** The one file input of the page. Every upload control opens it, and it names no control of its own. */
export const assetInput = (h: H, t: Translate): Html =>
  h.input([h.Id(ASSET_INPUT), h.Type('file'), h.Attribute('accept', ASSET_ACCEPT), h.Class('hidden'), h.Tabindex(-1), h.AriaHidden(true),
    h.AriaLabel(t('spaceSettings.assets.upload')), h.OnFileChange(files => Message.PickedAsset({ files }))]);

/** "Upload…": picks a file. The name and size are checked when the file arrives, and a name that exists asks before it replaces. */
export const uploadButton = (h: H, model: Model, target: UploadTarget, label: string, t: Translate): Html =>
  smallButton(h, { label: model.uploading && model.uploadTarget === target ? t('ui.pleaseWait') : label, onClick: Message.PressedUpload({ target }), disabled: model.uploading }, icon(h, 'upload', 'size-[13px]'));

/** One of site.json's image fields: choose from the uploaded files, upload a new one, or clear the field. */
export const assetPicker = (h: H, model: Model, config: { id: string; key: 'ogImage' | 'favicon' | 'logo'; label: string; value: string; locked: boolean }, t: Translate): Html => {
  const assets = model.appearance._tag === 'Ready' ? model.appearance.data.assets : [];
  // A name in site.json that is not (or no longer) in the folder still has to show, or the select would lie.
  const missing = config.value !== '' && !assets.some(asset => asset.name === config.value);

  return h.div([], [
    h.div([h.Class('flex flex-wrap items-end gap-1.5')], [
      select(h, {
        id: config.id, label: config.label, value: config.value, className: 'w-full', isDisabled: config.locked,
        options: [{ value: '', label: t('spaceSettings.seo.noImage') }, ...(missing ? [{ value: config.value, label: t('spaceSettings.seo.missingFile', { name: config.value }) }] : []),
          ...assets.map(asset => ({ value: asset.name, label: asset.name }))],
        onChange: value => Message.EditedSite({ key: config.key, value }),
      }),
      ...(config.locked ? [] : [uploadButton(h, model, config.key, t('spaceSettings.seo.upload'), t)]),
      ...(config.value !== '' && !config.locked ? [smallButton(h, { label: t('spaceSettings.seo.remove'), onClick: Message.EditedSite({ key: config.key, value: '' }) })] : []),
    ]),
  ]);
};

/** The files of `.folio/assets/`: what the site stylesheet and the PDF header can refer to by name. */
export const assetsPanel = (h: H, model: Model, t: Translate): Html => {
  const assets = model.appearance._tag === 'Ready' ? model.appearance.data.assets : [];

  return h.section([h.AriaLabelledBy('settings-assets')], [
    h.div([h.Class('mb-2 flex items-center justify-between gap-2')], [
      h.h3([h.Id('settings-assets'), h.Class(SMALL_CAPS)], [t('spaceSettings.assets.title')]),
      uploadButton(h, model, 'assets', t('spaceSettings.assets.upload'), t),
    ]),
    h.p([h.Class('mb-2 text-xs text-muted dark:text-muted')], [t('spaceSettings.assets.hint')]),
    assets.length === 0
      ? h.p([h.Class('text-xs text-muted')], [t('spaceSettings.assets.empty')])
      : h.ul([h.Class('divide-y divide-border rounded-md border border-border text-sm dark:divide-border dark:border-border')], assets.map(asset => h.li([h.Key(asset.name), h.Class('flex items-center gap-2 px-2.5 py-1.5')], [
        h.span([h.Class('min-w-0 flex-1 truncate font-mono text-xs text-foreground dark:text-foreground')], [asset.name]),
        h.span([h.Class('shrink-0 text-xs text-muted')], [formatBytes(asset.size)]),
        h.button([h.Type('button'), h.AriaLabel(t('spaceSettings.assets.deleteLabel', { name: asset.name })), h.OnClick(Message.AskedDelete({ name: asset.name })),
          h.Class('shrink-0 rounded p-1 text-muted hover:bg-surface-muted hover:text-danger dark:hover:bg-surface-muted')], [icon(h, 'trash', 'size-[13px]')]),
      ]))),
  ]);
};

/** The one dialog of the page: Replace a file that exists, or confirm the delete of one. Cancel, Escape and the close button leave everything as it was. */
export const dialogView = (h: H, model: Model, t: Translate): Html | null => {
  const replacing = model.replacing;
  const deleting = model.deleting;
  const name = replacing?.name ?? deleting ?? '';
  const asking = replacing !== null || deleting !== null;

  return modal(h, {
    model: model.dialog, toParentMessage: message => Message.GotDialog({ message }), isOpen: asking, closeLabel: t('ui.close'),
    title: asking ? t(replacing ? 'spaceSettings.assets.replaceTitle' : 'spaceSettings.assets.deleteTitle', { name }) : '',
    description: asking ? t(replacing ? 'spaceSettings.assets.replaceBody' : 'spaceSettings.assets.deleteBody', { name }) : '',
    footer: closeButton => !asking ? [] : [
      button(h, { variant: 'ghost', attributes: closeButton }, [t('ui.cancel')]),
      replacing
        ? button(h, { variant: 'primary', isDisabled: model.uploading, onClick: Message.ConfirmedReplace(), attributes: [h.Autofocus(true)] }, [t('spaceSettings.assets.replace')])
        : button(h, { variant: 'danger', isDisabled: model.deleteBusy, onClick: Message.ConfirmedDelete(), attributes: [h.Autofocus(true)] }, [model.deleteBusy ? t('ui.pleaseWait') : t('ui.delete')]),
    ],
  });
};
