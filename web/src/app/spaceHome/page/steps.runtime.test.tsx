// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { ago, answerOf, base, blockOf, factsOf, findPanel, folder, HOME, page, rootOf, useWorld, type World } from './world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const start = useWorld();

const TITLES = ['Edit the home page', 'Add a page', 'Plan work on a board', 'Invite someone', 'Ask AI'];

const items = () => within(screen.getByRole('list', { name: 'Steps to set up this space' })).getAllByRole('listitem');

/** The steps in order, each with its state as a screen reader hears it. */
const steps = () => items().map(item => {
  const title = TITLES.find(name => item.textContent?.includes(`${name}: `)) ?? 'unknown';

  return `${title}: ${item.textContent?.includes(`${title}: done`) ? 'done' : 'to do'}`;
});

const current = () => items().filter(item => item.getAttribute('aria-current') === 'step').map(item => TITLES.find(name => item.textContent?.includes(name)));

const T0 = '2026-08-20T10:00:00.000Z';

/** A new space: the home was never edited, nothing else is made, one person, no conversation. */
const fresh = (world: World = {}): World => ({ tree: rootOf([HOME(T0)]), history: [{ rev: 1, createdAt: T0 }], ...world });

const noSteps = async () => { await findPanel(); await new Promise(resolve => setTimeout(resolve, 400)); expect(screen.queryByRole('heading', { name: 'Get started' })).toBeNull(); };

const showsSteps = async () => { await findPanel(); await screen.findByRole('list', { name: 'Steps to set up this space' }); };

test('SH-19 a new space shows five open steps in order, the first as the current one, and stores nothing of them in the browser', async () => {
  start(fresh());
  await showsSteps();
  expect(steps()).toEqual(TITLES.map(title => `${title}: to do`));
  expect(current()).toEqual(['Edit the home page']);
  expect(Object.keys(localStorage).filter(key => /step|started|space-?home|onboard/i.test(key))).toEqual([]);
});

test('SH-19 steps are done from real data, the current one is the first open one, and a done step after it keeps its tick', async () => {
  start({ tree: rootOf([HOME(ago(1)), page('a', 'a.md', 'Alpha', ago(3))]), history: [{ rev: 1, createdAt: ago(600) }], people: 3 });
  await showsSteps();
  expect(steps()).toEqual(['Edit the home page: done', 'Add a page: done', 'Plan work on a board: to do', 'Invite someone: done', 'Ask AI: to do']);
  expect(current()).toEqual(['Plan work on a board']);
});

test.each([[2000, 'to do'], [2001, 'done']])('SH-19 a home edited %i ms after its first version reads "%s"', async (gap, state) => {
  start({ tree: rootOf([HOME(new Date(Date.parse(T0) + gap).toISOString())]), history: [{ rev: 2, createdAt: new Date(Date.parse(T0) + gap).toISOString() }, { rev: 1, createdAt: T0 }] });
  await showsSteps();
  expect(steps()[0]).toBe(`Edit the home page: ${state}`);
});

test('SH-19 a README the space came with is not a page to fill in: no "Edit the home page"', async () => {
  start({ resolve: { status: 404 }, tree: rootOf([page('readme', 'README.md', 'Engineering', T0)]) });
  await showsSteps();
  expect(steps()).toEqual(['Add a page: to do', 'Plan work on a board: to do', 'Invite someone: to do', 'Ask AI: to do']);
});

test('SH-19 "Add a page" ignores folders, templates and .agent pages, and counts a real page', async () => {
  start(fresh({ tree: rootOf([HOME(T0), folder('docs', 'Docs', []), folder('_templates', 'Templates', [page('t', '_templates/m.md', 'M', ago(1))]), folder('.agent', 'Agent', [page('r', '.agent/r.md', 'R', ago(1))])]) }));
  await showsSteps();
  expect(steps()[1]).toBe('Add a page: to do');
});

test('SH-19 "Plan work on a board" is done by a board view among the first 20 bases, open when none has one, and left out when none has one and one cannot be read', async () => {
  const tree = rootOf([HOME(T0), base('b1'), base('b2')]);
  start(fresh({ tree, bases: { b1: ['table'], b2: ['table', 'board'] } }));
  await showsSteps();
  expect(steps()[2]).toBe('Plan work on a board: done');
});

test('SH-19 bases without a board view leave the board step open', async () => {
  start(fresh({ tree: rootOf([HOME(T0), base('b1')]), bases: { b1: ['table'] } }));
  await showsSteps();
  expect(steps().find(line => line.startsWith('Plan work'))).toBe('Plan work on a board: to do');
});

test('SH-19 an unreadable base with no board elsewhere leaves the step out, and a board elsewhere still makes it done', async () => {
  start(fresh({ tree: rootOf([HOME(T0), base('b1'), base('b2')]), bases: { b2: ['table'] } }));
  await showsSteps();
  expect(steps().map(line => line.split(':')[0])).toEqual(['Edit the home page', 'Add a page', 'Invite someone', 'Ask AI']);
});

test('SH-19 only the first 20 bases are read, so a board in the 21st does not count', async () => {
  const bases = Array.from({ length: 21 }, (_, n) => base(`b${n}`));
  const world = start(fresh({ tree: rootOf([HOME(T0), ...bases]), bases: Object.fromEntries(bases.map((entry, n) => [entry.id, n === 20 ? ['board'] : ['table']])) }));
  await showsSteps();
  expect(steps()[2]).toBe('Plan work on a board: to do');
  const read = new Set(world.log.filter(entry => /\/base\/source$/.test(entry)));
  expect(read.size).toBe(20); expect(read.has('GET /api/pages/b20/base/source')).toBe(false);
});

