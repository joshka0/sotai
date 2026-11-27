import { Predicate, type Schema } from 'effect';
// Spike (malleable UI): the in-page agent surface. It hands a screen's tools to an agent that runs in this
// page — a WebMCP host (`modelContext`) when the browser has one, and `window.sotaiAgent` for a
// test driver. A call is admitted here for a quick answer and admitted again by the root `update`.
import { admit, admitSecret, readView, toolList, type Policy, type Refusal, type Tool } from './surface.pure';
import { type PlanInput } from './tour.pure';

export type CallResult =
  | Readonly<{ ok: true; effects: ReadonlyArray<string>; view: Schema.Json }>
  | Readonly<{ ok: false; refusal: Refusal }>;

export type TourAnswer =
  | Readonly<{ ok: true; steps: ReadonlyArray<Readonly<{ tool: string; say: string; type: string | null; effects: ReadonlyArray<string> }>>; view: Schema.Json }>
  | Readonly<{ ok: false; at: number; refusal: Refusal; view?: Schema.Json }>;

export type PageAgent = Readonly<{
  tools: () => ReadonlyArray<Tool>;
  view: () => Schema.JsonObject | null;
  call: (name: string, args?: Schema.Json) => Promise<CallResult>;
  /** Over all screens (`combineAgents`): runs a tour plan and returns the view it leads to; nothing is shown or sent. */
  checkTour?: (plan: PlanInput) => TourAnswer;
  /** Over all screens (`combineAgents`): checks a plan and shows it to the person. */
  proposeTour?: (plan: PlanInput) => TourAnswer;
  /** With a host: what the host holds (log, undo, tour, stage, notice), for a driver. Never a secret. */
  host?: () => Schema.Json;
}>;

/** What the page's host offers the agent beyond tool calls (spike). The guided tour is the root's (ADR 0050). */
export type HostLink = Readonly<{
  read: () => Schema.Json;
  /** Called after the page wrote a secret field. Carries the tool name, never the value. */
  secretFilled: (lease: Readonly<{ generation: number; lifetime: number }>, name: string) => void;
}>;

/** Where the screen is now: its model and the lease that a message must carry. Null while the screen is not shown. */
export type ScreenLease<Model> = Readonly<{ model: Model; generation: number; lifetime: number }>;

type ModelContextTool = { name: string; description: string; inputSchema: unknown; execute: (args: Schema.Json) => Promise<Schema.Json> };

type ModelContext = { registerTool?: (tool: ModelContextTool) => { unregister?: () => void } | void };

const NOT_SHOWN: Refusal = { code: 'unavailable', reason: 'the screen is not shown' };

/** Waits until the runtime has applied the message and drawn: the next task after the send. */
const settled = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));

export const pageAgentOf = <Model, Msg>(
  policy: Policy<Model, Msg>,
  lease: () => ScreenLease<Model> | null,
  send: (call: Readonly<{ generation: number; lifetime: number; name: string; args: Schema.Json }>) => void,
  host?: HostLink,
): PageAgent => {
  const viewNow = (): Schema.JsonObject | null => { const now = lease();

 return now ? readView(policy, now.model) : null; };

  const response = (origin: ScreenLease<Model>, effects: ReadonlyArray<string>): CallResult => {
    const now = lease();

    if (!now || now.generation !== origin.generation || now.lifetime !== origin.lifetime) {
      return { ok: false, refusal: { code: 'unavailable', reason: 'the screen changed before the call settled' } };
    }

    return { ok: true, effects, view: readView(policy, now.model) };
  };

  /**
   * A secret fill (ui-sdk's write-only field): admitted with the value here, the value written into the field, and
   * only the tool name sent on. The value is never kept, logged or returned.
   */
  const fillSecret = async (now: ScreenLease<Model>, link: HostLink, name: string, args: Schema.Json): Promise<CallResult> => {
    const admission = admitSecret(policy, now.model, { name, args }, true);

    if (Predicate.isTagged(admission, 'Refused')) return { ok: false, refusal: admission.refusal };
    const field = document.getElementById(admission.target);

    if (!(field instanceof HTMLInputElement)) return { ok: false, refusal: { code: 'unavailable', reason: 'the field is not shown' } };
    // SAFETY: admitSecret accepted these exact arguments with withValue=true, which checked the sole value field as a nonempty string.
    field.value = (args as { value: string }).value;
    link.secretFilled(now, name);
    await settled();

    return response(now, []);
  };

  const hostRead = host ? { host: host.read } : {};

  return {
    tools: () => { const now = lease();

 return now ? toolList(policy, now.model) : []; },
    view: viewNow,
    call: async (name, args = {}) => {
      const now = lease();

      if (!now) return { ok: false, refusal: NOT_SHOWN };
      const suffix = name.startsWith(`${policy.screen}.`) ? name.slice(policy.screen.length + 1) : null;

      if (host && suffix !== null && Object.hasOwn(policy.secrets ?? {}, suffix)) return fillSecret(now, host, name, args);
      const admission = admit(policy, now.model, { name, args });

      if (Predicate.isTagged(admission, 'Refused')) return { ok: false, refusal: admission.refusal };
      const effects = policy.effects?.(now.model, admission.message) ?? [];
      send({ generation: now.generation, lifetime: now.lifetime, name, args });
      await settled();

      return response(now, effects);
    },
    ...hostRead,
  };
};

/** Hands the agent to the page. Returns the function that takes it back. */
export const installPageAgent = (
  agent: PageAgent,
  target: { sotaiAgent?: PageAgent; navigator?: { modelContext?: ModelContext }; document?: { modelContext?: ModelContext } } = /* SAFETY: The browser global is the installation target; modelContext and sotaiAgent are optional draft and application extensions. */ globalThis as never,
): (() => void) => {
  target.sotaiAgent = agent;
  const registrations: Array<{ unregister?: () => void } | void> = [];
  // WebMCP is a draft: explainers put it on `navigator`, ui-sdk calls it on `document`. Untested here: no browser in the workbench has it.
  const context = target.navigator?.modelContext ?? target.document?.modelContext;

  if (context?.registerTool) {
    for (const tool of agent.tools()) {
      registrations.push(context.registerTool({
        ...tool,
        execute: async args => ({ content: [{ type: 'text', text: JSON.stringify(await agent.call(tool.name, args)) }] }),
      }));
    }
  }

  return () => {
    if (target.sotaiAgent === agent) delete target.sotaiAgent;

    for (const registration of registrations) registration?.unregister?.();
  };
};

/** Spike gate: the surface is off unless this browser opts in. */
export const agentSurfaceEnabled = (): boolean => {
  try { return localStorage.getItem('sotai:agent-surface') === '1'; } catch { return false; }
};
