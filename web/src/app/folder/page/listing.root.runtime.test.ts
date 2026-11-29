// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import i18next from 'i18next';
import { client, docs, node } from './acceptance.steps';
import { json, serve, startFolder } from './runtime.steps';

const handles: ReturnType<typeof startFolder>[] = [];

beforeEach(async () => { await i18next.changeLanguage('en'); });

afterEach(() => { for (const handle of handles.splice(0)) handle.dispose(); vi.unstubAllGlobals(); });

const labels = () => screen.getAllByRole('listitem').map(item => item.textContent);

test('FV-10 the root listing at the empty path does not show the root _templates folder', async () => {
  const root = node({ id: 'dir:', path: '', kind: 'folder', title: 'Eng', children: [node({ id: 'dir:_templates', path: '_templates', kind: 'folder', title: '_templates' }), docs] });
  serve({ 'GET /api/spaces/eng/tree': () => json({ tree: [root] }) });
  handles.push(startFolder(client(), { space: 'eng', path: '' }));
  await screen.findByRole('heading', { level: 1, name: 'Eng' });
  expect(labels()).toEqual(['Documentation']);
});
