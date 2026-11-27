// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { IslandBridge } from '../root/bridge';
import { Message as RootMessage } from '../root/message';
import { update } from '../root/update';
import { shellRoot } from './acceptance.steps';
import { mountResize } from './resize';

function dragFixture(desktop = true) {
  const previousUrl = location.href;
  window.history.replaceState(null, '', '/s/eng/p/current');
  vi.stubGlobal('matchMedia', () => ({ matches: desktop }));
  const bridge = new IslandBridge();
  let current = shellRoot();
  const widths: number[] = [];
  bridge.observe(current);
  const element = document.createElement('div');
  element.setAttribute('aria-valuenow', '280');
  document.body.append(element);
  const prior = { cursor: document.body.style.cursor, select: document.body.style.userSelect };
  document.body.style.cursor = 'crosshair';
  document.body.style.userSelect = 'text';
  bridge.bind((event) => {
    current = update(current, RootMessage.Bridge({ event })).model;
    bridge.observe(current);
    element.setAttribute('aria-valuenow', String(current.shell.width));

    if (event._tag === 'Shell' && event.message._tag === 'SetWidth') widths.push(current.shell.width);
  });
  const release = mountResize(element, bridge, 1, 2);

  const pointer = (type: string, target: EventTarget, x = 100, id = 1, buttons = 1, button = 0) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, buttons, button });
    Object.defineProperty(event, 'pointerId', { value: id });
    target.dispatchEvent(event);

    return event;
  };

  return {
    element,
    bridge,
    widths,
    release,
    pointer,
    state: () => current,
    start: (x = 100, id = 1, button = 0) => pointer('pointerdown', element, x, id, 1, button),
    move: (x: number, id = 1, buttons = 1) => pointer('pointermove', window, x, id, buttons),
    close: () => {
      release();
      bridge.dispose();
      element.remove();
      document.body.style.cursor = prior.cursor;
      document.body.style.userSelect = prior.select;
      vi.unstubAllGlobals();
      window.history.replaceState(null, '', previousUrl);
    },
  };
}

test('S3B-35/36 dragging outside the handle sends live clamped widths until pointer release', () => {
  const fixture = dragFixture();

  try {
    expect(fixture.start().defaultPrevented).toBe(true);
    fixture.move(180);
    expect(fixture.state().shell.width).toBe(360);
    fixture.move(1200);
    expect(fixture.state().shell.width).toBe(520);
    fixture.move(-900);
    expect(fixture.state().shell.width).toBe(220);
    expect(fixture.widths).toEqual([360, 520, 220]);
    fixture.pointer('pointerup', window, -900, 1, 0);
    expect(document.body.style.cursor).toBe('crosshair');
    expect(document.body.style.userSelect).toBe('text');
  } finally {
    fixture.close();
  }
});

for (const end of ['pointerup', 'pointercancel', 'blur', 'resize', 'Escape', 'dispose', 'route exit', 'retirement', 'bridge cancel'] as const) {
  test(`S3B-40/41/42 ${end} clears drag effects and refuses late events`, () => {
    const fixture = dragFixture();

    try {
      fixture.start();
      expect(document.body.style.cursor).toBe('col-resize');
      expect(document.body.style.userSelect).toBe('none');

      if (end === 'pointerup' || end === 'pointercancel') fixture.pointer(end, window, 100, 1, 0);
      else if (end === 'blur' || end === 'resize') window.dispatchEvent(new Event(end));
      else if (end === 'Escape') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      else if (end === 'dispose') fixture.release();
      else if (end === 'route exit') fixture.bridge.prepareNavigation('/trash');
      else if (end === 'retirement') fixture.bridge.withdrawIdentity(1);
      else fixture.bridge.cancelResize();
      expect(document.body.style.cursor).toBe('crosshair');
      expect(document.body.style.userSelect).toBe('text');
      fixture.move(200);
      fixture.pointer('pointerup', window, 200, 1, 0);
      expect(fixture.widths).toEqual([]);
      expect(fixture.state().shell.width).toBe(280);
    } finally {
      fixture.close();
    }
  });
}

test('S3B-40 idle pointer motion installs no active drag behavior', () => {
  const fixture = dragFixture();

  try {
    fixture.move(300);
    expect(fixture.widths).toEqual([]);
    expect(document.body.style.cursor).toBe('crosshair');
  } finally {
    fixture.close();
  }
});

test('S3B-40/42 a second drag replaces the first pointer listeners and reads the current width', () => {
  const fixture = dragFixture();

  try {
    fixture.start();
    fixture.move(140);
    fixture.start(200, 2);
    fixture.move(900, 1);
    fixture.move(216, 2);
    expect(fixture.widths).toEqual([320, 336]);
    fixture.pointer('pointerup', window, 216, 2, 0);
    fixture.move(600, 2);
    expect(fixture.widths).toEqual([320, 336]);
  } finally {
    fixture.close();
  }
});

test('S3B-36 a different pointer cannot move or finish the active drag', () => {
  const fixture = dragFixture();

  try {
    fixture.start();
    fixture.move(200, 2);
    fixture.pointer('pointerup', window, 200, 2, 0);
    expect(document.body.style.cursor).toBe('col-resize');
    fixture.move(132);
    expect(fixture.widths).toEqual([312]);
  } finally {
    fixture.close();
  }
});

test('S3B-41 observing released buttons ends a drag even if pointerup was lost', () => {
  const fixture = dragFixture();

  try {
    fixture.start();
    fixture.move(200, 1, 0);
    fixture.move(250);
    expect(fixture.widths).toEqual([]);
    expect(document.body.style.cursor).toBe('crosshair');
  } finally {
    fixture.close();
  }
});

test.each(['phone', 'non-primary'] as const)('S3B-39 %s input cannot start a desktop resize', (mode) => {
  const fixture = dragFixture(mode !== 'phone');

  try {
    const event = fixture.start(100, 1, mode === 'non-primary' ? 2 : 0);
    fixture.move(200);
    expect(event.defaultPrevented).toBe(false);
    expect(fixture.widths).toEqual([]);
    expect(document.body.style.cursor).toBe('crosshair');
  } finally {
    fixture.close();
  }
});

test('S3B-42 releasing an old resize mount cannot unregister the new mount cancellation', () => {
  const fixture = dragFixture();
  const replacement = document.createElement('div');
  replacement.setAttribute('aria-valuenow', '280');
  document.body.append(replacement);
  const releaseReplacement = mountResize(replacement, fixture.bridge, 1, 2);

  try {
    fixture.release();
    fixture.pointer('pointerdown', replacement);
    expect(document.body.style.cursor).toBe('col-resize');
    fixture.bridge.cancelResize();
    expect(document.body.style.cursor).toBe('crosshair');
    fixture.move(200);
    expect(fixture.widths).toEqual([]);
  } finally {
    releaseReplacement();
    replacement.remove();
    fixture.close();
  }
});
