import { Effect, Option, Schema } from 'effect';
import { Mount } from 'foldkit';
import { type Document, type HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import { BOARD_PALETTE } from '../../../diagrams/boardPalette';
import { Message as BoardMessage } from '../../../diagrams/native/model';
import { resolveAuthedIdentity } from '../../collabIdentity';
import { createRoot } from 'react-dom/client';
import { headerDialogs, headerSubmodels } from './headerSubmodels';
import { dialogsView as sidebarDialogsView, view as sidebarView } from '../../sidebar/page/view';
import { view as switcherView } from '../../switcher/page/view';
import { screenContent } from './screensView';
import { agentPanel, stagedCount } from './agentPanel';
import { tourPanel } from './tourPanel';
import { type IslandBridge } from './bridge';
import { Message } from './message';
import { type Model } from './model';
import { ReactIsland } from './ReactIsland';
import type { SessionResources } from '../session/resources';
import { SIDEBAR_DEFAULT_WIDTH, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH, nextWidthForKey } from '../../sidebar/sidebarWidth';
import { Message as ShellMessage } from '../shell/model';
import { shellSpace } from '../shell/route';
import { createResizeMount } from '../shell/resize';
import { bannerView } from '../shell/bannerView';
import { headerView } from '../shell/headerView';
import { mountPresence } from '../shell/presenceMount';
import { presencePanel } from '../shell/presenceView';
import { BridgeEvent, type ShellSlot as ShellSlotName } from './bridge';
import { localBoardPermission } from './boardPermission';
import { exportButtons } from './boardExportView';
import { laserButton } from './boardLaserView';
import { boardHint } from './boardHintView';
import { boardTools } from './boardToolsView';
import { boardHelp } from './boardHelpView';
import { elementListButton, elementListPanel } from './boardElementsView';
import { createBoardCanvasMount } from './boardCanvasMount';
import { createBoardHelpMount } from './boardHelpMount';
import { createBoardConnectMount } from './boardConnectMount';
import { createBoardDeleteMount } from './boardDeleteMount';
import { createBoardDuplicateMount } from './boardDuplicateMount';
import { createBoardLinkMount } from './boardLinkMount';
import { createBoardStickyMount } from './boardStickyMount';
import { stickyPalette } from './boardStickyView';
import { interceptNativeLink } from './nativeLink';
import { pageOf } from '../../spaceHome/page/rules';

/** The native screens that draw inside the space shell's main area. */
const IN_SHELL: ReadonlySet<string> = new Set(['NativeBoard', 'Folder', 'SpaceHome', 'SpaceSettings', 'Tours']);


export const makeView = (bridge: IslandBridge, resources: SessionResources, instance: string) => {
  const Root = Mount.define('ReactApplicationRoot', {
    messages: [Message.EffectFinished],
    execute: ({ element }) => Effect.gen(function* () {
      yield* Effect.acquireRelease(
        Effect.sync(() => { const root = createRoot(element); root.render(<ReactIsland bridge={bridge} resources={resources} instance={instance} />); return root; }),
        root => Effect.sync(() => root.unmount()),
      );
      return Message.EffectFinished();
    }),
  });
  const Slot = Mount.define('ReactRouteSlot', {
    messages: [Message.EffectFinished],
    execute: ({ element }) => Effect.gen(function* () {
      if (!(element instanceof HTMLElement)) return Message.EffectFinished();
      yield* Effect.acquireRelease(Effect.sync(() => bridge.attach(element)), release => Effect.sync(release));
      return Message.EffectFinished();
    }),
  });
  const NativeSlot = Mount.define('NativeRouteSlot', {
    args: { lifetime: Schema.Number, branch: Schema.Number, reporter: Schema.Number, pathname: Schema.String },
    messages: [Message.EffectFinished],
    execute: ({ element, lifetime, branch, reporter, pathname }) => Effect.gen(function* () {
      if (!(element instanceof HTMLElement)) return Message.EffectFinished();
      yield* Effect.acquireRelease(Effect.sync(() => {
        const release = bridge.attachNative(element, lifetime, branch, reporter, pathname);
        element.addEventListener('click', interceptNativeLink, true);
        return () => { element.removeEventListener('click', interceptNativeLink, true); release(); };
      }), release => Effect.sync(release));
      return Message.EffectFinished();
    }),
  });
  const BoardCanvas = createBoardCanvasMount(bridge);
  const BoardHelp = createBoardHelpMount(bridge);
  const BoardConnect = createBoardConnectMount(bridge);
  const BoardDelete = createBoardDeleteMount(bridge);
  const BoardDuplicate = createBoardDuplicateMount(bridge);
  const Link = createBoardLinkMount(bridge);
  const BoardSticky = createBoardStickyMount(bridge);
  const ShellSlot = Mount.define('ReactShellSlot', {
    args: { slot: Schema.Literals(['assistant', 'properties', 'content', 'history']), generation: Schema.Number, lifetime: Schema.Number, routeLifetime: Schema.NullOr(Schema.Number) },
    messages: [Message.EffectFinished],
    execute: ({ element, slot, generation, lifetime, routeLifetime }) => Effect.gen(function* () {
      if (!(element instanceof HTMLElement)) return Message.EffectFinished();
      yield* Effect.acquireRelease(Effect.sync(() => bridge.attachShellSlot(slot, element, generation, lifetime, routeLifetime)), release => Effect.sync(release));
      return Message.EffectFinished();
    }),
  });
  const ShellFrame = Mount.define('NativeShellFrame', {
    args: { generation: Schema.Number, lifetime: Schema.Number },
    messages: [Message.EffectFinished],
    execute: ({ element, generation, lifetime }) => Effect.gen(function* () {
      if (!(element instanceof HTMLElement)) return Message.EffectFinished();
      yield* Effect.acquireRelease(Effect.sync(() => bridge.attachShellFrame(element, generation, lifetime)), release => Effect.sync(release));
      return Message.EffectFinished();
    }),
  });
  const FocusRename = Mount.define('FocusBreadcrumbRename', {
    args: { generation: Schema.Number, lifetime: Schema.Number },
    messages: [Message.EffectFinished],
    execute: ({ element, generation, lifetime }) => Effect.sync(() => {
      if (element instanceof HTMLElement && bridge.isRouteCurrent(generation, 'Authenticated', lifetime)) element.focus();
      return Message.EffectFinished();
    }),
  });
  const Presence = Mount.define('ShellPresencePanel', {
    args: { generation: Schema.Number, lifetime: Schema.Number },
    messages: [Message.EffectFinished],
    execute: ({ element, generation, lifetime }) => Effect.gen(function* () {
      if (!(element instanceof HTMLElement)) return Message.EffectFinished();
      yield* Effect.acquireRelease(Effect.sync(() => mountPresence(element, bridge, generation, lifetime)), release => Effect.sync(release));
      return Message.EffectFinished();
    }),
  });
  const Resize = createResizeMount(bridge);
  return (model: Model, h: HtmlBuilder<Message>): Document => {
    const child = model.child;
    // These screens draw inside the shell's main area. A space home with a root page sits under that page, so it takes only the height it needs.
    const inShell = IN_SHELL.has(child._tag);
    const underPage = child._tag === 'SpaceHome' && pageOf(child.model) !== null;
    let content = null;
    if (model.session || child._tag === 'Invite') content = screenContent(model, h);
    if (child._tag === 'NativeBoard' && model.session && model.auth.phase._tag === 'Authenticated') {
      const board = child.model;
      const generation = model.session.reporter;
      const t = i18next.getFixedT(model.locale, 'app');
      const send = (message: BoardMessage) => Message.Bridge({ event: BridgeEvent.NativeBoard({
        generation, lifetime: child.lifetime, attempt: board.attempt, message,
      }) });
      const identity = resolveAuthedIdentity(model.auth.phase.state.user, BOARD_PALETTE);
      const editorUrl = `/s/${encodeURIComponent(board.space)}/p/${encodeURIComponent(board.page?.id ?? board.pageId)}`;
      const writable = board.page?.permission === 'edit' &&
        (board.page.source !== 'local' || localBoardPermission(model, board.space) === 'edit');
      const editing = board.status === 'ready' && !board.fontsPending && writable && board.mode === 'edit' && !board.modeRequest;
      const modeButton = (mode: 'view' | 'edit') => h.button([
        h.Type('button'), h.OnClick(send(BoardMessage.SetMode({ mode }))), h.AriaPressed(String(board.mode === mode)),
        h.Class('rounded px-2 py-1 aria-pressed:bg-accent aria-pressed:text-accent-foreground'),
      ], [String(t(`routes.nativeBoard.${mode}`))]);
      content = h.div([h.DataAttribute('native-board', ''), h.Class('flex h-full min-h-0 flex-col')], [
        h.div([h.Class('flex items-center gap-3 overflow-x-auto border-b border-border px-4 py-2 text-sm')], [
          h.span([], [String(t('routes.nativeBoard.preview'))]),
          h.a([h.Href(editorUrl), h.OnClick(Message.UrlRequested({ url: editorUrl, external: false, lifetime: child.lifetime })),
            h.Class('underline underline-offset-2')], [String(t('routes.nativeBoard.openEditor'))]),
          board.status === 'ready' ? exportButtons(h, board, send, t) : null,
          board.status === 'ready' ? elementListButton(h, board, send, t) : null,
          board.status === 'ready' ? laserButton(h, board, send, t) : null,
          board.status === 'ready' && writable ? h.div([h.Class('ml-auto flex gap-1')], [modeButton('view'), modeButton('edit')]) : null,
        ]),
        board.status === 'ready' ? boardHelp(h, t, editing, BoardHelp({ generation, lifetime: child.lifetime, attempt: board.attempt })) : null,
        editing ? boardTools(h, board, send, t,
          BoardDelete({ generation, lifetime: child.lifetime, attempt: board.attempt }),
          BoardDuplicate({ generation, lifetime: child.lifetime, attempt: board.attempt })) : null,
        editing ? stickyPalette(h, board, t, color => BoardSticky({ generation, lifetime: child.lifetime, attempt: board.attempt, color })) : null,
        elementListPanel(h, board, send, t, (target, focus) => BoardConnect({ generation, lifetime: child.lifetime, attempt: board.attempt, target, focus }),
          (id, href) => Link({ generation, lifetime: child.lifetime, attempt: board.attempt, id, href })),
        board.page?.permission === 'unavailable' ? h.p([h.Class('px-4 py-2 text-sm text-muted'), h.Attribute('role', 'status')], [
          String(t('routes.nativeBoard.permissionUnavailable')), ' ', h.button([h.Type('button'),
            h.OnClick(send(BoardMessage.RetryPermission())), h.Class('underline underline-offset-2')], [String(t('routes.nativeBoard.retry'))]),
        ]) : null,
        board.notice ? h.p([h.Class('px-4 py-2 text-sm text-muted'), h.Attribute('role', 'status'), h.AriaLive('polite')],
          [String(t(`routes.nativeBoard.notice.${board.notice}`, { characters: board.missingGlyphs.map(value =>
            [...value].map(character => `U+${character.codePointAt(0)?.toString(16).toUpperCase().padStart(4, '0')}`).join(' ')).join(', ') }))]) : null,
        board.status === 'failed' ? h.div([h.Class('p-4 text-sm text-danger'), h.Attribute('role', 'alert')], [
          String(t('routes.nativeBoard.failed')), ' ', h.button([h.Type('button'), h.OnClick(send(BoardMessage.Retry())),
            h.Class('underline underline-offset-2')], [String(t('routes.nativeBoard.retry'))]),
        ]) : null,
        board.status === 'loadingPage' || board.status === 'loadingScene' || board.fontsPending
          ? h.p([h.Class('px-4 py-2 text-sm text-muted'), h.Attribute('role', 'status')],
            [String(t(board.status === 'ready' ? 'routes.nativeBoard.fontsLoading' : 'routes.nativeBoard.loading'))]) : null,
        board.status === 'ready' && writable && board.newBoardHint ? boardHint(h, t) : null,
        board.page && board.status !== 'failed' ? h.canvas([
          h.Key(`board-canvas-${board.attempt}`), h.Class('min-h-0 w-full flex-1 touch-none'),
          h.AriaLabel(String(t('routes.nativeBoard.canvas'))), h.Attribute('aria-description', String(t('routes.nativeBoard.canvasKeys'))), h.Tabindex(0),
          h.OnKeyDownSelfPreventDefault((key, modifiers) => {
            if (editing && key === 'Escape' && !modifiers.altKey && !modifiers.metaKey && !modifiers.ctrlKey && board.gesture) {
              return Option.some(send(BoardMessage.PointerCancel({ pointerId: board.gesture.pointerId })));
            }
            if (!editing || modifiers.altKey || !(modifiers.metaKey || modifiers.ctrlKey)) return Option.none();
            const lower = key.toLowerCase();
            if (lower === 'z') return Option.some(send(modifiers.shiftKey ? BoardMessage.Redo() : BoardMessage.Undo()));
            if (lower === 'y' && !modifiers.shiftKey) return Option.some(send(BoardMessage.Redo()));
            return Option.none();
          }),
          h.OnMount(BoardCanvas({ generation, lifetime: child.lifetime, branch: model.branch, pathname: model.location.pathname,
            pageId: board.pageId, space: board.space, attempt: board.attempt, identity })),
        ], []) : null,
      ]);
    }
    // The invite route is public: there is no session to lease the slot to, so its screen draws in a plain frame.
    const native = child._tag === 'Invite' ? h.div([h.Key(`invite-${child.lifetime}`), h.Class('h-full')], [content]) : child._tag !== 'None' && model.session ? h.div([
      h.Key(`native-${child.lifetime}`), h.Class(content === null || underPage ? '' : 'h-full'), h.Hidden(true),
      h.OnMount(NativeSlot({ lifetime: child.lifetime, branch: model.branch, reporter: model.session.reporter, pathname: model.location.pathname })),
    ], [content]) : null;
    const shell = model.session && shellSpace(model.route) ? (() => {
      const generation = model.session.reporter;
      const lifetime = model.shell.lifetime;
      const action = (message: ShellMessage) => Message.Bridge({ event: BridgeEvent.Shell({ generation, routeLifetime: model.routeLifetime, message }) });
      const slot = (name: ShellSlotName, className = '') => {
        const routeLifetime = ['desktop', 'mobile'].includes(name) ? model.routeLifetime : null;
        return h.div([
          h.Key(routeLifetime === null ? name : `${name}-${routeLifetime}`), h.Class(className),
          ...(name === 'properties' ? [h.DataAttribute('header-properties-slot', '')] : []),
          ...(routeLifetime === null ? [] : [h.DataAttribute('sotai-route-control', '')]),
          h.OnMount(ShellSlot({ slot: name, generation, lifetime, routeLifetime })),
        ], []);
      };
      const t = i18next.getFixedT(model.locale, 'app');
      const resize = h.div([h.Class('hidden md:block')], [h.div([
        h.Role('separator'), h.AriaOrientation('vertical'), h.AriaLabel(String(t('sidebar.resizeHandle.label'))),
        h.AriaValuenow(Math.round(model.shell.width)), h.AriaValuemin(SIDEBAR_MIN_WIDTH), h.AriaValuemax(SIDEBAR_MAX_WIDTH),
        h.Tabindex(0), h.Title(String(t('sidebar.resizeHandle.title'))),
        h.OnMount(Resize({ generation, lifetime })),
        h.OnDoubleClick(action(ShellMessage.SetWidth({ width: SIDEBAR_DEFAULT_WIDTH }))),
        h.OnKeyDownPreventDefault(key => Option.fromNullOr(nextWidthForKey(model.shell.width, key))
          .pipe(Option.map(width => action(ShellMessage.SetWidth({ width }))))),
        h.Class('absolute inset-y-0 -right-0.5 z-10 w-1.5 cursor-col-resize touch-none select-none focus:outline-none'),
      ], [h.div([h.Class('mx-auto h-full w-px bg-transparent transition-colors hover:bg-surface-muted dark:hover:bg-surface-muted')], [])])]);
      return h.div([h.Key(`shell-${generation}-${lifetime}`), h.DataAttribute('sotai-shell', ''), h.Hidden(true),
        h.OnMount(ShellFrame({ generation, lifetime })), h.Class('flex h-full overflow-hidden bg-surface dark:bg-background')], [
        model.shell.mobileOpen ? h.div([
          h.Key('backdrop'), h.Class('fixed inset-0 z-40 bg-overlay md:hidden'), h.AriaHidden(true),
          h.OnClick(action(ShellMessage.CloseMobile())),
        ], []) : null,
        h.aside([
          h.Key('sidebar'), h.DataAttribute('sotai-sidebar', ''), h.Style({ '--sidebar-w': `${model.shell.width}px` }),
          h.Class(`flex h-full flex-col border-r border-border bg-surface-muted dark:border-border dark:bg-background ${model.shell.collapsed ? 'md:hidden' : 'md:flex'} max-md:fixed max-md:inset-y-0 max-md:z-50 max-md:w-[85vw] max-md:max-w-80 max-md:bg-surface max-md:shadow-xl max-md:transition-[left] max-md:duration-200 max-md:ease-out dark:max-md:bg-background ${model.shell.mobileOpen ? 'max-md:left-0 max-md:visible' : 'max-md:-left-full max-md:invisible'} md:relative md:w-[var(--sidebar-w)] md:shrink-0`),
        ], [model.sidebar ? h.submodel({
          slotId: `sidebar-${model.sidebar.lifetime}`, view: sidebarView, model: model.sidebar.model,
          viewInputs: { locale: model.locale, assistant: () => slot('assistant') },
          toParentMessage: message => Message.Sidebar({ generation, lifetime, message }),
        }) : null, resize]),
        h.div([h.Key('main-column'), h.Class('flex min-w-0 flex-1 flex-col')], [
          bannerView(model, h), headerView(model, shellSpace(model.route)!, generation, h, slot,
            h.OnMount(FocusRename({ generation, lifetime: model.routeLifetime })), headerSubmodels(model, h, generation, lifetime, slot)),
          h.main([h.DataAttribute('sotai-main', ''), h.Tabindex(-1), h.Class('min-h-0 min-w-0 flex-1 overflow-y-auto focus:outline-none')], [slot('content', 'contents'), inShell ? native : null]),
          tourPanel(model, h),
          agentPanel(model, h),
        ]),
        presencePanel(model, generation, h, h.OnMount(Presence({ generation, lifetime: model.routeLifetime }))),
        headerDialogs(model, h, generation, lifetime, slot),
        model.sidebar ? h.submodel({ slotId: `sidebar-dialogs-${model.sidebar.lifetime}`, view: sidebarDialogsView, model: model.sidebar.model, viewInputs: { locale: model.locale, staged: stagedCount(model, 'sidebar') }, toParentMessage: message => Message.Sidebar({ generation, lifetime, message }) }) : null,
      ]);
    })() : null;
    const openSwitcher = model.switcher;
    const switcher = openSwitcher && openSwitcher.model.subject === model.session?.subject && (model.shell.searchOpen || !openSwitcher.model.palette.dialog.isOpen) ? h.submodel({
      slotId: `switcher-${openSwitcher.lifetime}`, view: switcherView, model: openSwitcher.model,
      viewInputs: { t: (key: string, values?: Record<string, unknown>) => String(i18next.getFixedT(openSwitcher.model.locale, 'app')(key, values)) },
      toParentMessage: message => Message.Switcher({ lifetime: openSwitcher.lifetime, message }),
    }) : null;
    return {
      title: model.session && bridge.getSnapshot().retiredGeneration === model.session.reporter ? model.brand : model.title,
      lang: model.siteLanguage ?? model.language,
      body: h.div([h.DataAttribute('sotai-application', ''), h.Tabindex(-1), h.Class('h-full focus:outline-none')], [
        h.div([h.Style({ display: 'contents' }), h.OnMount(Root())], []),
        h.div([h.Style({ display: 'contents' }), h.OnMount(Slot())], []),
        shell,
        inShell ? null : native,
        switcher,
      ]),
    };
  };
};
