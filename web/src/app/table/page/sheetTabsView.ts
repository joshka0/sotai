import type { Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { icon } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { type H, type Translate } from './viewTypes';

/** The tables of this folder, as tabs. A folder with one table is not yet a workbook, and shows none. */
export const sheetTabs = (h: H, model: Model, t: Translate): Html | null => {
  const workbook = model.workbook;

  if (!workbook || workbook.sheets.length < 2 || model.space === null) return null;
  const space = encodeURIComponent(model.space);

  return h.nav([h.Key('sheet-tabs'), h.AriaLabel(t('sheets.label')), h.Class('flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-2 py-1')], [
    ...workbook.sheets.map(sheet => h.a([
      h.Key(sheet.id), h.Href(`/s/${space}/p/${encodeURIComponent(sheet.id)}`), ...(sheet.id === model.pageId ? [h.AriaCurrent('page')] : []),
      h.Class(`shrink-0 rounded-md px-2 py-1 text-xs ${sheet.id === model.pageId ? 'bg-surface-muted font-medium text-foreground' : 'text-muted hover:text-foreground'}`),
    ], [sheet.title])),
    ...(model.canEdit ? [button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, onClick: Message.ClickedAddSheet(), attributes: [h.AriaLabel(t('sheets.add'))] }, [icon(h, 'plus', 12)])] : []),
    ...(model.sheetFailed ? [h.span([h.Role('alert'), h.Class('text-xs text-danger')], [t('sheets.addFailed')])] : []),
  ]);
};
