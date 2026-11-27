import { type Update } from 'foldkit';
import { type SessionApi } from '../api/session';
import { ReadSession, ReleaseSession, RetryPrevious, SignOut, type SessionRetirement } from './command';
import { Message } from './message';
import { type Model } from './model';

type Result = Update.Return<Model, Message, SessionApi | SessionRetirement>;

const read = (model: Model): Result => {
  const sequence = model.sequence + 1;

  const phase = model.phase._tag === 'Authenticated' || model.phase._tag === 'Guest' || model.phase._tag === 'AwaitingPrevious'
    ? model.phase : { _tag: 'Checking' as const };

  return { model: { ...model, sequence, pending: true, phase }, commands: [ReadSession({ sequence })] };
};

const retire = (model: Model, reason: 'Unauthorized' | 'Logout' | 'IdentityChanged' | 'ReadFailed' | 'BranchChanged'): Result => {
  const generation = model.generation;

  return {
    model: { ...model, sequence: model.sequence + 1, pending: false,
      phase: { _tag: 'Retiring', generation, reason, released: false, failed: false, recovery: 'retry' } },
    commands: [ReleaseSession({ generation })],
  };
};

export const init = (awaitPrevious: boolean): Result => read({ generation: 0, sequence: 0, pending: false,
  phase: awaitPrevious ? { _tag: 'AwaitingPrevious' } : { _tag: 'Checking' } });

export const update = (model: Model, message: Message): Result => {
  switch (message._tag) {
    case 'Refresh':
      return ['Retiring', 'AwaitingPrevious', 'PreviousReleaseFailed', 'RetryingPrevious'].includes(model.phase._tag) ||
        message.generation !== model.generation ? { model } : read(model);
    case 'Unauthorized':
    case 'Logout':
      return model.phase._tag === 'Authenticated' && message.generation === model.generation
        ? retire(model, message._tag) : { model };
    case 'LeavePrivate':
      return model.phase._tag === 'Authenticated' && message.generation === model.generation
        ? retire(model, 'BranchChanged') : { model };
    case 'UserConfirmed':
      return model.phase._tag === 'Authenticated' && message.generation === model.generation &&
        message.user.id === model.phase.state.user.id
        ? read({ ...model, phase: { ...model.phase, state: { ...model.phase.state, user: message.user } } })
        : { model };
    case 'Read': {
      if (!model.pending || message.sequence !== model.sequence || model.phase._tag === 'Retiring') return { model };
      const state = message.state;

      if (model.phase._tag === 'Authenticated') {
        if (!state.user || state.user.id !== model.phase.state.user.id) return retire(model, 'IdentityChanged');

        return { model: { ...model, pending: false, phase: { _tag: 'Authenticated', state: { ...state, user: state.user } } } };
      }

      if (state.user) return { model: { ...model, generation: model.generation + 1, pending: false,
        phase: { _tag: 'Authenticated', state: { ...state, user: state.user } } } };

      return { model: { ...model, generation: model.phase._tag === 'Guest' ? model.generation : model.generation + 1, pending: false,
        phase: { _tag: 'Guest', state: { ...state, user: null } } } };
    }

    case 'ReadFailed':
      if (!model.pending || message.sequence !== model.sequence || model.phase._tag === 'Retiring') return { model };

      return model.phase._tag === 'Authenticated' ? retire(model, 'ReadFailed')
        : { model: { ...model, pending: false, phase: { _tag: 'Failed' } } };
    case 'PreviousReleaseFailed':
      return model.pending && message.sequence === model.sequence && model.phase._tag !== 'Retiring'
        ? { model: { ...model, pending: false, phase: { _tag: 'PreviousReleaseFailed', recovery: message.recovery } } } : { model };
    case 'RetryPreviousRelease': {
      if (model.phase._tag !== 'PreviousReleaseFailed' || model.phase.recovery === 'reload') return { model };
      const sequence = model.sequence + 1;

      return { model: { ...model, sequence, pending: true, phase: { _tag: 'RetryingPrevious' } }, commands: [RetryPrevious({ sequence })] };
    }

    case 'PreviousReleased':
      return model.phase._tag === 'RetryingPrevious' && model.pending && message.sequence === model.sequence
        ? read({ ...model, pending: false, phase: { _tag: 'Checking' } }) : { model };
    case 'ReloadBlocked':
      if (message.generation !== model.generation) return { model };

      if (model.phase._tag === 'PreviousReleaseFailed' && model.phase.recovery === 'reload')
        return { model: { ...model, phase: { ...model.phase, recovery: message.recovery } } };

      if (model.phase._tag === 'Retiring' && model.phase.failed && model.phase.recovery === 'reload')
        return { model: { ...model, phase: { ...model.phase, recovery: message.recovery } } };

      return { model };
    case 'Released': {
      const phase = model.phase;

      if (phase._tag !== 'Retiring' || phase.generation !== message.generation || phase.released) return { model };

      if (phase.reason === 'Logout') return { model: { ...model, phase: { ...phase, released: true } },
        commands: [SignOut({ generation: phase.generation })] };

      if (phase.reason === 'ReadFailed') return { model: { ...model, phase: { _tag: 'Failed' } } };

      return read({ ...model, phase: { _tag: 'Checking' } });
    }

    case 'ReleaseFailed':
      return model.phase._tag === 'Retiring' && !model.phase.released && model.phase.generation === message.generation
        ? { model: { ...model, phase: { ...model.phase, failed: true, recovery: message.recovery } } } : { model };
    case 'RetryRelease':
      return model.phase._tag === 'Retiring' && !model.phase.released && model.phase.failed && model.phase.recovery !== 'reload' && model.phase.generation === message.generation
        ? { model: { ...model, phase: { ...model.phase, failed: false } }, commands: [ReleaseSession({ generation: message.generation })] } : { model };
    case 'DiscardRelease':
      return model.phase._tag === 'Retiring' && !model.phase.released && model.phase.failed && model.phase.recovery === 'volatile' && model.phase.generation === message.generation
        ? { model: { ...model, phase: { ...model.phase, reason: 'Logout', failed: false } }, commands: [ReleaseSession({ generation: message.generation })] } : { model };
    case 'SignOutSettled':
      return model.phase._tag === 'Retiring' && model.phase.reason === 'Logout' && model.phase.released &&
        model.phase.generation === message.generation ? read({ ...model, phase: { _tag: 'Checking' } }) : { model };
    case 'Observed': return { model };
  }
};
