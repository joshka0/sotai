// @vitest-environment jsdom
import { Schema } from 'effect';
import { afterEach, expect, it } from 'vitest';
import { authenticated, locationAt, rootAt } from '../root/acceptance.steps';
import { BridgeEvent } from '../root/bridge';
import { Message } from '../root/message';
import { update } from '../root/update';
import { hostReadout } from '../root/agentHost';
import { tourAnswer } from '../root/tourHost';
import { leaseOf, withAgentHost } from '../root/agentHostState';
import { Message as SessionMessage } from '../session/message';
import { installPageAgent, pageAgentOf, type PageAgent } from './pageAgent';
import { combineAgents } from './screensAgent';
import { sidebarPolicy } from '../../sidebar/page/agentPolicy';
import { CONFLUENCE_TOKEN_INPUT } from '../../sidebar/page/confluenceCommand';
import { Message as SidebarMessage } from '../../sidebar/page/message';
import { openConfluenceImport } from '../../sidebar/page/updateConfluence';

const SECRET = 'write-only-test-token';
const SUCCESSOR = 'Successor private form';

afterEach(() => { document.body.replaceChildren(); });

const begin = () => {
  let root = update(rootAt('/s/one'), authenticated()).model;
  const openForm = () => {
    const sidebar = root.sidebar!;
    root = { ...root, agentSurface: true, sidebar: { ...sidebar, model: openConfluenceImport(sidebar.model).model } };
    root = withAgentHost(root, { model: root }).model;
  };
  const edit = (value: string) => {
    const lease = leaseOf(root, 'sidebar')!;
    root = update(root, Message.Sidebar({ generation: lease.generation, lifetime: lease.lifetime,
      message: SidebarMessage.EditedConfluenceField({ field: 'newSpaceName', value }),
    })).model;
  };
  openForm();
  const field = document.createElement('input');
  field.id = CONFLUENCE_TOKEN_INPUT;
  document.body.append(field);
  const dispatched: Array<BridgeEvent> = [];
  const dispatch = (event: BridgeEvent) => {
    dispatched.push(event);
    root = update(root, Message.Bridge({ event })).model;
  };
  const sidebar = pageAgentOf(sidebarPolicy, () => {
    const lease = leaseOf(root, 'sidebar');

    return root.sidebar && lease ? { model: root.sidebar.model, generation: lease.generation, lifetime: lease.lifetime } : null;
  }, call => dispatch(BridgeEvent.Agent(call)), {
    read: () => hostReadout(root),
    secretFilled: (lease, name) => dispatch(BridgeEvent.AgentSecretFilled({ ...lease, name })),
  });
  const agent = combineAgents('sidebar', () => ({ sidebar }), () => hostReadout(root), (plan, show) => {
    const lease = leaseOf(root, 'sidebar');
    if (show && lease) dispatch(BridgeEvent.AgentTour({ generation: lease.generation, lifetime: lease.lifetime, plan }));
    return tourAnswer(root, plan);
  });
  const retire = (kind: 'session' | 'screen' | 'withdrawn') => {
    const old = leaseOf(root, 'sidebar')!;

    if (kind === 'session') {
      root = update(root, Message.Session({ message: SessionMessage.Unauthorized({ generation: old.generation }) })).model;
      root = update(root, Message.Session({ message: SessionMessage.Released({ generation: old.generation }) })).model;
      root = update(root, authenticated({ sequence: root.auth.sequence, subject: 'successor' })).model;
      expect(root.session!.reporter).toBeGreaterThan(old.generation);
      expect(root.session!.subject).toBe('successor');
    } else {
      root = update(root, Message.LocationChanged({ location: locationAt('/') })).model;

      if (kind === 'withdrawn') {
        expect(leaseOf(root, 'sidebar')).toBeNull();

        return;
      }
      root = update(root, Message.LocationChanged({ location: locationAt('/s/one') })).model;
      expect(root.session!.reporter).toBe(old.generation);
    }

    expect(leaseOf(root, 'sidebar')!.lifetime).toBeGreaterThan(old.lifetime);
    openForm();
    edit(SUCCESSOR);
  };

  return { agent, retire, edit, field, dispatched };
};

const webMcpCall = (agent: PageAgent) => {
  // The registration API infers its tool shape from the production installation target.
  const tools = new Map<string, (args: Schema.Json) => Promise<Schema.Json>>();
  const uninstall = installPageAgent(agent, { navigator: { modelContext: { registerTool: tool => {
    tools.set(tool.name, tool.execute);
  } } } });
  const call = async (name: string, args: Schema.Json) => {
    const execute = tools.get(name);

    if (!execute) throw new Error(`The page did not register ${name}`);
    const wire = await execute(args);
    const response = Schema.decodeUnknownSync(Schema.Struct({ content: Schema.Array(Schema.Struct({ type: Schema.Literal('text'), text: Schema.String })) }))(wire);

    return Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json))(response.content[0]!.text);
  };

  return { call, uninstall };
};

for (const transport of ['page', 'WebMCP'] as const) {
  for (const kind of ['ordinary', 'secret'] as const) {
    for (const retirement of ['current', 'session', 'screen', 'withdrawn'] as const) {
      it(`${transport} ${kind} call ${retirement === 'current' ? 'returns its settled view' : `refuses ${retirement} retirement`}`, async () => {
        const world = begin();
        const webMcp = transport === 'WebMCP' ? webMcpCall(world.agent) : null;
        const call = webMcp?.call ?? world.agent.call;

        try {
          const pending = call(kind === 'secret' ? 'sidebar.FillConfluenceToken' : 'sidebar.EditedConfluenceField',
            kind === 'secret' ? { value: SECRET } : { field: 'newSpaceName', value: 'Original form' });

          if (kind === 'secret') {
            expect(world.field.value).toBe(SECRET);
            expect(world.agent.host?.()).toMatchObject({ stage: { secrets: ['TypedConfluenceToken'] } });
          }
          if (retirement === 'current') world.edit('Current settled form');
          else world.retire(retirement);
          const answer = await pending;

          if (retirement === 'current') expect(answer).toMatchObject({ ok: true, view: { form: { fields: { newSpaceName: 'Current settled form' } } } });
          else expect(answer).toMatchObject({ ok: false, refusal: { code: 'unavailable' } });
          expect(JSON.stringify(answer)).not.toContain(SUCCESSOR);
          expect(JSON.stringify([answer, world.dispatched, world.agent.host?.()])).not.toContain(SECRET);
        } finally { webMcp?.uninstall(); }
      });
    }
  }
}
