import { Predicate } from 'effect';
import { canEditContent } from '../../auth/roles';
import { homeEdited } from './data';
import { type Facts, type Model, type Overview } from './model';

export type StepId = 'editHome' | 'addPage' | 'planBoard' | 'invite' | 'askAi';

export type Step = Readonly<{ id: StepId; done: boolean }>;

/** How many of the space's bases are read to find a board view; a space with more bases may show the step as open. */
export const BASES_READ = 20;

const LOADING = { _tag: 'Loading' } as const;

export const canEditOf = (model: Pick<Model, 'role' | 'info'>): boolean => canEditContent(model.role ?? model.info?.role ?? undefined);

/** Only the template `index.md` is a page to fill in; a README the space came with is not. */
export const indexHomeOf = (overview: Overview, pageId: string | null): NonNullable<Overview['index']> | null =>
  pageId !== null && overview.index !== null && overview.index.id === pageId ? overview.index : null;

/**
 * The "Get started" steps this viewer sees: none until all the data they need is in, each with its done state from real
 * data. A step whose data this viewer cannot read is left out, never shown as open.
 *  - A viewer gets no steps: they are things only an editor can do.
 *  - "Plan work on a board" is done once a base of the space has a board view. It is left out when no base shows one and
 *    one could not be read.
 *  - "Invite someone" needs the people count, which the node answer gives to those who may share the space.
 *  - "Ask AI" shows where the assistant is enabled for the space, and is done once this viewer has a conversation.
 */
export const stepsOf = (input: { canEdit: boolean; overview: Overview; pageId: string | null; facts: Facts }): Step[] => {
  const { canEdit, overview, pageId, facts } = input;

  if (!canEdit) return [];
  const home = indexHomeOf(overview, pageId);
  const bases = overview.baseIds.slice(0, BASES_READ).map(id => facts.bases[id] ?? LOADING);
  const assistant = Predicate.isTagged(facts.assistant, 'Ready') && facts.assistant.value;

  if ((home !== null && Predicate.isTagged(facts.history, 'Loading')) || bases.some(base => Predicate.isTagged(base, 'Loading')) ||
      Predicate.isTagged(facts.people, 'Loading') || Predicate.isTagged(facts.assistant, 'Loading') || (assistant && Predicate.isTagged(facts.conversations, 'Loading'))) return [];
  const steps: Step[] = [];
  const firstVersion = Predicate.isTagged(facts.history, 'Ready') ? facts.history.value : null;

  if (home !== null && firstVersion !== null) steps.push({ id: 'editHome', done: homeEdited(home.updatedAt, firstVersion) });
  steps.push({ id: 'addPage', done: overview.hasOtherPage });
  const hasBoard = bases.some(base => Predicate.isTagged(base, 'Ready') && base.value);

  if (hasBoard || !bases.some(base => Predicate.isTagged(base, 'Failed'))) steps.push({ id: 'planBoard', done: hasBoard });

  if (Predicate.isTagged(facts.people, 'Ready') && facts.people.value !== null) steps.push({ id: 'invite', done: facts.people.value > 1 });

  if (assistant && Predicate.isTagged(facts.conversations, 'Ready')) steps.push({ id: 'askAi', done: facts.conversations.value > 0 });

  return steps;
};

/** The block shows while a step is open; once every step is done it goes. */
export const showSteps = (steps: ReadonlyArray<Step>): boolean => steps.length > 0 && steps.some(step => !step.done);
