import { Match, Option } from 'effect';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { FIRST_ROWS, ROLE_EFFECT, ROLE_LABEL, canManageNode, grantKind, invitesByEmail, searchMatches, spaceSummary } from '../../accessRules';
import { resourceRoles, type ResourceRole } from '../../authorization';
import { button } from '../../fk/kit/button';
import { type T } from '../../sidebar/page/viewTypes';
import { actionIcon } from './actionIcons';
import { emailSharingHint } from '../../admin/integrationHealth/view';
import { formatDateTime } from '../../formatDate';
import { type Access } from './accessModel';
import { Message } from './message';
import { type Model } from './model';

type H = HtmlBuilder<Message>;

type Grant = NonNullable<Access['grants']['data']>[number];

const FIELD = 'rounded-md border border-border bg-surface px-2 py-1 text-sm text-foreground';

const SECTION = 'text-small font-semibold uppercase tracking-wide text-muted';

/** Initials of the first and last word of a name; a single word gives its first two letters; no name gives `?`. Decoration: the name sits beside it. */
const initials = (name: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) return '?';

  return words.length === 1 ? words[0]!.slice(0, 2).toUpperCase() : (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
};

const avatar = (h: H, name: string, icon: boolean): Html => h.span([h.AriaHidden(true), h.Class('avatar kit-avatar kit-avatar--md kit-avatar--accent')], [
  h.span([h.Class('avatar__fallback')], [icon ? actionIcon(h, 'users') : initials(name)]),
]);

const asRole = (value: string): ResourceRole | undefined => resourceRoles.find(role => role === value);

/** A role picker. "Remove access" is its last option when the grant can go. */
const roleSelect = (h: H, label: string, value: ResourceRole, disabled: boolean, onChange: (role: ResourceRole) => Message, onRemove?: Message): Html => h.select([
  h.AriaLabel(label), h.Disabled(disabled), h.Class(`kit-select__control shrink-0 ${FIELD}`),
  h.OnChange(next => next === 'remove' && onRemove ? onRemove : onChange(asRole(next) ?? value)),
], [...resourceRoles.map(role => h.option([h.Key(role), h.Value(role), h.Selected(role === value)], [ROLE_LABEL[role]])), ...(onRemove ? [h.option([h.Key('remove'), h.Value('remove')], ['Remove access'])] : [])]);

const grantRow = (h: H, model: Model, access: Access, grant: Grant, canManage: boolean, isSpace: boolean): Html => {
  const kind = grantKind(grant);
  const person = kind === 'user' ? access.users?.find(entry => entry.id === grant.subject) ?? access.people.find(entry => entry.id === grant.subject) : undefined;
  const you = kind === 'user' && grant.subject === model.context.viewer.subject;
  const name = person ? `${person.name}${you ? ' (you)' : ''}` : kind === 'group' ? (grant.subject === 'everyone' ? 'Everyone' : `Group ${grant.subject}`) : kind === 'agent' ? `Agent ${grant.subject}` : grant.subject;
  const granted = resourceRoles[grant.value - 1];
  const busy = access.busy;

  return h.li([h.Key(`${kind}:${grant.subject}`), h.Class('flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5')], [
    avatar(h, person?.name ?? '?', kind !== 'user'),
    h.span([h.Class('flex min-w-0 flex-1 basis-32 flex-col')], [
      h.span([h.Class('truncate text-body text-foreground')], [name]),
      h.span([h.Class('truncate text-small text-muted')], [isSpace && granted ? ROLE_EFFECT[granted] : person?.email ?? 'Added here']),
    ]),
    canManage && granted && !you
      ? roleSelect(h, `Change role: ${name}`, granted, busy, role => Message.AccessRoleChanged({ kind, subject: grant.subject, role }), Message.AccessRemoved({ kind, subject: grant.subject }))
      : h.span([h.Class('text-body text-muted')], [granted ? ROLE_LABEL[granted] : String(grant.value)]),
    ...(isSpace && canManage && !you ? [button(h, { size: 'sm', className: 'border-danger-fill-edge text-danger', isDisabled: busy, onClick: Message.AccessRemoved({ kind, subject: grant.subject }) }, ['Revoke access'])] : []),
  ]);
};

