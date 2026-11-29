// @vitest-environment jsdom
/**
 * Round (page presence) — component coverage for the native Foldkit header's
 * presence indicator. Driven against `PresenceRetarget`, which mounts the real
 * native trigger and panel with plain `PagePresencePerson[]` props (not the
 * live awareness plumbing — that's app/presence.ts's own job and is covered
 * separately by presence.test.ts).
 *
 * The native view updates asynchronously and renders inside a wrapper <div>, so
 * queries are async and "renders nothing" means "no button, no text".
 * `PresenceRetarget` REMOUNTS the surface whenever `people` changes (its effect
 * depends on the array), so `rerender` gives a fresh closed header, not a live
 * update. Live updates (a person leaving while the list is open) are tested by
 * mounting the surface directly and sending `PresenceChanged`, the message the
 * shell receives from awareness.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { reducePagePresence, type PagePresencePerson } from '../presence';
import { headerModel, mountHeaderSurface, PresenceRetarget } from '../fk/shell/retarget.steps';
import { Message as ShellMessage } from '../fk/shell/model';
import '../i18n/register';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

const ME: PagePresencePerson = { key: 'id:me', name: 'Zoe Me', color: '#1971c2', isSelf: true };

const ALICE: PagePresencePerson = { key: 'id:alice', name: 'Alice Anderson', username: 'alice', color: '#2f9e44', isSelf: false };

describe('PresenceRetarget', () => {
  it('renders nothing when only one person is present', async () => {
    const { container } = render(<PresenceRetarget people={[ME]} />);
    expect(container.querySelector('button')).toBeNull();
    expect(container.textContent).toBe('');
    expect(screen.queryByText('Zoe Me')).toBeNull();
  });

  it('shows the initials of two people, and the list opens with both names on hover/focus', async () => {
    render(<PresenceRetarget people={[ME, ALICE]} />);
    const trigger = await screen.findByRole('button');
    expect(trigger.textContent).toBe('ZMAA');

    // Not shown until hovered/focused.
    expect(screen.queryByText('Alice Anderson')).toBeNull();

    fireEvent.mouseEnter(trigger.parentElement!);
    expect(await screen.findByText('Alice Anderson')).toBeTruthy();
    expect(screen.getByText('Zoe Me')).toBeTruthy();
    expect(screen.getByText('@alice')).toBeTruthy();

    // Closing is deliberately delayed: the pointer travelling trigger -> panel
    // leaves the trigger first, and an instant close would make the list
    // unreachable by mouse.
    fireEvent.mouseLeave(trigger.parentElement!);
    await waitFor(() => expect(screen.queryByText('Alice Anderson')).toBeNull());

    // Keyboard focus opens it too, independent of hover.
    fireEvent.focus(trigger);
    expect(await screen.findByText('Alice Anderson')).toBeTruthy();
  });

  it('marks the local person as "you" and gives the trigger a full accessible name', async () => {
    render(<PresenceRetarget people={[ME, ALICE]} />);
    const trigger = await screen.findByRole('button');
    const label = trigger.getAttribute('aria-label') ?? '';
    expect(label).toContain('Zoe Me');
    expect(label).toContain('Alice Anderson');
    expect(label).toContain('you');

    fireEvent.mouseEnter(trigger.parentElement!);
    expect((await screen.findAllByText((text) => text.includes('you'))).length).toBeGreaterThan(0);
  });
});

const BOB: PagePresencePerson = { key: 'id:bob', name: 'Bob Baker', color: '#c2255c', isSelf: false };

const CAROL: PagePresencePerson = { key: 'id:carol', name: 'Carol Chen', username: 'carol', color: '#d9480f', isSelf: false };

const DAN: PagePresencePerson = { key: 'id:dan', name: 'Dan Dietrich', color: '#7048e8', isSelf: false };

/** The faces: the trigger's children that carry a person colour (the "+N" does not). */
const facesOf = (trigger: HTMLElement) =>
  Array.from(trigger.children).filter((el): el is HTMLElement => (el as HTMLElement).style.backgroundColor !== '');

/** How the browser reports a hex colour, so a test can compare without hand-converting. */
const asCssColor = (hex: string) => {
  const probe = document.createElement('span');
  probe.style.backgroundColor = hex;

  return probe.style.backgroundColor;
};

const openList = async (trigger: HTMLElement) => {
  fireEvent.mouseEnter(trigger.parentElement!);

  return screen.findByRole('list');
};

const surfaces: Array<{ dispose: () => void; container: HTMLElement }> = [];

afterEach(() => {
  surfaces.splice(0).forEach(({ dispose, container }) => { dispose(); container.remove(); });
});

/** Mounts the native surface directly, to send it live `PresenceChanged` updates without remounting. */
const mountLive = (people: PagePresencePerson[]) => {
  const container = document.createElement('div');
  document.body.append(container);
  const initial = headerModel();
  const surface = mountHeaderSurface(container, { ...initial, shell: { ...initial.shell, presence: people } }, { presenceOnly: true });
  surfaces.push({ dispose: surface.dispose, container });

  return { send: (next: PagePresencePerson[]) => act(() => { surface.send(ShellMessage.PresenceChanged({ people: next })); }) };
};

