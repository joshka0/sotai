import { captureSession, isCurrentSession, signalUnauthorized, type SessionStamp } from './fk/session/unauthorized';
import { WebsocketProvider } from 'y-websocket';
import type { Doc } from 'yjs';
import { EXPECTED_PRINCIPAL_QUERY, EXPECTED_PRINCIPAL_CLOSE_CODE, EXPECTED_PRINCIPAL_CODE } from '@shared/expectedPrincipal';
import { principalForWrite, isPrincipalRetired, retirePrincipal, subscribePrincipal } from './expectedPrincipal';

type ProviderOptions = NonNullable<ConstructorParameters<typeof WebsocketProvider>[3]> & { expectedPrincipal?: string };

/** A room keeps its original principal through reconnect and offline loading. */
export class PrincipalWebsocketProvider extends WebsocketProvider {
  private readonly stamp: SessionStamp | null;
  private readonly unsubscribePrincipal: () => void;

  constructor(serverUrl: string, room: string, doc: Doc, options: ProviderOptions = {}) {
    const expected = principalForWrite(options.expectedPrincipal);
    super(serverUrl, room, doc, {
      ...options,
      params: Object.freeze({ ...options.params, [EXPECTED_PRINCIPAL_QUERY]: expected }),
      connect: false,
      // Cross-tab broadcasts bypass the server's principal and permission checks.
      disableBc: true,
    });
    this.stamp = captureSession();
    this.on('connection-close', event => {
      if (event?.code === EXPECTED_PRINCIPAL_CLOSE_CODE && event.reason === EXPECTED_PRINCIPAL_CODE) signalUnauthorized(this.stamp);
    });
    this.unsubscribePrincipal = subscribePrincipal(() => {
      if (this.stamp ? isCurrentSession(this.stamp) : !isPrincipalRetired()) return;
      this.shouldConnect = false;
      this.ws?.close();
    });

    if (options.connect !== false) this.connect();
  }

  override connect(): void {
    if (this.stamp ? !isCurrentSession(this.stamp) : isPrincipalRetired()) {
      this.shouldConnect = false;

      return;
    }

    super.connect();
  }

  override destroy(): void {
    this.unsubscribePrincipal();
    super.destroy();
  }
}
