// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { GraphControls } from './GraphControls';
import { DEFAULT_GRAPH_SETTINGS } from './graphModel';

beforeEach(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

describe('GraphControls filter box', () => {
  it('reports each typed letter as a search patch, and the clear button sends an empty search', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<GraphControls settings={DEFAULT_GRAPH_SETTINGS} onChange={onChange} local={false} onClose={() => {}} />);

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search: words, tag:, kind:, in:, status:' }), 'К');
    expect(onChange).toHaveBeenLastCalledWith({ search: 'К' });

    rerender(<GraphControls settings={{ ...DEFAULT_GRAPH_SETTINGS, search: 'Кейси' }} onChange={onChange} local={false} onClose={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onChange).toHaveBeenLastCalledWith({ search: '' });
  });
});