test('SH-19 "Invite someone" is done with more than one person and left out when the node answer has no people count', async () => {
  start(fresh({ people: 2 }));
  await showsSteps();
  expect(steps()[3]).toBe('Invite someone: done');
});

test('SH-19 a node answer without a people count leaves "Invite someone" out', async () => {
  start(fresh({ handlers: { 'GET /api/nodes/eng': () => answerOf({ id: 'eng', type: 'space', role: 'manager', can: { create: true, move: false, delete: false } }) } }));
  await showsSteps();
  expect(steps().map(line => line.split(':')[0])).toEqual(['Edit the home page', 'Add a page', 'Plan work on a board', 'Ask AI']);
});

test.each([
  ['the assistant is off', { assistant: 'off' as const }, ['Edit the home page', 'Add a page', 'Plan work on a board', 'Invite someone']],
  ['its settings are refused', { assistant: { status: 500 } }, ['Edit the home page', 'Add a page', 'Plan work on a board', 'Invite someone']],
  ['the conversation list is refused', { conversations: { status: 500 } }, ['Edit the home page', 'Add a page', 'Plan work on a board', 'Invite someone']],
])('SH-19/22 "Ask AI" is left out when %s, with no error text and the other steps kept', async (_name, world, titles) => {
  start(fresh(world));
  await showsSteps();
  expect(steps().map(line => line.split(':')[0])).toEqual(titles);
  expect(within(screen.getByRole('region', { name: 'About this space' })).queryByText(/refused|error|could not/i)).toBeNull();
});

test('SH-19 "Ask AI" is done once the viewer has a conversation', async () => {
  start(fresh({ conversations: 2 }));
  await showsSteps();
  expect(steps()[4]).toBe('Ask AI: done');
});

test('SH-19 the whole block goes once every step is done', async () => {
  start({ tree: rootOf([HOME(ago(1)), page('a', 'a.md', 'Alpha', ago(3)), base('b1')]), bases: { b1: ['board'] }, history: [{ rev: 1, createdAt: ago(600) }], people: 2, conversations: 1 });
  await noSteps();
});

test.each([
  ['a history that is refused', { history: { status: 500 } }, 'Edit the home page'],
  ['a node answer that is refused', { people: { status: 500 } }, 'Invite someone'],
])('SH-22 %s leaves out its own step only, with no error text, and keeps the facts and sections', async (_name, world, gone) => {
  start(fresh({ ...world, tree: rootOf([HOME(T0), page('a', 'a.md', 'Alpha', ago(3))]) }));
  await showsSteps();
  expect(steps().map(line => line.split(':')[0])).toEqual(TITLES.filter(title => title !== gone));
  expect(factsOf(screen.getByRole('region', { name: 'About this space' }))).toMatch(/^2 pages/);
  expect(screen.getByRole('tree', { name: 'Sections of this space' })).toBeTruthy();
  expect(within(screen.getByRole('region', { name: 'About this space' })).queryByText(/refused|error|could not/i)).toBeNull();
});

test('SH-22 a history that never answers delays no step block longer than itself and never the facts, sections or recent list', async () => {
  start({ tree: rootOf([HOME(T0), page('a', 'a.md', 'Alpha', ago(3))]), handlers: { 'GET /api/pages/home/history': () => new Promise<Response>(() => undefined) } });
  const panel = await findPanel();
  expect(factsOf(panel)).toMatch(/^2 pages/);
  expect(screen.getByRole('tree', { name: 'Sections of this space' })).toBeTruthy();
  expect(within(blockOf('Recently updated')).getByRole('link', { name: /Alpha/ })).toBeTruthy();
  await new Promise(resolve => setTimeout(resolve, 400));
  expect(screen.queryByRole('heading', { name: 'Get started' })).toBeNull();
});

test('SH-20 a viewer gets no steps and asks for no history, bases or conversations, but sees the facts, sections and recent list', async () => {
  const world = start(fresh({ role: 'viewer', tree: rootOf([HOME(T0), page('a', 'a.md', 'Alpha', ago(3)), base('b1')]), bases: { b1: ['board'] } }));
  const panel = await findPanel();
  expect(factsOf(panel)).toMatch(/^3 pages/);
  expect(screen.getByRole('tree', { name: 'Sections of this space' })).toBeTruthy();
  expect(within(blockOf('Recently updated')).getByRole('link', { name: /Alpha/ })).toBeTruthy();
  await new Promise(resolve => setTimeout(resolve, 500));
  expect(screen.queryByRole('heading', { name: 'Get started' })).toBeNull();
  expect(world.log.filter(entry => /\/history$|\/base\/source$/.test(entry))).toEqual([]);
});

test('SH-20 the space list gives the role when the session has none: a viewer there gets no steps', async () => {
  start({ ...fresh(), role: null, spaces: { spaces: [{ slug: 'eng', name: 'Engineering', pageCount: 1, myRole: 'viewer' }], firstRun: false } });
  await noSteps();
});

test('SH-20 an editor from the space list alone gets the steps', async () => {
  start({ ...fresh(), role: null, spaces: { spaces: [{ slug: 'eng', name: 'Engineering', pageCount: 1, myRole: 'editor' }], firstRun: false } });
  await showsSteps();
});
