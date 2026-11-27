import { expect, it } from 'vitest';
import { startHost, undoAgent } from '../../fk/agentSurface/host.pure';
import { emptyUndo, observeStep } from '../../fk/agentSurface/undo.pure';
import { sidebarHostConfig } from './agentForm';
import { fixtureModel } from './agentFixture';

it('U11 sidebar folder tag and agent rows undo per member while section order stays ordered', () => {
  const config = sidebarHostConfig();
  const initial = fixtureModel();

  if (!initial.stored) throw new Error('Fixture requires loaded sidebar preferences');

  for (const field of ['expanded', 'tagsExpanded', 'agentExpanded'] as const) {
    const model = { ...initial, stored: { ...initial.stored, [field]: ['a', 'b'] } };
    const before = { ...config.ui(initial), [field]: [] };
    const agent = { ...before, [field]: ['a'] };
    const person = { ...before, [field]: ['a', 'b'] };
    let state = observeStep(emptyUndo(), { index: 0, origin: 'agent', tag: 'AgentOpen', before, after: agent, effects: [] });
    state = observeStep(state, { index: 1, origin: 'person', tag: 'PersonOpen', before: agent, after: person, effects: [] });
    const result = undoAgent(config, { ...startHost(config, initial), undo: state }, model);
    {
      const actual = result.restore;

      expect(actual).toHaveProperty('_tag', 'RestoredUi');
      expect(actual).toMatchObject({ patch: { [field]: ['b'] } });
    }
  }

  expect(config.sets).toEqual(new Set(['expanded', 'tagsExpanded', 'agentExpanded']));
});
