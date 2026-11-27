// @vitest-environment jsdom
import { rootScene } from './scene.steps';
import { test } from 'vitest';
import { Command, given, scene, Subscription } from 'foldkit/scene';
import { Message } from './message';
import type { AppRoute } from './routes';
import { acknowledgePublication, mountApplicationSlots, rootAt } from './acceptance.steps';

// These inputs freeze the old route inventory, including its empty public fallthrough.
const routes: [string, AppRoute][] = [
  ['/', { _tag: 'Home' }],
  ['/share/capability', { _tag: 'ShareHome', token: 'capability' }],
  ['/share/capability/p/child', { _tag: 'SharePage', token: 'capability', pageId: 'child' }],
  ['/invite/capability', { _tag: 'Invite', token: 'capability' }],
  ['/share/capability/unknown', { _tag: 'EmptyPublicBranch' }],
  ['/invite/capability/unknown', { _tag: 'EmptyPublicBranch' }],
  ['/public', { _tag: 'PublicNotFound' }],
  ['/public/eng/unknown', { _tag: 'PublicNotFound' }],
  ['/public/eng', { _tag: 'PublicHome', mode: 'path', space: 'eng' }],
  ['/public/eng/p/welcome', { _tag: 'PublicPage', mode: 'path', space: 'eng', id: 'welcome' }],
  ['/import/job-a', { _tag: 'ImportReport', jobId: 'job-a' }],
  ['/s/eng', { _tag: 'SpaceHome', space: 'eng' }],
  ['/s/eng/p/welcome', { _tag: 'Page', space: 'eng', id: 'welcome' }],
  ['/s/eng/d/notes/a/b', { _tag: 'Folder', space: 'eng', path: 'notes/a/b' }],
  ['/s/eng/d/', { _tag: 'Folder', space: 'eng', path: '' }],
  ['/s/eng/d', { _tag: 'Folder', space: 'eng', path: '' }],
  ['/s/eng/graph', { _tag: 'Graph', space: 'eng' }],
  ['/s/eng/settings', { _tag: 'SpaceSettings', space: 'eng' }],
  ['/admin/access', { _tag: 'AccessAdmin' }],
  ['/admin/assistant', { _tag: 'AssistantAnalytics' }],
  ['/admin/general', { _tag: 'GeneralAdmin' }],
  ['/admin/general/', { _tag: 'GeneralAdmin' }],
  ['/trash', { _tag: 'Trash' }],
  ['/oauth/consent', { _tag: 'OAuthConsent' }],
  ['/login', { _tag: 'Redirect', url: '/', private: true }],
  ['/admin/users', { _tag: 'Redirect', url: '/admin/access?tab=people', private: true }],
  ['/admin/spaces', { _tag: 'Redirect', url: '/admin/access?tab=spaces', private: true }],
  ['/missing', { _tag: 'NotFound' }],
  ['/admin/general/other', { _tag: 'NotFound' }],
  ['/s/eng/unknown/deep', { _tag: 'NotFound', space: 'eng' }],
  ['/S/Eng/P/Welcome/', { _tag: 'Page', space: 'Eng', id: 'Welcome' }],
  ['/S/Eng/P/Welcome', { _tag: 'Page', space: 'Eng', id: 'Welcome' }],
  ['/s/eng/p/welcome/', { _tag: 'Page', space: 'eng', id: 'welcome' }],
  ['/s/eng/graph/', { _tag: 'Graph', space: 'eng' }],
  ['/s/eng/settings/', { _tag: 'SpaceSettings', space: 'eng' }],
  ['/s/%E6%96%87%E6%9B%B8/p/page%20one', { _tag: 'Page', space: '文書', id: 'page one' }],
  ['/s/eng/d/a%2Fb', { _tag: 'Folder', space: 'eng', path: 'a/b' }],
  ['/s/eng/d/notes/', { _tag: 'Folder', space: 'eng', path: 'notes/' }],
  ['/Share/capability', { _tag: 'NotFound' }],
  ['/Invite/capability', { _tag: 'NotFound' }],
  ['/Public/eng', { _tag: 'NotFound' }],
  ['/%73hare/capability', { _tag: 'NotFound' }],
  ['//', { _tag: 'Home' }],
  ['/s/eng/p/%E0%A4%A', { _tag: 'Page', space: 'eng', id: '%E0%A4%A' }],
];

test.each(routes)('S3A1-02/03/07 parses %s and preserves its location inputs', (pathname, route) => {
  const initial = rootAt(pathname, '?row=row-a&keep=1', '#heading');
  scene(rootScene, given(initial), mountApplicationSlots(),
    Subscription.emit(Message.Bridge({ event: { _tag: 'Ready' } })),
    acknowledgePublication({ ...initial, route }), Command.expectNone(),
  );
});

const hostRoutes: [string, AppRoute][] = [
  ['/', { _tag: 'PublicHome', mode: 'host', space: 'eng' }],
  ['/p/welcome', { _tag: 'PublicPage', mode: 'host', space: 'eng', id: 'welcome' }],
  ['/share/capability', { _tag: 'ShareHome', token: 'capability' }],
  ['/invite/capability', { _tag: 'Invite', token: 'capability' }],
  ['/public/eng/p/welcome', { _tag: 'Redirect', url: '/p/welcome?row=r#h', private: false }],
  ['/public/eng', { _tag: 'Redirect', url: '/?row=r#h', private: false }],
  ['/s/eng/p/page%20one', { _tag: 'Redirect', url: '/p/page%20one?row=r#h', private: false }],
  ['/s/eng', { _tag: 'Redirect', url: '/?row=r#h', private: false }],
  ['/s/other', { _tag: 'Redirect', url: '/', private: false }],
  ['/s/other/p/welcome', { _tag: 'Redirect', url: '/', private: false }],
  ['/trash', { _tag: 'Redirect', url: '/', private: false }],
  ['/Share/capability', { _tag: 'Redirect', url: '/', private: false }],
];

test.each(hostRoutes)('S3A1-03/04 host-site precedence at %s', (pathname, route) => {
  const initial = rootAt(pathname, '?row=r', '#h', 'eng');
  scene(rootScene, given(initial), mountApplicationSlots(),
    Subscription.emit(Message.Bridge({ event: { _tag: 'Ready' } })),
    acknowledgePublication({ ...initial, route }), Command.expectNone(),
  );
});
