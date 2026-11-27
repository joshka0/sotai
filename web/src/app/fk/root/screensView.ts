import { view as activityView } from '../adminActivity/view';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import i18next from 'i18next';
import { view as folderView } from '../../folder/page/view';
import { view as inviteView } from '../../invites/page/view';
import { view as settingsView } from '../../settings/page/view';
import { parseTab } from '../../settings/appearanceLogic';
import { stagedCount } from './agentPanel';
import { visitorOf } from './inviteUpdate';
import { view as spaceHomeView } from '../../spaceHome/page/view';
import { view as homeView } from '../../home/page/view';
import { Message as HomeMessage } from '../../home/page/message';
import { type Model as HomeModel } from '../../home/page/model';
import { Message as ImportMessage } from '../../onboarding/importReport/message';
import { type Model as ImportModel } from '../../onboarding/importReport/model';
import { view as importView } from '../../onboarding/importReport/view';
import { view as notFoundView } from '../../notFound/page/view';
import { view as oauthView } from '../../oauthConsent/page/view';
import { view as trashView } from '../../trash/page/view';
import { view as sharedLinksView } from '../../sharedLinks/page/view';
import { Message } from './message';
import { toursView } from './toursView';
import { type Model } from './model';

const reportView = defineView<ImportModel, ImportMessage>(importView);

/**
 * The content of the route's native child, or null when it draws nothing: the root then gives the slot no height.
 * `/` with an empty space list draws nothing here, because onboarding and `NoSpace` are React (HomeEmpty.tsx).
 */
export const screenContent = (model: Model, h: HtmlBuilder<Message>): Html | null => {
  const child = model.child;
  const t = (key: string, values?: Record<string, unknown>) => String(i18next.getFixedT(model.locale, 'app')(key, values));

  switch (child._tag) {
    case 'Activity': return h.submodel({
      slotId: 'activity', view: activityView, model: child.model, viewInputs: { t },
      toParentMessage: message => Message.Activity({ lifetime: child.lifetime, message }),
    });
    case 'ImportReport': return h.submodel({
      slotId: 'import-report', view: reportView, model: child.model,
      toParentMessage: message => Message.ImportReport({ lifetime: child.lifetime, message }),
    });
    case 'Trash': return h.submodel({
      slotId: 'trash', view: trashView, model: child.model,
      viewInputs: { t: (key, values) => String(i18next.getFixedT(child.model.locale, 'app')(key, values)) },
      toParentMessage: message => Message.Trash({ lifetime: child.lifetime, message }),
    });
    case 'SharedLinks': return h.submodel({
      slotId: 'shared-links', view: sharedLinksView, model: child.model,
      viewInputs: { t: (key, values) => String(i18next.getFixedT(child.model.locale, 'app')(key, values)) },
      toParentMessage: message => Message.SharedLinks({ lifetime: child.lifetime, message }),
    });
    case 'Tours': return toursView(model, h);
    case 'NotFound': return notFoundView(h, t, t('routes.notFound.generic'),
      Message.UrlRequested({ url: '/', external: false, lifetime: child.lifetime }));
    case 'Home': return homeVisible(child.model) ? h.submodel({
      slotId: 'home', view: homeView, model: child.model, viewInputs: { t },
      toParentMessage: (message: HomeMessage) => Message.Home({ lifetime: child.lifetime, message }),
    }) : null;
    case 'Folder': return h.submodel({
      slotId: 'folder', view: folderView, model: child.model,
      viewInputs: { t: (key, values) => String(i18next.getFixedT(child.model.locale, 'app')(key, values)) },
      toParentMessage: message => Message.Folder({ lifetime: child.lifetime, message }),
    });
    case 'SpaceHome': return h.submodel({
      slotId: 'space-home', view: spaceHomeView, model: child.model,
      viewInputs: { t: (key, values) => String(i18next.getFixedT(child.model.locale, 'app')(key, values)), locale: child.model.locale, now: Date.now() },
      toParentMessage: message => Message.SpaceHome({ lifetime: child.lifetime, message }),
    });
    case 'Invite': return h.submodel({
      slotId: 'invite', view: inviteView, model: child.model, viewInputs: { t, visitor: visitorOf(model) },
      toParentMessage: message => Message.Invite({ lifetime: child.lifetime, message }),
    });
    case 'SpaceSettings': return h.submodel({
      slotId: 'space-settings', view: settingsView, model: child.model,
      viewInputs: { t: (key, values) => String(i18next.getFixedT(child.model.locale, 'app')(key, values)), tab: parseTab(new URLSearchParams(model.location.search).get('tab')), staged: stagedCount(model, 'settings') },
      toParentMessage: message => Message.SpaceSettings({ lifetime: child.lifetime, message }),
    });
    case 'OAuthConsent': {
      const phase = model.auth.phase;

      return phase._tag === 'Authenticated' ? h.submodel({
        slotId: 'oauth-consent', view: oauthView, model: child.model, viewInputs: { t, user: { name: phase.state.user.name, email: phase.state.user.email } },
        toParentMessage: message => Message.OAuthConsent({ lifetime: child.lifetime, message }),
      }) : null;
    }

    default: return null;
  }
};

const homeVisible = (home: HomeModel): boolean => home.list._tag === 'Loading' || home.list._tag === 'Failed';
