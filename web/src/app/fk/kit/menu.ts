import { type Bundle, type Model, type Message as MenuMessage } from '@foldkit/ui/menu';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { buttonClass } from './button';

export type MenuConfig<Message, Item extends string> = Readonly<{
  bundle: Bundle<Item>;
  model: Model;
  toParentMessage: (message: MenuMessage) => Message;
  items: ReadonlyArray<Item>;
  itemLabel: (item: Item) => string;
  isDestructive?: (item: Item) => boolean;
  /** A disabled item shows and cannot be chosen. */
  isDisabled?: (item: Item) => boolean;
  /** Wraps the trigger and its list, for a menu that sits inside another element. */
  className?: string;
  triggerLabel: string;
  trigger: Html;
}>;

const ITEM_CLASS = 'kit-menu-item button button--ghost h-auto min-h-0 w-full justify-start gap-2 rounded-md px-2.5 py-1.5 text-left text-sm font-normal';

/** The kit menu: HeroUI's look on Foldkit's menu (focus, arrow keys, type-ahead). */
export const menu = <Message, Item extends string>(h: HtmlBuilder<Message>, config: MenuConfig<Message, Item>): Html | null =>
  h.submodel({
    slotId: config.model.id,
    model: config.model,
    view: config.bundle.view,
    toParentMessage: config.toParentMessage,
    viewInputs: {
      items: config.items,
      ariaLabel: config.triggerLabel,
      buttonContent: config.trigger,
      buttonClassName: buttonClass('ghost', 'md', true),
      backdropClassName: 'fixed inset-0',
      itemsClassName: 'dropdown__popover kit-menu z-50 flex w-max min-w-[190px] max-w-[min(22rem,calc(100vw-1rem))] flex-col p-1 outline-none',
      anchor: { placement: 'bottom-start', gap: 4, padding: 8 },
      ...(config.isDisabled === undefined ? {} : { isItemDisabled: (item: Item) => config.isDisabled?.(item) ?? false }),
      ...(config.className === undefined ? {} : { className: config.className }),
      itemToSearchText: item => config.itemLabel(item),
      itemToConfig: (item, { isActive, isDisabled }) => ({
        className: `${ITEM_CLASS} ${isActive ? 'kit-menu-item--active' : ''} ${isDisabled ? 'opacity-50' : ''} ${config.isDestructive?.(item) ? 'text-danger' : ''}`,
        content: h.span([h.Class('truncate')], [config.itemLabel(item)]),
      }),
    },
  });
