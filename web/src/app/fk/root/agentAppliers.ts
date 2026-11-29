import { Predicate } from 'effect';
import { type Update } from 'foldkit';
import { type Message as SidebarMessage } from '../../sidebar/page/message';
import { type Message as HeaderMessage } from '../../header/native/message';
import { type Message as SettingsMessage } from '../../settings/page/message';
import { type Appliers } from './agentHost';
import { headerMessage } from './headerUpdate';
import { sidebarMessage } from './sidebarUpdate';
import { settingsMessage } from './settingsUpdate';
import { type Message } from './message';
import { type Model } from './model';
import { type Resources } from './update';

type Result = Update.Return<Model, Message, Resources>;

/** Spike (malleable UI): how the agent hosts apply a message to each screen shown now, with its sender. */
export const appliers = (publish: (result: Result) => Result): Appliers => ({
  sidebar: (model, message, sender) => model.sidebar
    ? sidebarMessage(model, model.sidebar.model.context.generation, model.sidebar.model.context.lifetime, /* SAFETY: The screen key selects its matching policy, admission and host configuration before this applier runs; each produces this screen’s Message. */ message as SidebarMessage, publish, sender) : { model },
  header: (model, message, sender) => model.header
    ? headerMessage(model, model.header.model.context.generation, model.header.model.context.lifetime, /* SAFETY: The screen key selects its matching policy, admission and host configuration before this applier runs; each produces this screen’s Message. */ message as HeaderMessage, sender) : { model },
  settings: (model, message, sender) => Predicate.isTagged(model.child, 'SpaceSettings')
    ? settingsMessage(model, model.child.lifetime, /* SAFETY: The screen key selects its matching policy, admission and host configuration before this applier runs; each produces this screen’s Message. */ message as SettingsMessage, publish, sender) : { model },
});
