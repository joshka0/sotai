import type { BoardCollabSession } from '../boardRoom';
import { Message } from './model';

export function observeBoardRoom(session: BoardCollabSession, options: {
  current: () => boolean;
  synced: () => boolean;
  sync: (value: boolean) => void;
  scene: () => void;
  schedule: () => void;
  send: (message: Message) => void;
  failed: () => void;
}): () => void {
  const onSync = (value: boolean) => { options.sync(value); options.schedule(); };

  const onStatus = ({ status }: { status: string }) => {
    if (!options.current()) return;

    if (status === 'connected' || status === 'connecting' || status === 'disconnected') {
      options.send(Message.ConnectionChanged({ connection: status === 'disconnected' ? 'offline' : status }));
    }

    if (status === 'disconnected' && !options.synced()) options.failed();
  };

  const onTransaction = () => { options.scene(); options.schedule(); };

  session.provider.on('sync', onSync);
  session.provider.on('status', onStatus);
  session.awareness.on('change', options.schedule);
  session.doc.on('afterTransaction', onTransaction);

  return () => {
    session.provider.off('sync', onSync);
    session.provider.off('status', onStatus);
    session.awareness.off('change', options.schedule);
    session.doc.off('afterTransaction', onTransaction);
  };
}
