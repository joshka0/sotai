// Spike (malleable UI): imported only behind import.meta.env.DEV by the page host.
import { Schema, Predicate } from 'effect';
import { type PageAgent } from './pageAgent';
import { MAX_RELAY_MESSAGE, parseRequest, relayTarget, CallParams, type RelayResponse } from './relayProtocol';
import { PlanInput } from './tour.pure';

export type RelayConnection = Readonly<{
  /** Call after each model change. Tells the relay when `tools()` differs from what it last knew. */
  toolsMayHaveChanged: () => void;
  disconnect: () => void;
}>;

/** The tool list as the relay would read it, compared as text. */
const toolsText = (agent: PageAgent): string => JSON.stringify(agent.tools());

/**
 * Connects the page agent to the local dev relay. Reconnects every 2 s until disposed.
 * The connection owns its socket and timer; no callback from an old socket answers on a newer one.
 */
export const connectRelay = (agent: PageAgent, setting: string | null): RelayConnection => {
  const target = setting === null ? null : relayTarget(setting);

  if (!target) return { toolsMayHaveChanged: () => {}, disconnect: () => {} };

  let stopped = false;
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // The tool list the relay knows: the one at the hello or at the last tools-changed marker. Null before a hello.
  let reported: string | null = null;

  const connect = (): void => {
    if (stopped) return;
    const current = new WebSocket(target.url);
    socket = current;
    current.onopen = () => {
      if (stopped || socket !== current) return;
      current.send(JSON.stringify({ hello: 'sotai-agent-page', token: target.token }));
      reported = toolsText(agent);
    };

    current.onmessage = async event => {
      if (stopped || socket !== current || current.readyState !== WebSocket.OPEN) return;
      const request = Predicate.isString(event.data) ? parseRequest(event.data) : null;

      if (!request) { current.close(1008, 'invalid relay request');

 return; }

      let response: RelayResponse;

      try {
        let result: Schema.Json;

        switch (request.method) {
          // Tool input schemas are typed as JSON Schema documents; the socket carries them as JSON.
          case 'tools': result = Schema.decodeUnknownSync(Schema.Json)(agent.tools()); break;
          case 'view': result = agent.view(); break;
          case 'host':
            result = agent.host ? agent.host() : { ok: false, refusal: { code: 'unavailable', reason: 'the page has no host' } }; break;
          case 'call': {
            const params = Schema.decodeUnknownSync(CallParams)(request.params);
            result = await agent.call(params.name, params.args); break;
          }

          case 'checkTour': case 'proposeTour': {
            const plan = Schema.decodeUnknownSync(PlanInput)(request.params);
            const run = agent[request.method];
            result = run ? run(plan) : { ok: false, refusal: { code: 'unavailable', reason: 'the page has no tour host' } }; break;
          }
        }

        response = { id: request.id, result: result ?? null };
      } catch {
        // Errors may quote a secret argument. Return a fixed transport error instead.
        response = { id: request.id, error: 'the page could not answer the request' };
      }

      if (stopped || socket !== current || current.readyState !== WebSocket.OPEN) return;
      let text: string;

      try { text = JSON.stringify(response); }
      catch { text = JSON.stringify({ id: request.id, error: 'the page could not encode its answer' }); }

      if (text.length > MAX_RELAY_MESSAGE) current.close(1009, 'relay answer too large');
      else current.send(text);
    };

    current.onerror = () => current.close();
    current.onclose = () => {
      if (stopped || socket !== current) return;
      socket = null;
      reported = null;
      timer = setTimeout(connect, 2000);
    };
  };

  connect();

  return {
    toolsMayHaveChanged: () => {
      const current = socket;

      if (stopped || reported === null || !current || current.readyState !== WebSocket.OPEN) return;
      const now = toolsText(agent);

      if (now === reported) return;
      reported = now;
      current.send(JSON.stringify({ toolsChanged: true }));
    },
    disconnect: () => {
      stopped = true;
      clearTimeout(timer);
      const current = socket;
      socket = null;
      reported = null;
      current?.close();
    },
  };
};

/** Applies the dev URL parameters, then removes them without reloading the page. */
export const readDevParams = (location: Location, storage: Storage): boolean => {
  const url = new URL(location.href);
  const surface = url.searchParams.get('agent-surface');
  const relay = url.searchParams.get('agent-relay');
  let changed = false;

  try {
    if (surface === '1') { storage.setItem('sotai:agent-surface', '1'); changed = true; }

    if (relay !== null && relayTarget(relay)) { storage.setItem('sotai:agent-relay', relay); changed = true; }
  } catch {
    // A blocked browser store cannot enable the dev surface. Still remove the token from the address.
  } finally {
    if (url.searchParams.has('agent-surface') || url.searchParams.has('agent-relay')) {
      url.searchParams.delete('agent-surface');
      url.searchParams.delete('agent-relay');
      history.replaceState(history.state, '', url.href);
    }
  }

  return changed;
};