describe('PresenceRetarget faces', () => {
  it('F13 shows nothing at all for one person, and still nothing after the others leave', async () => {
    const { container, rerender } = render(<PresenceRetarget people={[ME, ALICE]} />);
    expect(await screen.findByRole('button')).toBeTruthy();
    rerender(<PresenceRetarget people={[ME]} />);
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
    expect(container.querySelector('button')).toBeNull();
    expect(container.textContent).toBe('');
  });

  it('F10 two or three people show only initials, with no "+N"', async () => {
    const { rerender } = render(<PresenceRetarget people={[ME, ALICE]} />);
    expect((await screen.findByRole('button')).textContent).toBe('ZMAA');
    rerender(<PresenceRetarget people={[ME, ALICE, BOB]} />);
    await waitFor(() => expect(screen.getByRole('button').textContent).toBe('ZMAABB'));
    expect(screen.getByRole('button').textContent).not.toContain('+');
  });

  it.each([
    ['F11 four people', [ME, ALICE, BOB, CAROL], 'ZMAABB+1'],
    ['F11 five people', [ME, ALICE, BOB, CAROL, DAN], 'ZMAABB+2'],
  ])('%s show three faces and the right "+N"', async (_label, people, text) => {
    render(<PresenceRetarget people={people} />);
    const trigger = await screen.findByRole('button');
    expect(trigger.textContent).toBe(text);
    expect(facesOf(trigger)).toHaveLength(3);
  });

  it('F12 shows at most three faces for a crowd', async () => {
    const crowd: PagePresencePerson[] = [ME, ALICE, BOB, CAROL, DAN].concat(
      Array.from({ length: 7 }, (_, i) => ({ key: `anon:${i}`, name: `Guest${i} Lynx`, color: '#868e96', isSelf: false })),
    );

    render(<PresenceRetarget people={crowd} />);
    const trigger = await screen.findByRole('button');
    expect(facesOf(trigger)).toHaveLength(3);
    expect(trigger.textContent).toBe('ZMAABB+9');
  });

  it('F15 colours each face with its own person colour', async () => {
    render(<PresenceRetarget people={[ME, ALICE, BOB]} />);
    const faces = facesOf(await screen.findByRole('button'));
    expect(faces.map((f) => f.style.backgroundColor)).toEqual([ME, ALICE, BOB].map((p) => asCssColor(p.color)));
    expect(new Set(faces.map((f) => f.style.backgroundColor)).size).toBe(3);
  });

  it('F16 shows two people with the same initials as two faces', async () => {
    const anna: PagePresencePerson = { key: 'id:anna', name: 'Anna Kay', color: '#1971c2', isSelf: false };
    const alan: PagePresencePerson = { key: 'id:alan', name: 'Alan Kim', color: '#2f9e44', isSelf: false };
    render(<PresenceRetarget people={[ME, anna, alan]} />);
    const faces = facesOf(await screen.findByRole('button'));
    expect(faces.map((f) => f.textContent)).toEqual(['ZM', 'AK', 'AK']);
  });

  it('F01-F09 show the initials of a guest, an @handle and an empty name through the header', async () => {
    const guest: PagePresencePerson = { key: 'anon:1', name: 'Gentle Lynx', color: '#d9480f', isSelf: false };
    const handle: PagePresencePerson = { key: 'id:h', name: '@anna', color: '#2f9e44', isSelf: false };
    const nameless: PagePresencePerson = { key: 'id:n', name: '   ', color: '#7048e8', isSelf: false };
    render(<PresenceRetarget people={[guest, handle, nameless]} />);
    expect(facesOf(await screen.findByRole('button')).map((f) => f.textContent)).toEqual(['GL', 'A', '?']);
  });

  it('F14 orders faces and hover list the same way: you first, then the others by name', async () => {
    // Reduced from raw awareness, so this is the order the real header receives.
    const states = new Map<number, unknown>([
      [1, { user: { id: 'u-carol', name: 'Carol Chen', color: '#d9480f' } }],
      [2, { user: { id: 'u-bob', name: 'Bob Baker', color: '#c2255c' } }],
      [3, { user: { id: 'u-alice', name: 'Alice Anderson', color: '#2f9e44' } }],
    ]);

    const people = reducePagePresence(states, 99, { id: 'u-zoe', name: 'Zoe Me', color: '#1971c2' });
    render(<PresenceRetarget people={people} />);
    const trigger = await screen.findByRole('button');

    expect(facesOf(trigger).map((f) => f.textContent)).toEqual(['ZM', 'AA', 'BB']);

    const items = within(await openList(trigger)).getAllByRole('listitem');
    const names = ['Zoe Me', 'Alice Anderson', 'Bob Baker', 'Carol Chen'];
    expect(items).toHaveLength(4);
    items.forEach((item, i) => expect(item.textContent).toContain(names[i]));
  });

  it('F17 gives the button one accessible name that lists every person, and hides the faces from a screen reader', async () => {
    render(<PresenceRetarget people={[ME, ALICE, BOB, CAROL, DAN]} />);

    const trigger = await screen.findByRole('button', {
      name: '5 people here now: Zoe Me — you, Alice Anderson (@alice), Bob Baker, Carol Chen (@carol), Dan Dietrich',
    });

    expect(trigger.getAttribute('title')).toBe(trigger.getAttribute('aria-label'));
    // Every visible piece inside the button is hidden from assistive tech, so the initials and "+2" are not read.
    expect(trigger.children.length).toBeGreaterThan(0);
    Array.from(trigger.children).forEach((child) => expect(child.getAttribute('aria-hidden')).toBe('true'));
  });

  it('F18 opens the list on hover and on keyboard focus, and lists people past the third', async () => {
    render(<PresenceRetarget people={[ME, ALICE, BOB, CAROL, DAN]} />);
    const trigger = await screen.findByRole('button');
    expect(screen.queryByRole('list')).toBeNull();

    const hoverItems = within(await openList(trigger)).getAllByRole('listitem');
    expect(hoverItems.map((li) => li.textContent)).toEqual([
      'Zoe Me · you',
      'Alice Anderson@alice',
      'Bob Baker',
      'Carol Chen@carol',
      'Dan Dietrich',
    ]);

    // Fresh render, opened by keyboard focus only.
    cleanup();
    render(<PresenceRetarget people={[ME, ALICE, BOB, CAROL, DAN]} />);
    const again = await screen.findByRole('button');
    fireEvent.focus(again);
    expect(within(await screen.findByRole('list')).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText('Dan Dietrich')).toBeTruthy();
  });

  // `rerender` remounts the native surface (see the file header), so these two
  // tests check what a header built for the new list shows. The live path, where
  // the same open header receives the change, is in the next describe.
  it('F19 shows the faces and accessible name of the new list when a person has left', async () => {
    const { rerender } = render(<PresenceRetarget people={[ME, ALICE, BOB, CAROL]} />);
    expect((await screen.findByRole('button')).textContent).toBe('ZMAABB+1');

    rerender(<PresenceRetarget people={[ME, ALICE, BOB]} />);
    await waitFor(() => expect(screen.getByRole('button').textContent).toBe('ZMAABB'));

    rerender(<PresenceRetarget people={[ME, BOB]} />);
    await waitFor(() => expect(screen.getByRole('button').textContent).toBe('ZMBB'));
    const trigger = screen.getByRole('button');
    expect(trigger.getAttribute('aria-label')).toContain('2 people here now');
    expect(trigger.getAttribute('aria-label')).not.toContain('Alice Anderson');

    rerender(<PresenceRetarget people={[ME]} />);
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
  });

  it('F19 lists the new people when the list is opened after a change', async () => {
    const { rerender } = render(<PresenceRetarget people={[ME, ALICE, BOB]} />);
    const list = await openList(await screen.findByRole('button'));
    expect(within(list).getByText('Alice Anderson')).toBeTruthy();

    rerender(<PresenceRetarget people={[ME, BOB, CAROL]} />);
    await waitFor(() => expect(screen.getByRole('button').textContent).toBe('ZMBBCC'));
    const updated = await openList(screen.getByRole('button'));
    expect(within(updated).queryByText('Alice Anderson')).toBeNull();
    expect(within(updated).getByText('Carol Chen')).toBeTruthy();
  });
});

