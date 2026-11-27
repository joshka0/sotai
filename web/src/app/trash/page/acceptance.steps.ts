import type { TrashItemInfo, TrashListResponse, TrashRestoreResponse } from '@shared/contracts';
import * as Dialog from '@foldkit/ui/dialog';
import { Effect, Layer } from 'effect';
import { Port, Runtime, Subscription } from 'foldkit';
import { Command, Mount, role, text, within } from 'foldkit/scene';
import type { HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import '../../i18n/register';
import { TrashApi, type TrashFilters } from '../../fk/api/trash';
import { LoadList, PurgeItem, EmptyTrash } from './command';
import { GuardTypedName } from './dialog';
import { Message } from './message';
import { Model } from './model';
import { init, update } from './update';
import { view } from './view';
import { subscriptions } from './subscriptions';
import { requestNavigation } from '../../fk/root/navigation';
import { NavigationRequest } from '../../fk/root/location';
import { NavigationEffect, TrashEffects, type Invalidation, type ToastNotice } from '../../fk/uiEffects';

export const plan = makeTrashItemFixture();

export const folder = makeTrashItemFixture({ id: 'folder-trash', pageId: 'folder-id', space: 'wiki', kind: 'folder', title: 'Documentation', origPath: 'docs', deletedBy: null, childrenCount: 3 });

export const restricted = makeTrashItemFixture({ id: 'restricted-trash', pageId: 'private-id', title: 'Hidden source title', origPath: 'private/secret.md', restricted: true });

export const filters: TrashFilters = { space: '', kind: '', from: '', to: '', offset: 0 };

export const dialogId = 'trash-acceptance-dialog';

export const kindFilter = within(text('Type'), role('combobox'));

export const spaceFilter = within(text('Space'), role('combobox'));

export const restoreResult: TrashRestoreResponse = { restoredPath: 'notes/plan.md', pageId: 'restored-page', space: 'eng', renamed: false };

export function makeTrashItemFixture(overrides: Partial<TrashItemInfo> = {}): TrashItemInfo {
  return {
    id: 'plan-trash', space: 'eng', pageId: 'plan-page', kind: 'doc',
    origPath: 'notes/plan.md', title: 'Work plan', deletedBy: { id: 'deleter', name: 'Casey' },
    deletedAt: '2026-08-20T10:00:00.000Z', childrenCount: 0, ...overrides,
  };
}

export function makeTrashListFixture(overrides: Partial<TrashListResponse> = {}): TrashListResponse {
  return { items: [plan, folder], total: 2, spaces: ['eng', 'wiki', 'elsewhere'], ...overrides };
}

export function readyTrashModel(overrides: Partial<Model> = {}): Model {
  return {
    ...init({ subject: 'owner', locale: 'en', isAdmin: false, search: '', dialogId }).model,
    list: { _tag: 'Ready', data: makeTrashListFixture(), refreshing: false, failed: false },
    ...overrides,
  };
}

export const trashView = (model: Model, h: HtmlBuilder<Message>) => view(model, {
  t: (key, values) => String(i18next.getFixedT(model.locale, 'app')(key, values)),
}, h);

export const trashScene = { update, view: trashView };

export const resolveTrashList = (data: TrashListResponse, nextFilters = filters, generation = 2) =>
  Command.resolveAllExact([LoadList({ filters: nextFilters, generation }), Message.LoadedList({ generation, data })]);

export const showConfirmation = () => [
  Command.expectExact(Dialog.ShowDialog({ id: dialogId, focusSelector: '[data-foldkit-dialog-initial-focus]' })),
  Command.resolveAllExact([Dialog.ShowDialog({ id: dialogId, focusSelector: '[data-foldkit-dialog-initial-focus]' }), Dialog.Message.SucceededShowDialog()]),
  Mount.resolveAll([Dialog.AcquireResources({ id: dialogId, focusSelector: '[data-foldkit-dialog-initial-focus]' }), Dialog.Message.SucceededAcquireResources()]),
  Command.expectNone(),
];

export const confirmationEnded = () => Mount.expectEnded(Dialog.AcquireResources({ id: dialogId, focusSelector: '[data-foldkit-dialog-initial-focus]' }));

// A permanent-delete dialog also mounts the typed-name field's composition guard.
export const showPurgeConfirmation = () => [
  Command.expectExact(Dialog.ShowDialog({ id: dialogId, focusSelector: '[data-foldkit-dialog-initial-focus]' })),
  Command.resolveAllExact([Dialog.ShowDialog({ id: dialogId, focusSelector: '[data-foldkit-dialog-initial-focus]' }), Dialog.Message.SucceededShowDialog()]),
  Mount.resolveAll(
    [Dialog.AcquireResources({ id: dialogId, focusSelector: '[data-foldkit-dialog-initial-focus]' }), Dialog.Message.SucceededAcquireResources()],
    [GuardTypedName(), Message.GuardedTypedName()]),
  Command.expectNone(),
];

export const purgeConfirmationEnded = () => [confirmationEnded(), Mount.expectEnded(GuardTypedName())];

export const closePurgeConfirmation = () => [
  Command.resolveAllExact([Dialog.CloseDialog({ id: dialogId }), Dialog.Message.CompletedCloseDialog()]),
  ...purgeConfirmationEnded(),
  Command.expectNone(),
];

export const closeConfirmation = () => [
  Command.resolveAllExact([Dialog.CloseDialog({ id: dialogId }), Dialog.Message.CompletedCloseDialog()]),
  confirmationEnded(),
  Command.expectNone(),
];

let runtimeId = 0;

function runtimeContainer() {
  const wrapper = document.createElement('div');
  const container = document.createElement('div');
  container.id = `trash-runtime-${++runtimeId}`;
  wrapper.append(container); document.body.append(wrapper);

  return { wrapper, container };
}

// The fixture composes shipped feature functions. It does not copy their update or streams.
// Output observers replace the removed outbound ports; all Commands and API adapters execute.
function startTrashRuntime(initial: ReturnType<typeof init>) {
  const { wrapper, container } = runtimeContainer();
  const inbound = Port.inbound(Message);
  const toasts = new Set<(notice: ToastNotice) => void>();
  const invalidations = new Set<(value: Invalidation) => void>();

  const handle = Runtime.embed(Runtime.makeElement({
    Model, init: () => initial, update, view: trashView,
    subscriptions: { ...subscriptions, ...Subscription.make<Model, Message>()(() => ({ input: Port.subscriptionEntry(inbound, message => message) })) },
    resources: Layer.mergeAll(TrashApi.layer, Layer.succeed(NavigationEffect, NavigationEffect.of({
      navigate: url => Effect.promise(() => requestNavigation(NavigationRequest.Push({ url, state: null }))),
    })), Layer.succeed(TrashEffects, TrashEffects.of({
      toast: notice => Effect.sync(() => { for (const observer of toasts) observer(notice); }),
      invalidate: value => Effect.sync(() => { for (const observer of invalidations) observer(value); }),
    }))),
    ports: { inbound: { message: inbound } }, container,
  }));

  return {
    changeSearch: (search: string) => handle.ports.message.send(Message.ChangedSearch({ search })),
    changeLocale: (locale: string) => handle.ports.message.send(Message.ChangedLocale({ locale })),
    observeToasts: (observer: (notice: ToastNotice) => void) => { toasts.add(observer); },
    observeInvalidations: (observer: (value: Invalidation) => void) => { invalidations.add(observer); },
    dispose: () => { handle.dispose(); wrapper.remove(); },
  };
}

export function startTrashPage(options: { isAdmin?: boolean; search?: string; locale?: string } = {}) {
  return startTrashRuntime(init({ subject: 'owner', isAdmin: false, search: '', locale: 'en', dialogId, ...options }));
}

// jsdom has no native dialog API. Scene and Playwright own confirmation behavior.
export function startTrashMutation(command: ReturnType<typeof PurgeItem> | ReturnType<typeof EmptyTrash>) {
  return startTrashRuntime({ model: readyTrashModel(), commands: [command] });
}
