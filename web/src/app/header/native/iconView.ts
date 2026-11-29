import { type Html, type HtmlBuilder } from 'foldkit/html';
import { clickAndMark, typingMark } from './agentMarks';
import { defineView } from 'foldkit/submodel';
import { EMOJI_CATEGORIES, EMOJI_NAMES, filterEmoji } from '../../../emoji/names';
import { icon } from '../../sidebar/page/icons';
import { translate, type T } from '../../sidebar/page/viewTypes';
import { seedFavorites } from '../../../emoji/favorites';
import { IconPanel } from './bellMount';
import { ICON_TRIGGER, shownIcon } from './iconUpdate';
import { Message } from './message';
import { type Model } from './model';

type H = HtmlBuilder<Message>;

const INPUT = 'w-full rounded border border-border bg-surface px-2 py-1 text-sm text-foreground outline-none focus:border-border';

const cell = (h: H, t: T, emoji: string, selected: boolean, favorite: boolean): Html => h.div([h.Key(emoji), h.Class('group relative')], [
  h.button([h.Type('button'), ...clickAndMark(h, Message.IconPicked({ emoji })), h.AriaLabel(emoji), h.Title(EMOJI_NAMES[emoji] ?? ''),
    h.Class(`flex h-8 w-8 items-center justify-center rounded text-lg hover:bg-surface-muted ${selected ? 'bg-surface-muted' : ''}`)], [emoji]),
  h.button([h.Type('button'), ...clickAndMark(h, Message.FavoriteToggled({ emoji })), h.AriaLabel(t(favorite ? 'pageChrome.emojiPicker.removeFavorite' : 'pageChrome.emojiPicker.addFavorite', { emoji })), h.AriaPressed(favorite ? 'true' : 'false'),
    h.Class(`absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full text-[10px] leading-none ${favorite ? 'text-warning opacity-100' : 'text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`)], [favorite ? '★' : '☆']),
]);

const section = (h: H, key: string, label: string, cells: ReadonlyArray<Html>): Html => h.div([h.Key(key), h.Class('mb-1 last:mb-0')], [
  h.div([h.Class('px-1 pb-0.5 pt-1 text-[11px] font-medium text-muted')], [label]),
  h.div([h.Class('grid grid-cols-8 gap-0.5')], cells),
]);

/** The page's icon: its emoji, or a smiley while it has none. The button opens the picker. */
export const iconView = defineView<Model, Message, { locale: string }>((model, { locale }, h: H): Html => {
  const target = model.context.icon;

  if (!target) return h.span([h.Key('icon-none')], []);
  const t = translate(locale);
  const shown = shownIcon(model);
  const state = model.icon;
  const favorites = state.favorites ?? seedFavorites(undefined);
  const favoriteList = filterEmoji(state.query, favorites);
  const categories = EMOJI_CATEGORIES.map(category => ({ ...category, emojis: filterEmoji(state.query, category.emojis) })).filter(category => category.emojis.length > 0);

  return h.div([h.Key('icon'), h.Class('relative shrink-0')], [
    h.button([h.Id(ICON_TRIGGER), h.Type('button'), h.AriaLabel(t('pageChrome.icon')), h.Title(t('pageChrome.icon')), h.AriaHasPopup('true'), h.AriaExpanded(state.open), ...clickAndMark(h, Message.IconToggled()),
      h.Class('inline-flex items-center justify-center rounded-md p-1.5 text-muted hover:bg-surface-muted max-md:min-h-10 max-md:min-w-10')],
    [shown ? h.span([h.Class('text-base leading-none')], [shown]) : icon(h, 'smile', 'size-[15px]')]),
    ...(state.open ? [h.div([h.Key('panel'), h.Role('dialog'), h.AriaLabel(t('pageChrome.icon')), h.Style({ visibility: 'hidden' }), h.OnMount(IconPanel({ buttonId: ICON_TRIGGER })),
      h.Class('absolute z-[80] w-80 rounded-lg border border-border bg-surface text-sm text-foreground shadow-lg')], [
      h.div([h.Class('p-1.5 pb-1')], [h.input([h.Type('text'), h.Autofocus(true), h.Value(state.query), h.Placeholder(t('pageChrome.emojiPicker.search')), h.AriaLabel(t('pageChrome.emojiPicker.search')),
        h.OnInput(value => Message.IconQuery({ value })), typingMark(h, 'IconQuery'), h.Class(INPUT)])]),
      h.div([h.Class('max-h-72 overflow-y-auto px-1.5 pb-1')], [
        ...(favoriteList.length > 0 ? [section(h, 'favorites', t('pageChrome.emojiPicker.favorites'), favoriteList.map(emoji => cell(h, t, emoji, shown === emoji, true)))] : []),
        ...categories.map(category => section(h, category.key, t(`pageChrome.emojiPicker.categories.${category.key}`), category.emojis.map(emoji => cell(h, t, emoji, shown === emoji, favorites.includes(emoji))))),
        ...(favoriteList.length === 0 && categories.length === 0 ? [h.p([h.Class('px-1 py-4 text-center text-xs text-muted')], [t('pageChrome.emojiPicker.nothingFound')])] : []),
      ]),
      // A form, so that Enter that ends an IME composition does not pick a half-typed emoji.
      h.form([h.Class('border-t border-border p-1.5'), h.OnSubmit(Message.IconCustomSubmitted())], [h.input([h.Type('text'), h.Value(state.custom), h.Placeholder(t('pageChrome.emojiPicker.custom')), h.AriaLabel(t('pageChrome.emojiPicker.custom')),
        h.OnInput(value => Message.IconCustom({ value })), h.Class(INPUT)])]),
      ...(shown ? [h.div([h.Class('border-t border-border p-1')], [h.button([h.Type('button'), ...clickAndMark(h, Message.IconCleared()), h.Class('w-full rounded px-2 py-1.5 text-left text-xs text-muted hover:bg-surface-muted')], [t('pageChrome.emojiPicker.clear')])])] : []),
    ])] : []),
  ]);
});
