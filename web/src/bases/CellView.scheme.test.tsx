// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CellView } from './CellView';

afterEach(cleanup);

const link = (url: string) => render(<CellView cell={{ t: 'link', v: 'label', url } as never} pageHref={(() => '') as never} />);

describe('a base link cell', () => {
  it('shows a javascript:// address with no link', () => { link('javascript://x%0aalert(1)'); expect(screen.queryByRole('link')).toBeNull(); });
  it('opens an https address', () => { link('https://example.com'); expect(screen.getByRole('link')).toBeTruthy(); });
});
