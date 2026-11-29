// Spike (malleable UI): the agent's staged values in the form they fill. The person keeps or reverts them;
// the import itself still starts only from the dialog's own button.
import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { Message } from './message';
import { type H, type T } from './viewTypes';

export const stageBar = (h: H, t: T, count: number): Html => h.div([
  h.Key('agent-stage'), h.Id('sotai-agent-stage'),
  h.Class('mb-3 flex items-center gap-2 rounded-md border border-accent/40 bg-accent/5 px-3 py-2 text-sm'),
], [
  h.span([h.Class('min-w-0 flex-1')], [t('agentSurface.stage.filled', { count })]),
  button(h, { variant: 'ghost', size: 'sm', onClick: Message.ChoseStage({ keep: false }), attributes: [h.DataAttribute('agent-action', 'revert')] }, [t('agentSurface.stage.revert')]),
  button(h, { variant: 'secondary', size: 'sm', onClick: Message.ChoseStage({ keep: true }), attributes: [h.DataAttribute('agent-action', 'keep')] }, [t('agentSurface.stage.keep')]),
]);
