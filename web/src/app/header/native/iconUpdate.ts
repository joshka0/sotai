import { seedFavorites, toggleFavorite } from '../../../emoji/favorites';
import { FocusControl } from './command';
import { LoadFavorites, NotifyIcon, RefreshAfterIcon, SaveFavorite, SaveIcon } from './iconCommand';
import { type Message } from './message';
import { type Model } from './model';
import { type Commands, type Result } from './update';

export const ICON_TRIGGER = 'header-icon-trigger';

/** What the header shows as the page's icon: the pick being saved, else the stored one. */
export const shownIcon = (model: Model): string | null => model.icon.pending ? model.icon.pending.icon : model.context.icon?.icon ?? null;

const shownFavorites = (model: Model): ReadonlyArray<string> => model.icon.favorites ?? seedFavorites(undefined);

/** The page icon menu: search, favourites, categories, any emoji by typing, and Remove icon. Null for a message that is not its own. */
export const iconUpdate = (model: Model, message: Message): Result | null => {
  const icon = model.icon;
  const target = model.context.icon;
  const set = (next: Partial<typeof icon>, commands: Commands = []): Result => ({ model: { ...model, icon: { ...icon, ...next } }, commands });
  const locale = model.context.locale;

  // A pick and a clear show at once, save, and close the menu.
  const save = (next: string | null): Result => !target ? { model }
    : { model: { ...model, icon: { ...icon, pending: { icon: next }, open: false } }, commands: [SaveIcon({ pageId: target.pageId, icon: next, locale }), FocusControl({ id: ICON_TRIGGER })] };

  switch (message._tag) {
    case 'IconToggled': return !target ? { model } : icon.open ? set({ open: false }) : set({ open: true, query: '', custom: '' }, [LoadFavorites()]);
    case 'IconClosed': return icon.open ? set({ open: false }, message.restoreFocus ? [FocusControl({ id: ICON_TRIGGER })] : []) : { model };
    case 'IconQuery': return set({ query: message.value });
    case 'IconCustom': return set({ custom: message.value });
    case 'IconCustomSubmitted': return icon.custom.trim() ? save(icon.custom.trim()) : { model };
    case 'IconPicked': return save(message.emoji);
    case 'IconCleared': return save(null);
    case 'FavoritesLoaded': return set({ favorites: message.emojis });
    case 'FavoriteToggled': {
      const starred = !shownFavorites(model).includes(message.emoji);

      return set({ favorites: toggleFavorite(shownFavorites(model), message.emoji, starred) }, [SaveFavorite({ emoji: message.emoji, starred, locale })]);
    }

    case 'IconSaved': {
      // A result that comes after the person left the page changes nothing and says nothing.
      if (!target || target.pageId !== message.pageId) return { model };

      return message.text === null ? set({}, [RefreshAfterIcon({ pageId: target.pageId, space: target.space })]) : set({ pending: null }, [NotifyIcon({ text: message.text })]);
    }

    default: return null;
  }
};