/** The people search: a field and, under it, the matches. A person who is picked fills the field. */
const search = (h: H, model: Model, access: Access, isSpace: boolean, matches: ReadonlyArray<{ id: string; name: string; email: string }>): Html => {
  const isAdmin = model.context.viewer.isAdmin;

  if (!isSpace && !isAdmin) return h.input([
    h.Type('email'), h.AriaLabel('Email address'), h.Placeholder('Email address'),
    h.Attribute('autocomplete', 'off'), h.Disabled(access.busy), h.Value(access.query),
    h.OnInput(value => Message.AccessQuery({ value })), h.Class(`min-w-0 flex-1 ${FIELD}`),
  ]);
  const listbox = `header-access-people-${access.id}`;
  const optionId = (index: number) => `${listbox}-${index}`;
  const last = matches.length - 1;
  const active = access.activePerson <= last ? access.activePerson : -1;

  const onKey = (key: string): Option.Option<(typeof Message)['AccessQuery']['Type'] | (typeof Message)['AccessPersonActive']['Type'] | (typeof Message)['AccessPicked']['Type']> => {
    if (matches.length === 0) return Option.none();

    if (key === 'ArrowDown') return Option.some(Message.AccessPersonActive({ index: active >= last ? 0 : active + 1 }));

    if (key === 'ArrowUp') return Option.some(Message.AccessPersonActive({ index: active <= 0 ? last : active - 1 }));

    if (key === 'Home') return Option.some(Message.AccessPersonActive({ index: 0 }));

    if (key === 'End') return Option.some(Message.AccessPersonActive({ index: last }));

    // Escape closes the list first, and the dialog only on the next press.
    if (key === 'Escape') return Option.some(Message.AccessQuery({ value: '' }));
    const person = matches[active];

    return key === 'Enter' && person ? Option.some(Message.AccessPicked({ id: person.id, label: person.name })) : Option.none();
  };

  return h.div([h.Class('min-w-0 flex-1 basis-36')], [
    h.input([
      h.Type('text'), h.Role('combobox'), h.AriaLabel('Add people'), h.AriaExpanded(matches.length > 0), h.Attribute('aria-controls', listbox), h.Attribute('autocomplete', 'off'), h.Attribute('aria-autocomplete', 'list'), ...(active >= 0 ? [h.Attribute('aria-activedescendant', optionId(active))] : []),
      h.Placeholder(!isAdmin ? 'Only an admin can search people' : isSpace ? 'Add a person' : 'Add people by name or email'),
      h.Disabled(!isAdmin || access.busy), h.Value(access.query), h.OnInput(value => Message.AccessQuery({ value })), h.OnKeyDownPreventDefault(key => onKey(key)), h.Class(`w-full ${FIELD}`),
    ]),
    ...(matches.length > 0 ? [h.ul([h.Id(listbox), h.Role('listbox'), h.Class('mt-1 max-h-72 overflow-y-auto rounded-md border border-border bg-surface')], matches.map((person, index) => h.li([h.Key(person.id), h.Id(optionId(index)), h.Role('option'), h.AriaSelected(index === active)], [
      h.button([h.Type('button'), h.OnClick(Message.AccessPicked({ id: person.id, label: person.name })), h.Tabindex(-1), h.Class(`flex w-full items-baseline gap-2 px-2.5 py-1.5 text-left text-sm hover:bg-surface-muted ${index === active ? 'bg-surface-muted' : ''}`)], [
        h.span([h.Class('truncate')], [person.name]), h.span([h.Class('truncate text-xs text-muted')], [person.email]),
      ]),
    ])))] : []),
  ]);
};

const radioCard = (h: H, access: Access, value: 'space' | 'restricted', label: string, hint: string, checked: boolean, disabled: boolean): Html => h.label([
  h.Key(value), h.Class(`flex cursor-pointer items-start gap-2 rounded-lg border p-3 ${checked ? 'border-accent bg-accent-muted' : 'border-border'} ${disabled ? 'opacity-60' : ''}`),
], [
  h.input([h.Type('radio'), h.Name(`header-access-restriction-${access.id}`), h.Value(value), h.Checked(checked), h.Disabled(disabled), h.Class('mt-0.5'), h.OnChange(() => Message.AccessRestricted({ restricted: value === 'restricted' }))]),
  h.span([h.Class('flex flex-col')], [h.span([h.Class('text-body text-foreground')], [label]), h.span([h.Class('text-small text-muted')], [hint])]),
]);

