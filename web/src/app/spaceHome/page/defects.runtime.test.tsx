// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installDialogShim } from '../../folder/page/runtime.steps';
import { findPanel, useWorld } from './world.steps';

// Each test here is red on the current code and names the contract line it breaks. Do not weaken them to pass.
vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const start = useWorld();

test('SH-14 the tree is asked once when the space home opens, as on any other page of the space', async () => {
  const world = start({});
  await findPanel(); await new Promise(resolve => setTimeout(resolve, 500));
  expect(world.count('GET /api/spaces/eng/tree')).toBe(1);
});

test('SH-21 "Plan work on a board" stacks no second modal on an open dialog', async () => {
  installDialogShim();
  start({});
  const panel = await findPanel();
  await userEvent.click(await within(panel).findByRole('button', { name: 'Access' }));
  await screen.findByRole('dialog');
  // The open modal hides the page from assistive tech and pointers; a stray activation must still stack nothing.
  fireEvent.click(screen.getByRole('button', { name: 'Plan work on a board', hidden: true }));
  await new Promise(resolve => setTimeout(resolve, 500));
  expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
});
