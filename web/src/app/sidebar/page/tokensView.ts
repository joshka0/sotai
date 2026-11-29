import { Match } from 'effect';
import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { formatRelativeDate } from '../../history';
import { scopeLabel } from '../../tokens/mcpSnippet';
import { type McpTab } from './accountSchemas';
import { confirmPanel } from './confirm';
import { icon } from './icons';
import { Message } from './message';
import { type Dialogs, type Model } from './model';
import { heldToken, mcpText } from './tokenReveal';
import { TOKEN_NAME_INPUT, canCreate } from './updateTokens';
import { type H, type T } from './viewTypes';

type Tokens = Extract<Dialogs, { _tag: 'Tokens' }>;

const FIELD = 'kit-well h-9 w-full px-3 text-body outline-none placeholder:text-muted disabled:cursor-not-allowed';

const ROW = 'flex items-center gap-2 rounded-md border border-border px-3 py-2';

const ICON_BUTTON = 'shrink-0 rounded p-1.5 text-muted hover:bg-surface-muted hover:text-danger';

const CHIP = 'rounded-full bg-surface-muted px-1.5 py-0.5';

type Entry = Readonly<{ id: string; name: string; scopes: ReadonlyArray<'read' | 'write'>; lastUsedAt: string | null; createdAt: string; from?: string }>;

/** A token or a connected app: its name, scopes, when it was made and when it was last used, and the control that ends it. */
const entryRow = (h: H, t: T, entry: Entry, remove: { label: string; title: string; onClick: Message }): Html => h.li([h.Key(entry.id), h.Class(ROW)], [
  h.div([h.Class('min-w-0 flex-1')], [
    h.div([h.Class('truncate text-sm font-medium text-foreground')], [entry.name]),
    h.div([h.Class('mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted')], [
      ...entry.scopes.map(scope => h.span([h.Key(scope), h.Class(CHIP)], [scopeLabel(scope)])),
      ...(entry.from ? [h.span([], [t('tokens.connected.from', { host: entry.from })])] : []),
      h.span([], [`${entry.from ? '· ' : ''}${t('tokens.createdAt', { date: formatRelativeDate(entry.createdAt) })}`]),
      h.span([], [`· ${entry.lastUsedAt ? t('tokens.lastUsedAt', { date: formatRelativeDate(entry.lastUsedAt) }) : t('tokens.neverUsed')}`]),
    ]),
  ]),
  h.button([h.Type('button'), h.OnClick(remove.onClick), h.AriaLabel(remove.label), h.Title(remove.title), h.Class(ICON_BUTTON)], [icon(h, 'trash', 'size-3.5')]),
]);

const copyButton = (h: H, t: T, dialog: Tokens, what: 'token' | 'snippet'): Html => h.button([
  h.Type('button'), h.OnClick(Message.CopyRequested({ what })), h.AriaLabel(t('ui.copy')), h.Title(t('ui.copy')),
  h.Class('shrink-0 rounded-md border border-border p-1.5 text-muted hover:bg-surface-muted'),
], [dialog.copied === what ? icon(h, 'check', 'size-3.5 text-success') : icon(h, 'copy', 'size-3.5')]);

/** The new token, shown once. It is read from `tokenReveal` here: the Model only says that it is on screen. */
const revealBox = (h: H, t: T, dialog: Tokens): Html => h.div([h.Class('rounded-lg border border-warning bg-warning-muted p-3')], [
  h.p([h.Class('mb-2 text-xs font-medium text-warning')], [t('tokens.revealOnce')]),
  h.div([h.Class('flex items-center gap-2')], [
    h.code([h.Class('min-w-0 flex-1 truncate rounded bg-surface px-2 py-1.5 text-xs text-foreground')], [heldToken() ?? '']),
    copyButton(h, t, dialog, 'token'),
  ]),
  h.button([h.Type('button'), h.OnClick(Message.DismissedReveal()), h.Class('mt-2 text-xs text-warning underline underline-offset-2')], [t('tokens.copiedDismiss')]),
]);

const scopeBox = (h: H, scope: 'read' | 'write', checked: boolean): Html => h.label([h.Class('flex items-center gap-2 text-sm')], [
  h.input([h.Type('checkbox'), h.Checked(checked), h.OnChange(() => Message.ToggledTokenScope({ scope }))]), scopeLabel(scope),
]);

const createForm = (h: H, t: T, form: NonNullable<Tokens['creating']>): Html => h.form([h.Class('flex flex-col gap-3 rounded-md border border-border p-3'), h.OnSubmit(Message.SubmittedToken())], [
  h.label([h.Class('flex flex-col gap-1 text-sm')], [
    h.span([h.Class('text-muted')], [t('tokens.name')]),
    h.input([h.Id(TOKEN_NAME_INPUT), h.Type('text'), h.Value(form.name), h.Required(true), h.Placeholder(t('tokens.namePlaceholder')), h.Disabled(form.busy), h.OnInput(value => Message.EditedTokenName({ value })), h.Class(FIELD)]),
  ]),
  h.div([h.Class('flex gap-4')], [scopeBox(h, 'read', form.read), scopeBox(h, 'write', form.write)]),
  h.div([h.Class('flex justify-end gap-2')], [
    button(h, { variant: 'ghost', isDisabled: form.busy, onClick: Message.CancelledCreateToken() }, [t('ui.cancel')]),
    button(h, { variant: 'primary', isDisabled: form.busy || !canCreate(form), onClick: Message.SubmittedToken() }, [form.busy ? t('tokens.creating') : t('ui.create')]),
  ]),
]);

