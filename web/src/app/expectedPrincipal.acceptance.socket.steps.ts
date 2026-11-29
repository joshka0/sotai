/** Browser socket events under test control; Yjs, its provider and BroadcastChannel remain real. */
export class ControlledSocket extends EventTarget implements WebSocket {
  static readonly CONNECTING = 0; static readonly OPEN = 1; static readonly CLOSING = 2; static readonly CLOSED = 3;
  static instances: ControlledSocket[] = [];
  readonly CONNECTING = 0; readonly OPEN = 1; readonly CLOSING = 2; readonly CLOSED = 3;
  readonly url: string; readonly protocol = ''; readonly extensions = ''; readonly bufferedAmount = 0;
  readyState: WebSocket['readyState'] = 0; binaryType: BinaryType = 'arraybuffer'; sent: (string | ArrayBufferLike | Blob | ArrayBufferView)[] = [];
  onopen: ((this: WebSocket, ev: Event) => unknown) | null = null;
  onmessage: ((this: WebSocket, ev: MessageEvent) => unknown) | null = null;
  onclose: ((this: WebSocket, ev: CloseEvent) => unknown) | null = null;
  onerror: ((this: WebSocket, ev: Event) => unknown) | null = null;
  constructor(url: string | URL, _protocols?: string | string[]) { super(); this.url = String(url); ControlledSocket.instances.push(this); }
  open() { this.readyState = 1; this.onopen?.call(this, new Event('open')); }
  receive(data: unknown) { this.onmessage?.call(this, new MessageEvent('message', { data })); }
  send(data: string | ArrayBufferLike | Blob | ArrayBufferView) { this.sent.push(data); }
  close(code = 1000, reason = '') { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.call(this, new CloseEvent('close', { code, reason })); }
}
