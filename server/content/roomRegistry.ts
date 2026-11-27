import { createRequire } from 'node:module';
import type { IncomingMessage } from 'node:http';
import type * as Y from 'yjs';

interface PersistenceHooks {
  bindState: (docName: string, doc: Y.Doc) => Promise<void> | void;
  writeState: (docName: string, doc: Y.Doc) => Promise<void>;
  provider?: unknown;
}

interface YWebsocketUtilsModule {
  // `conn` is really a ws.WebSocket, but `import * as WS from 'ws'` (needed for CJS
  // interop without esModuleInterop) can't be used as a type — see attachToServer,
  // where the real ws.WebSocket instance from wss.handleUpgrade flows in here.
  setupWSConnection: (conn: unknown, req: IncomingMessage, opts?: { docName?: string; gc?: boolean }) => void;
  setPersistence: (hooks: PersistenceHooks) => void;
  docs: Map<string, Y.Doc>;
  /** The exact class y-websocket's own (fire-and-forget) getYDoc() constructs internally.
   *  Round-8 P0 fix (ensureDocSeeded below) needs to pre-create + fully AWAIT a doc's
   *  seeding itself, before any connection can reach it — which means constructing it
   *  ourselves via this same class rather than going through getYDoc. */
  WSSharedDoc: new (name: string) => Y.Doc;
}

const require = createRequire(import.meta.url);

// The package's exports map only defines the extensionless "./bin/utils" subpath
// (it resolves to bin/utils.cjs internally) — requiring the ".cjs" path directly
// is rejected under strict exports-map resolution (e.g. Vitest/Vite).
// eslint-disable-next-line @typescript-eslint/no-var-requires
const ywsUtils = require('y-websocket/bin/utils') as YWebsocketUtilsModule;

export const { setupWSConnection, setPersistence, docs, WSSharedDoc } = ywsUtils;