const connectedApps = (h: H, t: T, model: Model, dialog: Tokens): Html | null => {
  const apps = dialog.connections;

  if (apps === null) return null;

  return h.div([h.Class('border-t border-border pt-3')], [
    h.div([h.Class('mb-1.5 text-sm font-medium text-foreground')], [t('tokens.connected.title')]),
    ...(model.context.demo ? [h.p([h.Class('mb-1.5 text-xs text-warning')], [t('tokens.connected.demoNote')])] : []),
    apps.length === 0 ? h.p([h.Class('text-sm text-muted')], [t('tokens.connected.empty')]) : h.ul([h.Class('flex flex-col gap-1.5')], apps.map(app => entryRow(h, t, {
      id: app.id, name: app.clientName, scopes: app.scopes, lastUsedAt: app.lastUsedAt, createdAt: app.createdAt, from: app.redirectHost,
    }, { label: t('tokens.connected.disconnectNamed', { name: app.clientName }), title: t('tokens.connected.disconnect'), onClick: Message.AskedConfirm({ kind: 'app', id: app.id }) }))),
  ]);
};

const TABS: ReadonlyArray<McpTab> = ['claude-code', 'cursor', 'other'];

/** Three ready connection snippets. The token is in them only while the reveal is open. */
const mcpBlock = (h: H, t: T, dialog: Tokens): Html => {
  const label = (tab: McpTab) => Match.value(tab).pipe(
    Match.when('claude-code', () => 'Claude Code'),
    Match.when('cursor', () => 'Cursor'),
    Match.orElse(() => t('tokens.mcp.tabOther')),
  );

  return h.div([h.Class('border-t border-border pt-3')], [
    h.div([h.Class('mb-1.5 text-sm font-medium text-foreground')], [t('tokens.mcp.title')]),
    h.div([h.Role('tablist'), h.Class('mb-2 flex gap-1 rounded-md bg-surface-muted p-1')], TABS.map(tab => h.button([
      h.Key(tab), h.Type('button'), h.Role('tab'), h.AriaSelected(dialog.tab === tab), h.OnClick(Message.PickedMcpTab({ tab })),
      h.Class(`flex-1 rounded px-2.5 py-1 text-xs font-medium transition-colors ${dialog.tab === tab ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'}`),
    ], [label(tab)]))),
    h.div([h.Class('flex items-start gap-2')], [
      h.pre([h.Class('min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all rounded-md bg-surface-muted p-2 font-mono text-xs text-foreground')], [mcpText(dialog.tab, dialog.reveal)]),
      copyButton(h, t, dialog, 'snippet'),
    ]),
    ...(dialog.tab === 'cursor' ? [h.p([h.Class('mt-1 text-xs text-muted')], [t('tokens.mcp.cursorHint')])] : []),
    ...(dialog.reveal ? [] : [h.p([h.Class('mt-1 text-xs text-muted')], [t('tokens.mcp.replaceHint')])]),
  ]);
};

/** API tokens and connected apps. A token list the server does not have is a quiet "not live" hint, not an error. */
export const tokensBody = (h: H, t: T, model: Model, dialog: Tokens): ReadonlyArray<Html> => {
  if (dialog.list._tag === 'Failed') return [h.p([h.Class('text-sm text-muted')], [t('tokens.notLive')])];
  const tokens = dialog.list._tag === 'Ready' ? dialog.list.value : [];
  const confirm = dialog.confirm;

  const asked = Match.value(confirm).pipe(
    Match.when({ kind: 'token' }, confirm => tokens.find(token => token.id === confirm.id)),
    Match.when({ kind: 'app' }, confirm => dialog.connections?.find(app => app.id === confirm.id)),
    Match.orElse(() => undefined),
  );

  const askedName = asked ? ('clientName' in asked ? asked.clientName : asked.name) : '';

  return [h.div([h.Class('flex flex-col gap-4')], [
    ...(confirm && asked ? [confirm.kind === 'token'
      ? confirmPanel(h, { title: t('tokens.revokeConfirmTitle'), body: t('tokens.revokeConfirmBody', { name: askedName }), confirmLabel: t('tokens.revoke'), cancelLabel: t('ui.cancel'), pending: confirm.pending })
      : confirmPanel(h, { title: t('tokens.connected.confirmTitle'), body: t('tokens.connected.confirmBody', { name: askedName }), confirmLabel: t('tokens.connected.disconnect'), cancelLabel: t('ui.cancel'), pending: confirm.pending })] : []),
    ...(dialog.reveal ? [revealBox(h, t, dialog)] : []),
    ...(dialog.list._tag === 'Loading' ? [h.p([h.Class('text-sm text-muted')], [t('ui.loading')])] : []),
    ...(dialog.list._tag === 'Ready' && tokens.length === 0 ? [h.p([h.Class('text-sm text-muted')], [t('tokens.empty')])] : []),
    ...(tokens.length > 0 ? [h.ul([h.Class('flex flex-col gap-1.5')], tokens.map(token => entryRow(h, t, token, {
      label: t('tokens.revokeNamed', { name: token.name }), title: t('tokens.revoke'), onClick: Message.AskedConfirm({ kind: 'token', id: token.id }),
    })))] : []),
    dialog.creating ? createForm(h, t, dialog.creating)
      : h.button([h.Type('button'), h.OnClick(Message.OpenedCreateToken()), h.Class('flex w-fit items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-foreground hover:bg-surface-muted')], [icon(h, 'plus', 'size-3.5'), ` ${t('tokens.createToken')}`]),
    connectedApps(h, t, model, dialog),
    mcpBlock(h, t, dialog),
  ])];
};
