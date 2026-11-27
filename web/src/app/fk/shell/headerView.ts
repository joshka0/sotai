import { Option } from 'effect';
import type { Attribute, Html, HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import { BridgeEvent, type ShellSlot } from '../root/bridge';
import { NavigationRequest } from '../root/location';
import { Message as RootMessage } from '../root/message';
import type { Model as RootModel } from '../root/model';
import { Message } from './model';
import { brandView } from './bannerView';
import { presenceTrigger } from './presenceView';
import { agentChip } from '../root/agentPanel';

function icon(h: HtmlBuilder<RootMessage>, kind: 'open' | 'close' | 'search' | 'home' | 'edit'): Html {
  const size = kind === 'search' ? 14 : kind === 'home' ? 13 : kind === 'edit' ? 12 : 17;

  const paths = kind === 'search' ? ['M21 21l-4.35-4.35']
    : kind === 'home' ? ['M3 10 12 3l9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z', 'M9 21v-8h6v8']
    : kind === 'edit' ? ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z']
    : ['M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z', 'M9 3v18', kind === 'open' ? 'm14 9 3 3-3 3' : 'm17 9-3 3 3 3'];

  return h.svg([h.Attribute('xmlns', 'http://www.w3.org/2000/svg'), h.Attribute('viewBox', '0 0 24 24'),
    h.Attribute('width', String(size)), h.Attribute('height', String(size)), h.Attribute('fill', 'none'),
    h.Attribute('stroke', 'currentColor'), h.Attribute('stroke-width', '2'), h.Attribute('stroke-linecap', 'round'),
    h.Attribute('stroke-linejoin', 'round'), h.AriaHidden(true), h.Class(kind === 'edit' ? 'shrink-0 opacity-0 group-hover/crumb:opacity-60 group-focus-visible/crumb:opacity-60' : 'shrink-0')], [
    ...(kind === 'search' ? [h.circle([h.Attribute('cx', '11'), h.Attribute('cy', '11'), h.Attribute('r', '8')], [])] : []),
    ...paths.map(path => h.path([h.Attribute('d', path)], [])),
  ]);
}

export function headerView(model: RootModel, space: string, generation: number, h: HtmlBuilder<RootMessage>,
  slot: (name: ShellSlot, className?: string) => Html, focusRename: Attribute<RootMessage>, native: ReadonlyArray<Html> | null): Html {
  const t = i18next.getFixedT(model.locale, 'app');
  const action = (message: Message) => RootMessage.Bridge({ event: BridgeEvent.Shell({ generation, routeLifetime: model.routeLifetime, message }) });
  const header = model.shell.header;
  const context = model.shell.headerContext;
  const serverPage = !!header?.pageId && !!context && !context.isLocal;
  const canRename = serverPage && !!context?.canEdit && !header?.fileActions;
  const title = model.shell.rename.optimistic ?? header?.title ?? '';
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? navigator.userAgent);
  const toggleLabel = String(t(model.shell.collapsed ? 'header.showSidebar' : 'header.hideSidebar'));
  const searchLabel = String(t('header.searchAndGo'));

  const home = RootMessage.Bridge({ event: BridgeEvent.Navigation({ lifetime: model.routeLifetime,
    request: NavigationRequest.Push({ url: `/s/${space}`, state: null }) }) });

  const crumbs = header ? h.nav([
    h.DataAttribute('sotai-route-control', ''),
    h.AriaLabel(String(t('header.breadcrumbs.label'))),
    h.Class(`flex min-w-0 ${model.shell.rename.editing ? 'flex-1' : 'flex-initial'} items-center gap-1 overflow-hidden text-sm text-muted dark:text-muted`),
  ], [
    h.span([h.Class('hidden min-w-0 shrink-[999] items-center gap-1 overflow-hidden md:flex md:min-w-[3.5rem]')], [
      h.button([h.Type('button'), h.OnClick(home), h.Title(context?.spaceName ?? space), h.AriaLabel(context?.spaceName ?? space),
        h.Class('flex min-w-0 items-center gap-1 rounded px-1 py-0.5 hover:bg-surface-muted hover:text-foreground dark:hover:bg-surface-muted dark:hover:text-foreground')], [
        icon(h, 'home'), h.span([h.Class('max-w-[12ch] truncate')], [context?.spaceName ?? space]),
      ]),
      ...(context?.ancestors ?? []).map(ancestor => h.span([h.Key(ancestor.path), h.Class('flex min-w-0 shrink-[999] items-center gap-1 overflow-hidden')], [
        h.span([h.Class('shrink-0'), h.AriaHidden(true)], ['/']),
        h.button([h.Type('button'), h.Title(ancestor.title), h.OnClick(action(Message.OpenAncestor({ path: ancestor.path }))),
          h.Class('max-w-[16ch] truncate rounded px-1 py-0.5 hover:bg-surface-muted hover:text-foreground dark:hover:bg-surface-muted dark:hover:text-foreground')], [ancestor.title]),
      ])),
      h.span([h.Class('shrink-[999] overflow-hidden'), h.AriaHidden(true)], ['/']),
    ]),
    model.shell.rename.editing ? h.input([
      h.Value(model.shell.rename.draft), h.OnInput(draft => action(Message.EditRename({ draft }))),
      h.OnBlur(action(Message.CommitRename())), h.OnKeyDownPreventDefault(key => key === 'Enter' ? Option.some(action(Message.CommitRename()))
        : key === 'Escape' ? Option.some(action(Message.CancelRename())) : Option.none()),
      focusRename,
      h.Class('min-w-0 flex-auto truncate rounded border border-border bg-surface px-1 py-0.5 font-medium text-foreground outline-none dark:border-border dark:bg-surface dark:text-foreground'),
    ]) : canRename ? h.div([h.Class('flex min-w-0 flex-auto items-center gap-0.5')], [
      native?.[3] ?? null,
      h.button([h.Type('button'), h.OnClick(action(Message.StartRename())), h.Title(String(t('header.breadcrumbs.rename'))),
        h.Class('group/crumb flex min-w-0 flex-auto items-center gap-1 rounded px-1 py-0.5 font-medium text-foreground hover:bg-surface-muted dark:text-foreground dark:hover:bg-surface-muted')], [
        h.span([h.Class('min-w-0 truncate')], [title]), icon(h, 'edit'),
      ]),
    ]) : h.span([h.Class('min-w-0 flex-auto truncate font-medium text-foreground dark:text-foreground'), h.Title(title)], [
      header.icon ? h.span([h.Class('mr-1'), h.AriaHidden(true)], [header.icon]) : null, title,
    ]),
  ]) : h.span([h.Class('text-sm text-muted')], [space]);

  return h.header([h.Class('relative z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3 backdrop-blur dark:border-border dark:bg-background')], [
    brandView(model, h),
    h.button([h.Type('button'), h.DataAttribute('sotai-sidebar-toggle', ''), h.OnClick(action(Message.ToggleSidebar())),
      h.AriaLabel(toggleLabel), h.Title(`${toggleLabel} (${mac ? '⌘B · ⌥T' : 'Ctrl+B · Alt+T'})`),
      h.Class('inline-flex shrink-0 items-center justify-center rounded-md p-1.5 text-muted hover:bg-surface-muted max-md:min-h-10 max-md:min-w-10 dark:hover:bg-surface-muted')], [
      icon(h, model.shell.collapsed ? 'open' : 'close'),
    ]),
    h.div([h.Class('flex min-w-0 flex-1')], [crumbs, slot('properties', 'flex shrink-0 items-center')]),
    native?.[0] ?? null,
    presenceTrigger(model, generation, h),
    native?.[2] ?? null,
    native?.[1] ?? null,
    serverPage ? h.div([h.Class('hidden shrink-0 items-center gap-1 md:flex')], [native?.[4] ?? null]) : null,
    serverPage ? native?.[5] ?? null : null,
    agentChip(model, h),
    h.button([h.Type('button'), h.DataAttribute('tour-search', ''), h.OnClick(action(Message.OpenSearch({ query: '' }))),
      h.AriaLabel(searchLabel), h.Title(searchLabel),
      h.Class('flex h-9 items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-left text-sm text-muted hover:border-border dark:border-border dark:bg-surface dark:hover:border-border max-md:min-h-10 max-md:min-w-10 max-md:shrink-0 max-md:justify-center md:w-full md:min-w-0 md:max-w-[11rem] lg:max-w-[14rem] xl:max-w-[18rem]')], [
      icon(h, 'search'), h.span([h.Class('hidden min-w-0 flex-1 truncate md:inline')], [searchLabel]),
      h.kbd([h.Class('hidden shrink-0 rounded border border-border bg-surface-muted px-1.5 py-0.5 font-sans text-xs text-muted dark:border-border dark:bg-surface-muted md:inline')], [mac ? '⌘K' : 'Ctrl K']),
    ]),
  ]);
}
