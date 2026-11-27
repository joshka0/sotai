// Spike (malleable UI): the dev-only agent relay's wire protocol. Pure types and checks: no DOM, no I/O.
//
// A local relay process (`scripts/agent-relay.ts`) serves the page's agent surface as MCP over stdio to an agent
// that cannot run page script (a Mac agent next to jev-hand). The page connects to the relay over a local
// WebSocket and answers its requests with the same `window.sotaiAgent` functions, so admission stays in the page.
// Decided by the parent agent for the operator, 2026-11-14 (STATUS.md P1 = a). Remove with the spike.

import { Option, Schema, Predicate } from 'effect';

/** The `call` payload. A tour method's payload is a `PlanInput` (`tour.pure`). */
export const CallParams = Schema.Struct({ name: Schema.String, args: Schema.optional(Schema.Json) });

/** What the relay may ask the page. Each maps to one `PageAgent` function. */
export type RelayMethod = 'tools' | 'view' | 'call' | 'host' | 'checkTour' | 'proposeTour';

/** Relay → page. `params` is `{ name, args }` for `call`, the plan for the tour methods, absent otherwise. */
export type RelayRequest = Readonly<{ id: number; method: RelayMethod; params?: Schema.Json }>;

/** Page → relay. Exactly one of `result` and `error`. */
export type RelayResponse = Readonly<{ id: number; result?: Schema.Json; error?: string }>;

/** The page's first message after the socket opens. The relay closes the socket unless the token matches. */
export type RelayHello = Readonly<{ hello: 'sotai-agent-page'; token: string }>;

/**
 * Page → relay, after the hello: the result of `tools()` changed since the page last reported it or said hello.
 * It carries no tool data; the relay tells its MCP client, which then lists the tools again (R7).
 */
export type RelayToolsChanged = Readonly<{ toolsChanged: true }>;

/** Largest message either side accepts, in characters. A larger one closes the socket. */
export const MAX_RELAY_MESSAGE = 1_000_000;

const JsonText = Schema.fromJsonString(Schema.Json);

const isJsonObject = (value: Schema.Json): value is Schema.JsonObject => Predicate.isObject(value);

/** One message as a JSON object; null when it is too large, not JSON, or not an object. */
const readMessage = (text: string): Schema.JsonObject | null => {
  if (text.length > MAX_RELAY_MESSAGE) return null;
  const value = Option.getOrNull(Schema.decodeUnknownOption(JsonText)(text));

  return value !== null && isJsonObject(value) ? value : null;
};

const isId = (id: Schema.Json | undefined): id is number => Predicate.isNumber(id) && Number.isSafeInteger(id) && id >= 0;

/** Parses one request from the relay; null for anything else (wrong shape, unknown method, too large). */
export const parseRequest = (text: string): RelayRequest | null => {
  const value = readMessage(text);

  if (!value || !isId(value.id) || !('method' in value)) return null;
  const id = value.id;
  const method = value.method;
  const requestParams = 'params' in value ? { params: value.params } : {};

  switch (method) {
    case 'tools': case 'view': case 'host': case 'call': case 'checkTour': case 'proposeTour':
      return { id, method, ...requestParams };
    default: return null;
  }
};

/** Parses one response, hello or tools-changed marker from the page; null for anything else. */
export const parsePageMessage = (text: string): RelayResponse | RelayHello | RelayToolsChanged | null => {
  const value = readMessage(text);

  if (!value) return null;

  if ('toolsChanged' in value) return value.toolsChanged === true && Object.keys(value).length === 1 ? { toolsChanged: true } : null;

  if ('hello' in value) return value.hello === 'sotai-agent-page' && Predicate.isString(value.token)
    ? { hello: value.hello, token: value.token } : null;

  if (!isId(value.id)) return null;
  const id = value.id;

  if ('result' in value && !('error' in value)) return { id, result: value.result };

  if ('error' in value && Predicate.isString(value.error) && !('result' in value)) return { id, error: value.error };

  return null;
};

/**
 * The relay address from a dev setting, `ws://127.0.0.1:<port>` or `ws://localhost:<port>` only, with the token
 * after `#`. Anything else (another host, wss to a remote, no token, a port outside 1024–65535) is null.
 */
export const relayTarget = (setting: string): Readonly<{ url: string; token: string }> | null => {
  const match = /^(ws:\/\/(?:127\.0\.0\.1|localhost):([0-9]+)\/?)#([^\s#]+)$/.exec(setting);

  if (!match) return null;
  const [, url, port, token] = match;

  return url && token && Number(port) >= 1024 && Number(port) <= 65535 ? { url, token } : null;
};
