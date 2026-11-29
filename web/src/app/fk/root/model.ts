import { Model as Activity } from '../adminActivity/model';
import { Schema } from 'effect';
import { Model as Board } from '../../../diagrams/native/model';
import { Model as ImportReport } from '../../onboarding/importReport/model';
import { Model as Header } from '../../header/native/model';
import { Model as Sidebar } from '../../sidebar/page/model';
import { Model as Switcher } from '../../switcher/page/model';
import { Model as Trash } from '../../trash/page/model';
import { Model as SharedLinks } from '../../sharedLinks/page/model';
import { Model as Home } from '../../home/page/model';
import { Model as Folder } from '../../folder/page/model';
import { Model as SpaceHome } from '../../spaceHome/page/model';
import { Model as OAuthConsent } from '../../oauthConsent/page/model';
import { Model as Invite } from '../../invites/page/model';
import { Model as SpaceSettings } from '../../settings/page/model';
import { Model as SessionModel } from '../session/model';
import { Model as ShellModel } from '../shell/model';
import { Location } from './location';
import { AppRoute } from './routes';

export const Session = Schema.Struct({
  branch: Schema.Number,
  reporter: Schema.Number,
  subject: Schema.String,
  isAdmin: Schema.Boolean,
});

export const Child = Schema.Union([
  Schema.TaggedStruct('None', {}),
  Schema.TaggedStruct('Activity', { lifetime: Schema.Number, model: Activity }),
  Schema.TaggedStruct('ImportReport', { lifetime: Schema.Number, model: ImportReport }),
  Schema.TaggedStruct('Trash', { lifetime: Schema.Number, model: Trash }),
  Schema.TaggedStruct('SharedLinks', { lifetime: Schema.Number, model: SharedLinks }),
  Schema.TaggedStruct('NativeBoard', { lifetime: Schema.Number, model: Board }),
  Schema.TaggedStruct('NotFound', { lifetime: Schema.Number }),
  /** The Tours page (ADR 0050): it draws from the root's model, so it has no state of its own. */
  Schema.TaggedStruct('Tours', { lifetime: Schema.Number }),
  Schema.TaggedStruct('Home', { lifetime: Schema.Number, model: Home }),
  Schema.TaggedStruct('OAuthConsent', { lifetime: Schema.Number, model: OAuthConsent }),
  Schema.TaggedStruct('Invite', { lifetime: Schema.Number, model: Invite }),
  Schema.TaggedStruct('SpaceSettings', { lifetime: Schema.Number, model: SpaceSettings }),
  Schema.TaggedStruct('Folder', { lifetime: Schema.Number, model: Folder }),
  Schema.TaggedStruct('SpaceHome', { lifetime: Schema.Number, model: SpaceHome }),
]);

export const Model = Schema.Struct({
  location: Location,
  route: AppRoute,
  hostSite: Schema.NullOr(Schema.String),
  instance: Schema.String,
  branch: Schema.Number,
  routeLifetime: Schema.Number,
  revision: Schema.Number,
  locale: Schema.String,
  language: Schema.String,
  siteLanguage: Schema.NullOr(Schema.String),
  brand: Schema.String,
  /** The instance logo, and the one for dark mode when the instance has it. The theme loads after start, so the root keeps what the theme reported. */
  brandLogo: Schema.Struct({ light: Schema.String, dark: Schema.NullOr(Schema.String) }),
  title: Schema.String,
  auth: SessionModel,
  session: Schema.NullOr(Session),
  switcher: Schema.NullOr(Schema.Struct({ lifetime: Schema.Number, model: Switcher })),
  shell: ShellModel,
  header: Schema.NullOr(Schema.Struct({ lifetime: Schema.Number, model: Header })),
  sidebar: Schema.NullOr(Schema.Struct({ lifetime: Schema.Number, model: Sidebar })),
  /** Spike (malleable UI): this browser opted in to the agent surface (`sotai:agent-surface`), read once at start. */
  agentSurface: Schema.Boolean,
  /** Spike (malleable UI, JOS-39): the agent panel's details (what the agent can do here) are open. */
  agentDetails: Schema.Boolean,
  /** Spike (malleable UI, JOS-39): the drawn controls the agent may drive now, outlined while the chip is hovered or focused. */
  agentOutline: Schema.Struct({ clicks: Schema.Array(Schema.String), typing: Schema.Array(Schema.String) }),
  /**
   * Spike (malleable UI): the agent hosts of the screens on the surface and the undo order across them
   * (`fk/root/agentHost.ts` `AgentState`). Opaque here: they hold screen models and messages.
   */
  agent: Schema.NullOr(Schema.Unknown),
  /** The guided tour of this session (`fk/root/tourHost.ts`, ADR 0050). Opaque here: it holds screen messages. */
  tour: Schema.NullOr(Schema.Unknown),
  /** The person turned the welcome offer away in this session; the saved hint (`welcome-tour`) keeps it away after that. */
  welcomeDismissed: Schema.Boolean,
  child: Child,
});

export type Model = typeof Model.Type;

export type Session = typeof Session.Type;
