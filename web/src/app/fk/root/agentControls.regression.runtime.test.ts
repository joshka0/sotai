// @vitest-environment jsdom
import { Predicate } from 'effect';
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/react';
import { startSettings, answer, siteTitle } from '../../settings/page/settings.world.steps';
import { captureSession, signalUnauthorized } from '../session/unauthorized';
import * as PageAgentModule from '../agentSurface/pageAgent';
import { type PageAgent } from '../agentSurface/pageAgent';
import { IslandBridge, type BridgeEvent } from './bridge';
import { signedInFixture } from './acceptance.steps';

afterEach(() => {
  vi.restoreAllMocks();
});

const begin = async () => {
  let agent: PageAgent | null = null;
  let subject = 'owner';
  const install = PageAgentModule.installPageAgent;
  vi.spyOn(PageAgentModule, 'installPageAgent').mockImplementation((value, target) => {
    agent = value;

    return install(value, target);
  });
  localStorage.setItem('sotai:agent-surface', '1');
  startSettings({ handlers: {
    'GET /api/auth/state': () => answer({ ...signedInFixture, user: { ...signedInFixture.user, id: subject }, memberships: { eng: 'admin' } }),
  } });
  await siteTitle();
  await waitFor(() => expect(agent).not.toBeNull());
  const currentAgent = (): PageAgent => {
    if (!agent) throw new Error('The shipped root has not installed its agent');

    return agent;
  };
  const stage = async (title: string) => {
    await expect(currentAgent().call('settings.EditedSite', { key: 'title', value: title })).resolves.toMatchObject({ ok: true });
    await waitFor(() => expect(currentAgent().host?.()).toMatchObject({ screens: { settings: { stage: { fields: ['title'] } } } }));
  };
  const replaceGeneration = async () => {
    const old = captureSession();
    expect(old).not.toBeNull();
    subject = 'successor';
    signalUnauthorized(old);
    await waitFor(() => {
      expect(captureSession()).not.toBeNull();
      expect(captureSession()).not.toEqual(old);
    });
    await waitFor(() => expect(currentAgent().tools().some(tool => tool.name === 'settings.EditedSite')).toBe(true));
  };

  return { agent: currentAgent, stage, replaceGeneration };
};

it('a keyboard undo generated before retirement cannot undo the successor when its bridge delivery is delayed', async () => {
  const world = await begin();
  await world.stage('Old agent title');
  type Undo = ReturnType<typeof BridgeEvent.AgentUndo>;
  let pending: { bridge: IslandBridge; event: Undo } | null = null;
  const send = IslandBridge.prototype.send;
  vi.spyOn(IslandBridge.prototype, 'send').mockImplementation(function (this: IslandBridge, event) {
    if (Predicate.isTagged(event, 'AgentUndo')) pending = { bridge: this, event };
    else send.call(this, event);
  });
  fireEvent.keyDown(document.body, { key: 'z', code: 'KeyZ', ctrlKey: true, altKey: true });
  expect(pending).not.toBeNull();
  await world.replaceGeneration();
  await world.stage('Successor agent title');
  await waitFor(async () => expect((await siteTitle()).value).toBe('Successor agent title'));
  const before = world.agent().host?.();
  const deliver = () => {
    if (!pending) throw new Error('The real keyboard handler sent no undo event');
    send.call(pending.bridge, pending.event);
  };
  deliver();
  // The next page-agent call settles earlier delivery through the real root.
  await world.agent().call('settings.EditedSite', { key: 'tagline', value: 'Delivery barrier' });
  expect((await siteTitle()).value).toBe('Successor agent title');
  expect(before).toMatchObject({ screens: { settings: { stage: { fields: ['title'] } } } });
});

const holdFrames = () => {
  const callbacks = new Map<number, FrameRequestCallback>();
  let sequence = 0;
  vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(callback => {
    const id = ++sequence;
    callbacks.set(id, callback);

    return id;
  });
  vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(id => { callbacks.delete(id); });

  return () => {
    const ready = [...callbacks.values()];
    callbacks.clear();
    for (const callback of ready) callback(performance.now());
  };
};

const panelButton = async (action: 'undoAgent' | 'endTour'): Promise<HTMLElement> => waitFor(() => {
  const button = document.querySelector(`[data-agent-action="${action}"]`);

  if (!(button instanceof HTMLElement)) throw new Error(`The ${action} panel button is not drawn`);

  return button;
});

const tour = async (agent: PageAgent, title: string) => {
  expect(agent.proposeTour?.({ question: 'Change the site title', steps: [
    { tool: 'settings.EditedSite', args: { key: 'title', value: title }, say: 'Edit the title.' },
  ] })).toMatchObject({ ok: true });
  await waitFor(() => expect(agent.host?.()).toMatchObject({ tour: { status: 'running' } }));
};

for (const action of ['undoAgent', 'endTour'] as const) it(`a delayed old panel ${action} click cannot change a successor before the next render frame`, async () => {
  const world = await begin();
  await world.stage('Old agent title');

  if (action === 'endTour') await tour(world.agent(), 'Old tour title');
  const old = await panelButton(action);
  const draw = holdFrames();
  await world.replaceGeneration();
  await world.stage('Successor agent title');

  if (action === 'endTour') await tour(world.agent(), 'Successor tour title');
  expect(old.isConnected).toBe(true);
  fireEvent.click(old);
  await world.agent().call('settings.EditedSite', { key: 'tagline', value: 'Delivery barrier' });

  if (action === 'endTour') expect(world.agent().host?.()).toMatchObject({ tour: { status: 'running' } });
  else expect(world.agent().host?.()).toMatchObject({ screens: { settings: { stage: { fields: ['title', 'tagline'] } } } });
  draw();
  await waitFor(async () => expect((await siteTitle()).value).toBe('Successor agent title'));
});

for (const action of ['undoAgent', 'endTour'] as const) it(`current panel ${action} remains usable after replacement`, async () => {
  const world = await begin();
  await world.replaceGeneration();
  await world.stage('Current agent title');

  if (action === 'endTour') await tour(world.agent(), 'Current tour title');
  fireEvent.click(await panelButton(action));

  if (action === 'endTour') await waitFor(() => expect(world.agent().host?.()).toMatchObject({ tour: null }));
  else await waitFor(async () => expect((await siteTitle()).value).toBe('Acme'));
});

it('current keyboard undo remains usable after replacement', async () => {
  const world = await begin();
  await world.replaceGeneration();
  await world.stage('Current agent title');
  fireEvent.keyDown(document.body, { key: 'z', code: 'KeyZ', ctrlKey: true, altKey: true });
  await waitFor(async () => expect((await siteTitle()).value).toBe('Acme'));
});
