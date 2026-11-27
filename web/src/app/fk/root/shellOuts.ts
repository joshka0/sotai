import { type Update } from 'foldkit';
import { Message as HeaderMessage } from '../../header/native/message';
import { Message as SidebarMessage } from '../../sidebar/page/message';
import { type Out } from '../../spaceHome/page/update';
import { headerMessage } from './headerUpdate';
import { Message } from './message';
import { type Model } from './model';
import { sidebarMessage } from './sidebarUpdate';
import { type Resources } from './update';

type Result = Update.Return<Model, Message, Resources>;

/**
 * What a screen asks of the shell's dialogs: Access, New page, the New page dialog on a task board, and Publish. The shell owns them,
 * so two modals never stack: with no session, or with one of them open, the request is dropped.
 */
export const openedByShell = (model: Model, outs: ReadonlyArray<Out | Readonly<{ _tag: 'OpenPublish' }>>, publish: (result: Result) => Result): Result => {
  let next = model;
  const commands: Array<NonNullable<Result['commands']>[number]> = [];
  const reporter = model.session?.reporter;

  if (reporter === undefined || model.header?.model.dialog.isOpen || model.sidebar?.model.dialog) return { model, commands };

  for (const out of outs) {
    const opened = out._tag === 'OpenAccess'
      ? headerMessage(next, reporter, next.shell.lifetime, HeaderMessage.AccessOpened({ id: out.id, title: out.title }))
      : sidebarMessage(next, reporter, next.shell.lifetime,
        out._tag === 'OpenNewPage' ? SidebarMessage.OpenedNewPage({ path: out.path })
          : out._tag === 'OpenPublish' ? SidebarMessage.OpenedPublish() : SidebarMessage.OpenedTaskBoard(), publish);

    next = opened.model;
    commands.push(...(opened.commands ?? []));
  }

  return { model: next, commands };
};