const FIRST_ENTRIES = 20;

const HISTORY_ID = 'header-access-history';

/** Access history of a space, for its managers (ADR 0047): who changed access to which folder or page, newest first. */
const historySection = (h: H, model: Model, access: Access): Html => {
  const history = access.history;
  const shown = history.showAll ? history.lines : history.lines.slice(0, FIRST_ENTRIES);

  return h.section([h.AriaLabel('Access history'), h.Class('flex flex-col gap-2')], [
    h.div([h.Class('flex items-center justify-between gap-3')], [
      h.h3([h.Class(SECTION)], ['Access history']),
      button(h, { size: 'sm', onClick: Message.AccessHistoryToggled(), attributes: [h.AriaExpanded(history.open), h.AriaControls(HISTORY_ID)] }, [history.open ? 'Hide access history' : 'Show access history']),
    ]),
    ...(history.open ? [h.div([h.Id(HISTORY_ID), h.Class('flex flex-col gap-1')], [
      ...(history.status === 'loading' ? [h.p([h.Class('text-small text-muted')], ['Loading…'])] : []),
      ...(history.status === 'error' ? [h.p([h.Role('alert'), h.Class('text-small text-danger')], ['The access history could not be loaded.'])] : []),
      ...(history.status === 'ready' && history.lines.length === 0 ? [h.p([h.Class('text-small text-muted')], ['No access changes are recorded for this space.'])] : []),
      ...(history.status === 'ready' && history.lines.length > 0 ? [
        h.p([h.Class('text-small text-muted')], ['Newest first. Changes to folders and pages by people, and reads by administrators.']),
        h.ol([h.Class('m-0 flex list-none flex-col p-0')], shown.map((line, index) => h.li([h.Key(`history-${index}`), h.Class('flex flex-col py-1.5')], [
          h.span([h.Class('text-body text-foreground')], [h.span([h.Class('font-semibold')], [line.actor]), ` ${line.text}`]),
          ...(line.time ? [h.time([h.Attribute('datetime', line.time), h.Class('text-small text-muted')], [formatDateTime(line.time, model.context.locale)])] : []),
        ]))),
        ...(history.lines.length > shown.length ? [h.div([], [button(h, { size: 'sm', onClick: Message.AccessHistoryShowAll() }, [`Show ${history.lines.length - shown.length} more`])])] : []),
      ] : []),
    ])] : []),
  ]);
};

