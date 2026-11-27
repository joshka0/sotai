import { Message as ActivityMessage } from '../adminActivity/model';
import { TOUR_IDS } from './tourCatalogue.pure';
import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { Message as ImportMessage } from '../../onboarding/importReport/message';
import { Message as HeaderMessage } from '../../header/native/message';
import { Message as SidebarMessage } from '../../sidebar/page/message';
import { Message as SwitcherMessage } from '../../switcher/page/message';
import { Message as TrashMessage } from '../../trash/page/message';
import { Message as SharedLinksMessage } from '../../sharedLinks/page/message';
import { Message as HomeMessage } from '../../home/page/message';
import { Message as FolderMessage } from '../../folder/page/message';
import { Message as SpaceHomeMessage } from '../../spaceHome/page/message';
import { Message as OAuthConsentMessage } from '../../oauthConsent/page/message';
import { Message as InviteMessage } from '../../invites/page/message';
import { Message as SettingsMessage } from '../../settings/page/message';
import { Message as SessionMessage } from '../session/message';
import { EventMessage } from '../events/subscriptions';
import { BridgeEvent } from './bridge';
import { Location, NavigationRequest } from './location';

export const Message = defineMessageUnion({
  Bridge: { event: BridgeEvent },
  LocationChanged: { location: Location },
  NavigationRequested: { id: Schema.Number, request: NavigationRequest },
  UrlRequested: { url: Schema.String, external: Schema.Boolean, lifetime: Schema.Number },
  InviteNavigated: { generation: Schema.Number, location: Location },
  Session: { message: SessionMessage },
  Event: { message: EventMessage },
  ImportReport: { lifetime: Schema.Number, message: ImportMessage },
  Trash: { lifetime: Schema.Number, message: TrashMessage },
  SharedLinks: { lifetime: Schema.Number, message: SharedLinksMessage },
  Home: { lifetime: Schema.Number, message: HomeMessage },
  Folder: { lifetime: Schema.Number, message: FolderMessage },
  SpaceHome: { lifetime: Schema.Number, message: SpaceHomeMessage },
  OAuthConsent: { lifetime: Schema.Number, message: OAuthConsentMessage },
  Invite: { lifetime: Schema.Number, message: InviteMessage },
  SpaceSettings: { lifetime: Schema.Number, message: SettingsMessage },
  Switcher: { lifetime: Schema.Number, message: SwitcherMessage },
  Header: { generation: Schema.Number, lifetime: Schema.Number, message: HeaderMessage },
  Sidebar: { generation: Schema.Number, lifetime: Schema.Number, message: SidebarMessage },
  Retired: { lifetime: Schema.Number },
  Activity: { lifetime: Schema.Number, message: ActivityMessage },
  /** Spike (malleable UI): the person uses the agent panel: undoes what the agent did, or opens its details (JOS-39). */
  AgentPanel: { generation: Schema.Number, action: Schema.Literals(['undoAgent', 'toggleDetails', 'readMarks']) },
  /** Spike (malleable UI, JOS-39): the agent marks drawn now (`data-msg`, `data-msg-tag`), read when the chip is hovered or focused. */
  AgentMarks: { generation: Schema.Number, clicks: Schema.Array(Schema.String), typing: Schema.Array(Schema.String) },
  /** The person closes the guided tour's panel (ADR 0050). `generation` is the session that drew it. */
  TourEnded: { generation: Schema.Number },
  /** The person starts a built-in tour from the Tours page or the welcome offer. */
  TourStarted: { generation: Schema.Number, tour: Schema.Literals(TOUR_IDS) },
  /** The person turns the welcome offer away ("Not now"). */
  WelcomeDismissed: { generation: Schema.Number },
  EffectFinished: {},
});

export type Message = typeof Message.Type;
