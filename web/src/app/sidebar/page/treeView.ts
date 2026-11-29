import { AGENT_FOLDER } from '@shared/contracts';
import { type Html } from 'foldkit/html';
import { agentEntries } from './entries';
import { icon } from './icons';
import { menuPanel, trigger } from './menuView';
import { Message } from './message';
import { type Model } from './model';
import { rows } from './rowView';
import { agentNodes, canEdit, canManage, guestEntryMap, topNodes } from './selectors';
import { TreeEvents } from './treeMount';
import { type H, type T } from './viewTypes';
import { msgMark } from './agentMarks';

const NO_GUEST: ReadonlyMap<string, never> = new Map<string, never>();

const localIds = (model: Model): ReadonlySet<string> => new Set(model.localPages.map(page => page.id));

/** The page tree: a loading line, an error with Retry, an empty state, or the rows. */
export const pageTree = (h: H, t: T, model: Model): Html => {
  const shown = model.shown;

  if (!shown || !model.stored) {
    return model.treeStatus === 'error'
      ? h.div([h.Class('px-3 py-2 text-sm text-danger')], [t('sidebar.tree.loadFailed'), ' ', h.button([h.Type('button'), h.OnClick(Message.RetriedTree()), msgMark(h, Message.RetriedTree()), h.Class('underline underline-offset-2')], [t('auth.retry')])])
      : h.div([h.Role('status'), h.Class('px-3 py-2 text-sm text-muted')], [t('sidebar.tree.loading')]);
  }

  const nodes = topNodes(shown);

  if (nodes.length === 0) return h.div([h.Class('px-3 py-6 text-center text-sm text-muted')], [t('sidebar.tree.empty')]);

  return h.div([h.Key('tree'), h.Class('flex flex-col gap-0.5'), h.OnMount(TreeEvents({ scope: 'tree' }))],
    rows(h, { model, scope: 'tree', expanded: new Set(model.stored.expanded), canEdit: canEdit(model), localIds: localIds(model), guest: guestEntryMap(model) }, nodes, 0));
};

/** The `.agent` section: admin only, closed at first, with its own create menu and the full row actions. */
export const agentSection = (h: H, t: T, model: Model): Html | null => {
  const stored = model.stored;

  if (!canManage(model) || !stored) return null;
  const open = stored.agentOpen;
  const nodes = model.shown ? agentNodes(model.shown) : [];
  const menuOpen = model.popup?._tag === 'AgentAdd';

  return h.div([h.Key('agent'), h.Class('mt-2')], [
    h.div([h.Class('group flex items-center gap-1.5 rounded-md px-1 py-1.5 text-sm text-muted hover:bg-surface-muted')], [
      h.button([
        h.Type('button'), h.AriaExpanded(open), h.Title(t('sidebar.agent.hint')), h.AriaLabel(`${AGENT_FOLDER} — ${t('sidebar.agent.hint')}`), h.OnClick(Message.ToggledAgent()), msgMark(h, Message.ToggledAgent()),
        h.Class('flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-accent'),
      ], [
        icon(h, open ? 'chevronDown' : 'chevronRight', 'size-[13px] shrink-0 opacity-60'), icon(h, 'bot', 'size-3.5 shrink-0 opacity-70'),
        h.span([h.Class('min-w-0 flex-1 truncate font-medium')], [AGENT_FOLDER]),
      ]),
      h.span([h.Class('ml-auto shrink-0 opacity-0 focus-within:opacity-100 group-hover:opacity-100')], [
        trigger(h, { id: 'sidebar-agent-add-trigger', label: t('sidebar.tree.addPage'), open: menuOpen, popup: { _tag: 'AgentAdd' }, icon: 'plus', className: 'size-6 max-md:size-10' }),
        ...(menuOpen ? [menuPanel(h, { id: 'sidebar-agent-add-menu', label: t('sidebar.tree.addPage'), buttonId: 'sidebar-agent-add-trigger', entries: agentEntries(t) })] : []),
      ]),
    ]),
    ...(open ? [h.div([h.Class('flex flex-col gap-0.5')], [
      h.p([h.Class('px-3 pb-1 text-[11px] leading-snug text-muted')], [t('sidebar.agent.about')]),
      ...(model.context.demo ? [h.p([h.Role('note'), h.Class('px-3 pb-1 text-[11px] leading-snug text-warning')], [t('sidebar.agent.demoNote')])] : []),
      nodes.length === 0
        ? h.div([h.Class('px-3 py-1.5 text-xs text-muted')], [t('sidebar.agent.empty')])
        : h.div([h.Key('agent-rows'), h.Class('flex flex-col gap-0.5'), h.OnMount(TreeEvents({ scope: 'agent' }))],
          rows(h, { model, scope: 'agent', expanded: new Set(stored.agentExpanded), canEdit: true, localIds: localIds(model), guest: NO_GUEST }, nodes, 0)),
    ])] : []),
  ]);
};

export const graphLink = (h: H, t: T, model: Model): Html => h.button([
  h.Type('button'), h.OnClick(Message.GraphClicked()), msgMark(h, Message.GraphClicked()), h.Title(t('sidebar.graphHint')), h.AriaLabel(`${t('graph.title')} — ${t('sidebar.graphHint')}`),
  ...(model.context.graphActive ? [h.AriaCurrent('page')] : []),
  h.Class(`mt-0.5 flex w-full items-center gap-1.5 rounded-md px-1 py-1.5 text-left text-sm ${model.context.graphActive ? 'bg-surface-muted font-medium text-foreground' : 'text-muted hover:bg-surface-muted'}`),
], [
  h.span([h.Class('w-[13px] shrink-0'), h.AriaHidden(true)], []), icon(h, 'waypoints', 'size-3.5 shrink-0 opacity-70'),
  h.span([h.Class('min-w-0 flex-1 truncate font-medium')], [t('graph.title')]),
]);