/** The access dialog of a space, folder or page. Every change saves at once. The words are the React dialog's, which has no keys for them yet. */
export const accessBody = (h: H, t: T, model: Model, access: Access): Html => {
  const viewer = model.context.viewer;
  const info = access.node.data ?? undefined;
  const canManage = canManageNode(info, viewer.isAdmin);
  const list = access.grants.data ?? [];
  const matches = searchMatches(access.users ?? [], list, access.query, access.picked);
  const space = info?.space;
  const isSpace = info?.type === 'space';

  const noun = Match.value(info?.type).pipe(
    Match.when('space', () => 'space'),
    Match.when('folder', () => 'folder'),
    Match.orElse(() => 'page'),
  );

  const invitesEmail = invitesByEmail(viewer.isAdmin, access.picked, access.query, matches.length);
  const shown = access.showAll ? list : list.slice(0, FIRST_ROWS);
  const inherits = info?.type !== 'space' && info?.restricted === false;

  return h.div([h.Class('flex flex-col gap-4')], [
    ...(access.node.status === 'loading' ? [h.p([h.Class('text-muted')], ['Loading…'])] : []),
    ...(access.node.status === 'error' ? [h.p([h.Role('alert')], [`This ${noun} is not available to you.`])] : []),
    ...(canManage && viewer.isAdmin && access.emailSharing === false ? [emailSharingHint(h, t)] : []),
    ...(canManage ? [h.form([h.Class('flex flex-wrap items-start gap-2'), h.OnSubmit(Message.AccessSubmitted())], [
      search(h, model, access, isSpace, matches),
      roleSelect(h, 'Role for new people', access.role, access.busy, role => Message.AccessRole({ role })),
      button(h, {
        variant: 'primary', isDisabled: access.busy, className: 'whitespace-nowrap', attributes: [h.Type('submit'), ...(isSpace && !access.picked && !invitesEmail ? [h.Title('Add turns on when you pick a person.')] : [])],
      }, [isSpace || !viewer.isAdmin ? 'Add' : 'Invite']),
    ])] : []),
    ...(access.grants.status === 'error' && info ? [h.p([h.Class('text-small text-muted')], ['A manager or an admin sees who has access.'])] : []),
    ...(access.grants.data ? [h.section([h.AriaLabel('People with access'), h.Class('flex flex-col gap-1')], [
      h.h3([h.Class(SECTION)], ['People with access']),
      h.ul([h.Class('flex flex-col')], [
        ...shown.map(grant => grantRow(h, model, access, grant, canManage, isSpace)),
        ...(list.length > shown.length ? [h.li([h.Key('more'), h.Class('py-1.5')], [button(h, { size: 'sm', onClick: Message.AccessShowAll() }, [`Show ${list.length - shown.length} more`])])] : []),
        ...(inherits && space ? [h.li([h.Key('inherited'), h.Class('flex items-center gap-3 py-1.5')], [
          h.span([h.AriaHidden(true), h.Class('grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--kit-secondary)] text-[var(--theme-accent)]')], [actionIcon(h, 'users')]),
          h.span([h.Class('flex min-w-0 flex-1 flex-col')], [
            h.span([h.Class('truncate text-body text-foreground')], [`Everyone in ${space.name}`]),
            h.span([h.Class('truncate text-small text-muted')], [`From the space · ${space.people} people, ${space.editors} editors`]),
          ]),
          h.span([h.Class('text-body text-muted')], ['Space roles']),
        ])] : []),
      ]),
    ])] : []),
    ...(canManage && info?.type !== 'space' && info?.restricted !== undefined && space ? [h.fieldset([h.Class('m-0 flex min-w-0 flex-col gap-2 border-0 p-0')], [
      h.legend([h.Class('mb-1 text-body font-medium text-foreground')], [`Who can open this ${noun}`]),
      radioCard(h, access, 'space', `Same as ${space.name}`, `${space.people} people can open it, ${space.editors} can edit.`, !info.restricted, access.busy || !info.can.manage),
      radioCard(h, access, 'restricted', 'Only people added here', `Only the ${list.length} ${list.length === 1 ? 'person' : 'people'} above can open it.`, info.restricted, access.busy || !info.can.manage),
      ...(!info.can.manage ? [h.p([h.Class('text-small text-muted')], [`Only a manager of this ${noun} can change this.`])] : []),
    ])] : []),
    ...(isSpace && info?.can.audit === true ? [historySection(h, model, access)] : []),
    ...(access.error ? [h.p([h.Role('alert'), h.Class('text-small text-danger')], [access.error])] : []),
  ]);
};

/** The title: a space is "Access to" its name, anything else is named in quotes. */
export const accessTitle = (access: Access): string => {
  const space = access.node.data?.space;

  return access.node.data?.type === 'space' ? `Access to ${space?.name ?? access.title ?? access.id}` : `Share "${access.title ?? space?.name ?? access.id}"`;
};

/** The footer: what a space has, or a line to a manager of a page, and Done. */
export const accessFooter = (h: H, model: Model, access: Access, closeButton: ReadonlyArray<import('foldkit/html').ChildAttribute>): ReadonlyArray<Html> => {
  const info = access.node.data ?? undefined;

  const noun = Match.value(info?.type).pipe(
    Match.when('space', () => 'space'),
    Match.when('folder', () => 'folder'),
    Match.orElse(() => 'page'),
  );

  const note = info?.type === 'space' ? spaceSummary(info.space, access.grants.data ?? []) : canManageNode(info, model.context.viewer.isAdmin) ? `You manage this ${noun}` : '';

  return [h.div([h.Class('flex w-full items-center justify-between gap-3')], [
    h.span([h.Class('text-small text-muted')], [note]),
    button(h, { variant: 'primary', attributes: closeButton }, ['Done']),
  ])];
};

