// @vitest-environment jsdom
import { rootScene } from './scene.steps';
import { beforeAll, test } from 'vitest';
import i18next from 'i18next';
import { click, Command, expect, given, inside, role, scene, Subscription, testId } from 'foldkit/scene';
import { Navigate as NavigateReport } from '../../onboarding/importReport/command';
import { Message as ImportMessage } from '../../onboarding/importReport/message';
import { makeImportJobFixture } from '../../onboarding/importReport/acceptance.steps';
import { Navigate as NavigateTrash } from '../../trash/page/command';
import { Message as TrashMessage } from '../../trash/page/message';
import { readyTrashModel } from '../../trash/page/acceptance.steps';
import { LeaveDocument, Navigate } from './commands';
import { NavigationRequest } from './location';
import { Message } from './message';
import type { Model } from './model';
import { authenticatedAuth, mountApplicationSlots, mountNativeSlot, rootAt } from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

const session = { branch: 1, reporter: 1, subject: 'owner', isAdmin: false };

test('S3A1-10/42/45 root lifts report links and navigation with the current lifetime', () => {
  const initial: Model = { ...rootAt('/import/job-a'), auth: authenticatedAuth(), routeLifetime: 2, session, child: { _tag: 'ImportReport', lifetime: 2, model: {
    subject: 'owner', locale: 'en', jobId: 'job-a', generation: 1, state: { _tag: 'Loaded', pending: false, job: makeImportJobFixture() },
  } } };

  const navigate = Navigate({ request: NavigationRequest.Push({ url: '/s/eng', state: null }), id: null, lifetime: 2 });
  scene(rootScene, given(initial), mountApplicationSlots(), mountNativeSlot(initial),
    inside(testId('import-pages'), expect(role('link', { name: 'Welcome' })).toHaveAttr('href', '/s/eng/p/welcome')),
    expect(role('link', { name: 'Back to workspace' })).toHaveAttr('href', '/s/eng'),
    click(role('link', { name: 'Back to workspace' })),
    Command.expectExact(NavigateReport({ url: '/s/eng' })),
    Command.resolveAllExact([NavigateReport({ url: '/s/eng' }), ImportMessage.SentNavigation()]), Command.expectNone(),
    Subscription.emit(Message.Bridge({ event: { _tag: 'NativeNavigation', lifetime: 2, url: '/s/eng' } })),
    Command.expectExact(navigate), Command.resolveAllExact([navigate, Message.EffectFinished()]), Command.expectNone(),
  );
});

test('S3A1-42/45 trash shell home link keeps its href and lifted Command', () => {
  const initial: Model = { ...rootAt(), auth: authenticatedAuth(), routeLifetime: 2, session, child: { _tag: 'Trash', lifetime: 2, model: readyTrashModel() } };
  scene(rootScene, given(initial), mountApplicationSlots(), mountNativeSlot(initial),
    expect(role('link', { name: 'Back' })).toHaveAttr('href', '/'), click(role('link', { name: 'Back' })),
    Command.expectExact(NavigateTrash({ url: '/' })),
    Command.resolveAllExact([NavigateTrash({ url: '/' }), TrashMessage.NavigationSent()]), Command.expectNone(),
  );
});

test.each(['/api/export?format=zip', '/files/asset.pdf', '/a/attachment', '/auth/callback', '/mcp', '/.well-known/openid-configuration', '/oauth/authorize?signed=unchanged'])('S3A1-12 document URL %s leaves the SPA', url => {
  scene(rootScene, given(rootAt('/s/eng')), mountApplicationSlots(),
    Subscription.emit(Message.UrlRequested({ url, external: false, lifetime: 1 })),
    Command.expectExact(LeaveDocument({ url, lifetime: 1 })), Command.resolveAllExact([LeaveDocument({ url, lifetime: 1 }), Message.EffectFinished()]), Command.expectNone(),
  );
});

test.each([
  NavigationRequest.Push({ url: '/s/eng/p/page?row=a#h', state: { startEditing: true } }),
  NavigationRequest.Replace({ url: '/s/eng/p/base?keep=1', state: { sotaiConfigureBase: 'base-id' }, preserveState: false }),
  NavigationRequest.Replace({ url: '/s/eng/p/page?keep=1#h', state: null, preserveState: true }),
  NavigationRequest.Go({ delta: -1 }),
])('S3A1-13/15/16 keeps the exact programmatic navigation request: %j', request => {
  const command = Navigate({ request, id: 17, lifetime: null });
  scene(rootScene, given(rootAt('/s/eng')), mountApplicationSlots(),
    Subscription.emit(Message.NavigationRequested({ id: 17, request })),
    Command.expectExact(command), Command.resolveAllExact([command, Message.EffectFinished()]), Command.expectNone(),
  );
});