describe('PresenceRetarget live updates (surface kept mounted)', () => {
  it('F19 updates faces, "+N" and accessible name in place when people leave and join', async () => {
    const live = mountLive([ME, ALICE, BOB, CAROL]);
    const trigger = await screen.findByRole('button');
    expect(trigger.textContent).toBe('ZMAABB+1');

    await live.send([ME, ALICE, BOB]);
    await waitFor(() => expect(screen.getByRole('button').textContent).toBe('ZMAABB'));

    await live.send([ME, BOB, DAN]);
    await waitFor(() => expect(screen.getByRole('button').textContent).toBe('ZMBBDD'));
    expect(screen.getByRole('button').getAttribute('aria-label')).not.toContain('Alice Anderson');
    expect(screen.getByRole('button').getAttribute('aria-label')).toContain('Dan Dietrich');
  });

  it('F19 drops a person who leaves from the list that is already open, and shows a person who joins', async () => {
    const live = mountLive([ME, ALICE, BOB]);
    const list = await openList(await screen.findByRole('button'));
    expect(within(list).getByText('Alice Anderson')).toBeTruthy();

    await live.send([ME, BOB, CAROL]);
    await waitFor(() => expect(within(screen.getByRole('list')).queryByText('Alice Anderson')).toBeNull());
    expect(within(screen.getByRole('list')).getByText('Carol Chen')).toBeTruthy();
    expect(screen.getByRole('button').textContent).toBe('ZMBBCC');
  });

  it('F13 and F19 remove the faces and the open list when only you are left', async () => {
    const live = mountLive([ME, ALICE]);
    await openList(await screen.findByRole('button'));

    await live.send([ME]);
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByText('Alice Anderson')).toBeNull();
  });
});
