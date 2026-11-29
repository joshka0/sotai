// @vitest-environment jsdom
import { rootScene } from './scene.steps';
import { beforeAll, test } from 'vitest';
import i18next from 'i18next';
import * as Dialog from '@foldkit/ui/dialog';
import { click, Command, expect, given, inside, Mount, role, scene, Subscription, text } from 'foldkit/scene';
import { GuardTypedName } from '../../trash/page/dialog';
import { dialogId, readyTrashModel, showPurgeConfirmation } from '../../trash/page/acceptance.steps';
import { ReleaseSession } from '../session/command';
import { Message as SessionMessage } from '../session/message';
import { Navigate, Publish, Retire } from './commands';
import { NavigationRequest } from './location';
import { Message } from './message';
import type { Model } from './model';
import { authenticated, authenticatedAuth, observe, islandInputs, mountApplicationSlots, mountNativeSlot, nativeSlot, rootAt, withdrawReporter } from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

test('S3A1-34 withdrawing auth removes an open trash confirmation and its native slot', () => {
  const initial: Model = { ...rootAt(), auth: authenticatedAuth(), routeLifetime: 2, session: { branch: 1, reporter: 1, subject: 'owner', isAdmin: false }, child: { _tag: 'Trash', lifetime: 2, model: readyTrashModel() } };

  const removed: Model = { ...initial, child: { _tag: 'None' }, session: null, auth: { ...initial.auth, sequence: 2, phase: { _tag: 'Retiring', generation: 1, reason: 'Unauthorized', released: false, failed: false, recovery: 'retry' } }, revision: 2, routeLifetime: 3, title: initial.brand,
    shell: { ...initial.shell, presenceSequence: 1, rename: { ...initial.shell.rename, sequence: 1 } } };

  scene(rootScene, given(initial), mountApplicationSlots(), mountNativeSlot(initial),
    inside(role('row', { name: /Work plan/ }), click(role('button', { name: /^\s*Delete forever\s*$/ }))), ...showPurgeConfirmation(),
    expect(role('dialog', { name: 'Delete forever?' })).toExist(),
    Subscription.emit(withdrawReporter()),
    Command.resolveAll([Retire({ lifetime: 2 }), Message.EffectFinished()], [Publish({ inputs: islandInputs(removed) }), Message.EffectFinished()]),
    Mount.expectEnded(nativeSlot(initial), Dialog.AcquireResources({ id: dialogId, focusSelector: '[data-foldkit-dialog-initial-focus]' }), GuardTypedName()),
    expect(role('dialog', { name: 'Delete forever?' })).not.toExist(), expect(text('Work plan')).not.toExist(), Command.expectExact(ReleaseSession({ generation: 1 })),
    Command.resolveAllExact([ReleaseSession({ generation: 1 }), SessionMessage.ReleaseFailed({ generation: 1, recovery: 'retry' })],
      [Publish({ inputs: islandInputs({ ...removed, revision: 3, auth: { ...removed.auth, phase: { _tag: 'Retiring', generation: 1, reason: 'Unauthorized', released: false, failed: true, recovery: 'retry' } } }) }), Message.EffectFinished()]),
    Command.expectNone(),
  );
});

test.each([
  ['/login', '/'], ['/admin/users', '/admin/access?tab=people'], ['/admin/spaces', '/admin/access?tab=spaces'],
])('S3A1-06 alias %s waits for a positive session and then requests replacement', (pathname, target) => {
  const initial = rootAt(pathname);

  const admitted: Model = { ...initial, auth: authenticatedAuth(), session: { branch: 1, reporter: 1, subject: 'owner', isAdmin: false }, routeLifetime: 2, revision: 2,
    shell: { ...initial.shell, presenceSequence: 1, rename: { ...initial.shell.rename, sequence: 1 } } };

  const navigate = Navigate({ request: NavigationRequest.Replace({ url: target, state: null, preserveState: false }), id: null, lifetime: 2 });
  scene(rootScene, given(initial), mountApplicationSlots(),
    Subscription.emit(Message.Bridge({ event: { _tag: 'Ready' } })),
    Command.resolveAllExact([Publish({ inputs: islandInputs(initial) }), Message.EffectFinished()]), Command.expectNone(),
    Subscription.emit(authenticated()), Command.expectExact(Retire({ lifetime: 1 }), navigate, observe(admitted), Publish({ inputs: islandInputs(admitted) })),
    Command.resolveAllExact([Retire({ lifetime: 1 }), Message.EffectFinished()], [navigate, Message.EffectFinished()], [observe(admitted), SessionMessage.Observed()], [Publish({ inputs: islandInputs(admitted) }), Message.EffectFinished()]), Command.expectNone(),
  );
});

