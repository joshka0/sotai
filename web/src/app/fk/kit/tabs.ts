import { type Bundle, type Message as TabsMessage, type Model } from '@foldkit/ui/tabs';
import { type Html, type HtmlBuilder } from 'foldkit/html';

export type TabsConfig<Message, Value extends string> = Readonly<{
  bundle: Bundle<Value>;
  model: Model;
  toParentMessage: (message: TabsMessage) => Message;
  tabs: ReadonlyArray<Value>;
  selected: Value;
  ariaLabel: string;
  tabLabel: (value: Value) => string;
  tabCount?: (value: Value) => number | undefined;
  /** Content before a tab's label, such as an icon. */
  tabLeading?: (value: Value) => Html | null;
  /** Content after a tab, in the tab list but outside the tab button, such as a menu. */
  tabTrailing?: (value: Value) => Html | null;
  isTabDisabled?: (value: Value) => boolean;
}>;

/** The kit tab strip: HeroUI's secondary tabs on Foldkit's tabs (roving focus, arrow keys). The caller shows the content. */
export const tabs = <Message, Value extends string>(h: HtmlBuilder<Message>, config: TabsConfig<Message, Value>): Html | null =>
  h.submodel({
    slotId: config.model.id,
    model: config.model,
    view: config.bundle.view,
    toParentMessage: config.toParentMessage,
    viewInputs: {
      tabs: config.tabs,
      selectedValue: config.selected,
      ariaLabel: config.ariaLabel,
      ...(config.isTabDisabled === undefined ? {} : { isTabDisabled: config.isTabDisabled }),
      toView: ({ tablist, tabs: rendered }) => h.div([h.Class('tabs tabs--secondary w-fit'), h.DataAttribute('slot', 'tabs'), h.DataAttribute('orientation', 'horizontal')], [
        h.div([...tablist, h.Class('tabs__list'), h.DataAttribute('slot', 'tabs-list'), h.DataAttribute('orientation', 'horizontal')], rendered.flatMap(tab => {
          const count = config.tabCount?.(tab.value);
          const trailing = config.tabTrailing?.(tab.value);
          const leading = config.tabLeading?.(tab.value);

          return [h.button([
            ...tab.tab,
            h.Key(tab.value),
            h.Class('tabs__tab whitespace-nowrap'),
            h.DataAttribute('slot', 'tabs-tab'),
            ...(tab.isActive ? [h.DataAttribute('selected', 'true')] : []),
            ...(tab.isDisabled ? [h.DataAttribute('disabled', 'true')] : []),
          ], [
            ...(leading ? [leading] : []),
            config.tabLabel(tab.value),
            ...(count === undefined ? [] : [h.span([h.Class('ml-1.5 text-muted')], [String(count)])]),
            ...(tab.isActive ? [h.span([h.Class('tabs__indicator'), h.DataAttribute('slot', 'tabs-indicator')], [])] : []),
          ]), ...(trailing ? [trailing] : [])];
        })),
      ]),
    },
  });
