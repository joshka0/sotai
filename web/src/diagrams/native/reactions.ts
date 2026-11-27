import i18next from 'i18next';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { bundlesFrom } from '../../i18n/bundles';
import type { FitViewport } from '../boardFit';
import { boardLinkAnchor } from '../boardLinkAnchor';
import { readBoardPeers } from '../boardPresence';
import type { BoardCollabSession } from '../boardRoom';
import { REACTION_EMOJIS, elementSceneBounds, elementVisualOutset, indexReactions, isReactable, reactionChipsTop, reactionLabelKey } from '../reactionsModel';
import type { Model } from './model';

const bundles = bundlesFrom(import.meta.glob('../i18n/*.json', { eager: true, import: 'default' }));

let registered = false;

function registerTranslations() {
  if (registered || !i18next.isInitialized) return;

  for (const [language, bundle] of Object.entries(bundles)) {
    if (!i18next.hasResourceBundle(language, 'diagrams')) i18next.addResourceBundle(language, 'diagrams', bundle);
  }

  registered = true;
}

type Chip = { node: HTMLButtonElement | HTMLSpanElement; editable: boolean };

type Row = { node: HTMLDivElement; chips: Map<string, Chip> };

export function createBoardReactions(
  canvas: HTMLCanvasElement,
  options: {
    schedule: () => void;
    toggle: (id: string, emoji: string) => boolean;
  },
) {
  const doc = canvas.ownerDocument;
  const root = doc.createElement('div');
  root.dataset.boardReactionsLayer = '';
  root.className = 'pointer-events-none fixed z-[3] overflow-hidden';
  root.hidden = true;
  canvas.parentElement?.append(root);
  const rows = new Map<string, Row>();
  let add: HTMLButtonElement | null = null;
  let picker: { id: string; node: HTMLDivElement } | null = null;
  let closed = false;
  const text = (key: string) => String(i18next.t(`board.reactions.${key}`, { ns: 'diagrams' }));

  const label = (emoji: string) => {
    const key = reactionLabelKey(emoji);

    return key ? text(`labels.${key}`) : '';
  };

  const closePicker = () => {
    picker?.node.remove();
    picker = null;
    add?.setAttribute('aria-expanded', 'false');
  };

  const clear = () => {
    closePicker();
    root.replaceChildren();
    rows.clear();
    add = null;
    root.hidden = true;
  };

  const onOutside = (event: PointerEvent) => {
    if (picker && !event.composedPath().includes(picker.node) && (!add || !event.composedPath().includes(add))) closePicker();
  };

  const onKey = (event: KeyboardEvent) => {
    if (picker && event.key === 'Escape') {
      closePicker();
      add?.focus({ preventScroll: true });
      event.preventDefault();
    }
  };

  const schedule = () => options.schedule();
  doc.addEventListener('pointerdown', onOutside, true);
  doc.addEventListener('keydown', onKey);
  doc.defaultView?.addEventListener('scroll', schedule, true);
  doc.defaultView?.addEventListener('resize', schedule);
  i18next.on('languageChanged', schedule);
  i18next.on('initialized', schedule);

  const render = (
    elements: readonly ExcalidrawElement[],
    viewport: FitViewport,
    room: BoardCollabSession,
    model: Model | null,
    editable: boolean,
    live: boolean,
  ) => {
    if (closed || !live || !model || model.status !== 'ready' || !i18next.isInitialized) {
      clear();

      return;
    }

    registerTranslations();
    const rect = canvas.getBoundingClientRect();

    if (rect.width <= 0 || rect.height <= 0) {
      clear();

      return;
    }

    Object.assign(root.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    root.hidden = false;
    const userId = room.user.id ?? `guest:${room.user.name}`;

    const names = new Map(
      readBoardPeers(room.awareness)
        .filter((peer) => peer.user.id)
        .map((peer) => [peer.user.id, peer.user.name]),
    );

    const reactionIndex = indexReactions(room.reactions);
    const byId = new Map(elements.map((element) => [element.id, element]));
    const selected = model.selected ? byId.get(model.selected) : undefined;
    const target = editable && model.tool === 'select' && !model.gesture && !model.textJob && selected && isReactable(selected) ? selected : null;

    const restoreFocus = (node: HTMLElement | null) => {
      if (node?.contains(doc.activeElement) && canvas.isConnected) canvas.focus({ preventScroll: true });
    };

    const removeAdd = () => {
      restoreFocus(picker?.node ?? null);
      restoreFocus(add);
      closePicker();
      add?.remove();
      add = null;
    };

    if (picker && picker.id !== target?.id) {
      restoreFocus(picker.node);
      closePicker();
    }

    const point = (x: number, y: number) => ({ x: (x + viewport.scrollX) * viewport.zoom, y: (y + viewport.scrollY) * viewport.zoom });

    const anchorFor = (element: ExcalidrawElement, corner: 'bottom-left' | 'bottom-right') => {
      try {
        const anchor = boardLinkAnchor(element, byId, viewport, rect, corner);

        return anchor ? point(anchor.x, anchor.y) : null;
      } catch {
        return null;
      }
    };

    const inside = (value: number, size: number, available: number) => Math.max(0, Math.min(value, available - size));
    const wanted = new Set<string>();
    const placements: { node: HTMLDivElement; x: number; y: number }[] = [];

    for (const element of elements) {
      const reactions = reactionIndex.get(element.id);

      if (!reactions?.size || !isReactable(element)) continue;
      const bounds = elementSceneBounds(element);
      const left = anchorFor(element, 'bottom-left');

      if (!left) continue;
      const right = point(bounds.right, bounds.bottom);
      wanted.add(element.id);
      let row = rows.get(element.id);

      if (!row) {
        const node = doc.createElement('div');
        node.dataset.boardReactions = '';
        node.className = 'pointer-events-auto absolute flex max-w-[60vw] flex-wrap gap-1';
        root.append(node);
        row = { node, chips: new Map() };
        rows.set(element.id, row);
      }

      const availableWidth = target?.id === element.id ? Math.max(right.x - left.x + 8, 64) : (doc.defaultView?.innerWidth ?? rect.width) * 0.6;
      row.node.style.maxWidth = `${Math.min(rect.width, availableWidth)}px`;
      row.node.style.maxHeight = `${rect.height}px`;
      row.node.style.overflowY = 'auto';

      for (const [emoji, chip] of row.chips) {
        if (!reactions.has(emoji) || chip.editable !== editable) {
          restoreFocus(chip.node);
          chip.node.remove();
          row.chips.delete(emoji);
        }
      }

      let position = 0;

      for (const [emoji, ids] of reactions) {
        let chip = row.chips.get(emoji);

        if (!chip) {
          const node = editable ? doc.createElement('button') : doc.createElement('span');

          if (node instanceof HTMLButtonElement) {
            node.type = 'button';
            node.addEventListener('click', () => options.toggle(element.id, emoji));
          }

          node.dataset.reactionChip = emoji;
          chip = { node, editable };
          row.chips.set(emoji, chip);
        }

        const mine = ids.includes(userId);
        const emojiLabel = label(emoji);
        const known = ids.map((id) => (id === userId ? text('you') : names.get(id))).filter((name): name is string => !!name);
        const unknown = ids.length - known.length;
        const people = `${known.join(', ')}${unknown ? `${known.length ? ' ' : ''}+${unknown}` : ''}`;
        chip.node.title = [emojiLabel, people].filter(Boolean).join(' — ');
        chip.node.setAttribute('aria-label', `${emoji} ${emojiLabel ? `${emojiLabel} ` : ''}${ids.length}`);

        if (chip.node instanceof HTMLButtonElement) chip.node.setAttribute('aria-pressed', String(mine));
        chip.node.className = `inline-flex select-none items-center gap-1 rounded-full border px-1.5 py-0.5 text-xs leading-none shadow-sm ${
          mine ? 'border-accent bg-accent-muted text-accent' : 'border-border bg-surface text-foreground'
        }${editable ? ' cursor-pointer hover:brightness-95' : ''}`;
        chip.node.textContent = `${emoji} ${ids.length}`;

        if (row.node.children[position] !== chip.node) row.node.insertBefore(chip.node, row.node.children[position] ?? null);
        position += 1;
      }

      placements.push({ node: row.node, x: left.x, y: reactionChipsTop(left.y, elementVisualOutset(element), viewport.zoom, model.selected === element.id) });
    }

    for (const [id, row] of rows)
      if (!wanted.has(id)) {
        restoreFocus(row.node);
        row.node.remove();
        rows.delete(id);
      }

    const measured = placements.map((placement) => ({ ...placement, rect: placement.node.getBoundingClientRect() }));

    for (const placement of measured) {
      placement.node.style.left = `${inside(placement.x, placement.rect.width, rect.width)}px`;
      placement.node.style.top = `${inside(placement.y, placement.rect.height, rect.height)}px`;
    }

    if (!target) {
      removeAdd();

      return;
    }

    const anchor = anchorFor(target, 'bottom-right');

    if (!anchor) {
      removeAdd();

      return;
    }

    if (!add) {
      add = doc.createElement('button');
      add.type = 'button';
      add.dataset.boardReactions = '';
      add.dataset.reactionAdd = '';
      add.textContent = '+';
      add.className =
        'pointer-events-auto absolute flex h-[22px] w-[22px] items-center justify-center rounded-full border border-focus bg-surface text-muted shadow-sm hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus';
      add.addEventListener('click', () => {
        if (picker) {
          closePicker();

          return;
        }

        const current = add?.dataset.target;

        if (!current) return;
        const node = doc.createElement('div');
        node.dataset.boardReactionsPopup = '';
        node.setAttribute('role', 'menu');
        node.className = 'pointer-events-auto absolute grid grid-cols-6 gap-0.5 rounded-lg border border-border bg-surface p-1 shadow-lg';
        picker = { id: current, node };

        for (const emoji of REACTION_EMOJIS) {
          const button = doc.createElement('button');
          button.type = 'button';
          button.setAttribute('role', 'menuitem');
          button.dataset.reactionPick = emoji;
          button.className = 'flex h-7 w-7 items-center justify-center rounded text-base hover:bg-surface-muted';
          button.textContent = emoji;
          button.addEventListener('click', () => {
            options.toggle(current, emoji);
            closePicker();
          });
          node.append(button);
        }

        root.append(node);
        add?.setAttribute('aria-expanded', 'true');
        options.schedule();
      });
      root.append(add);
    }

    add.dataset.target = target.id;
    add.setAttribute('aria-label', text('add'));
    add.title = text('add');
    add.setAttribute('aria-haspopup', 'menu');
    add.setAttribute('aria-expanded', String(!!picker));
    const addX = inside(anchor.x + 15, 22, rect.width);
    const addY = inside(anchor.y + 15, 22, rect.height);
    add.style.left = `${addX}px`;
    add.style.top = `${addY}px`;

    if (picker) {
      picker.node.setAttribute('aria-label', text('pick'));
      const columns = Math.max(1, Math.min(6, Math.floor((rect.width - 10) / 30)));
      picker.node.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
      picker.node.style.maxWidth = `${rect.width}px`;
      picker.node.style.maxHeight = `${rect.height}px`;
      picker.node.style.overflow = 'auto';
      const pickerRect = picker.node.getBoundingClientRect();
      picker.node.style.left = `${inside(addX, pickerRect.width, rect.width)}px`;
      picker.node.style.top = `${inside(addY + 25, pickerRect.height, rect.height)}px`;

      for (const child of picker.node.children) {
        if (!(child instanceof HTMLButtonElement)) continue;
        const emoji = child.dataset.reactionPick ?? '';
        const emojiLabel = label(emoji);
        child.setAttribute('aria-label', `${emoji} ${emojiLabel}`);
        child.title = emojiLabel;
        child.classList.toggle('bg-accent-muted', reactionIndex.get(target.id)?.get(emoji)?.includes(userId) ?? false);
      }
    }
  };

  return {
    render,
    withdraw: clear,
    closePicker,
    close() {
      if (closed) return;
      closed = true;
      clear();
      doc.removeEventListener('pointerdown', onOutside, true);
      doc.removeEventListener('keydown', onKey);
      doc.defaultView?.removeEventListener('scroll', schedule, true);
      doc.defaultView?.removeEventListener('resize', schedule);
      i18next.off('languageChanged', schedule);
      i18next.off('initialized', schedule);
      root.remove();
    },
  };
}
