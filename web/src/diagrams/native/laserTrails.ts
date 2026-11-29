import { LaserPointer } from '@excalidraw/laser-pointer';
import type { FitViewport } from '../boardFit';
import type { BoardPeer } from '../boardPresence';

type Trail = { current: LaserPointer | null; previous: LaserPointer[]; path: SVGPathElement };

const SVG_NS = 'http://www.w3.org/2000/svg';

const MAX_POINTS = 256;

const MAX_TRAILS = 64;

const DECAY_MS = 1_000;

const easeOut = (value: number) => 1 - (1 - value) ** 4;

export function createBoardLaserTrails(canvas: HTMLCanvasElement) {
  const doc = canvas.ownerDocument;
  const view = doc.defaultView;
  const root = doc.createElementNS(SVG_NS, 'svg');
  root.setAttribute('data-board-laser-trails', '');
  root.setAttribute('aria-hidden', 'true');
  root.setAttribute('class', 'pointer-events-none fixed z-[2] overflow-hidden');
  root.style.display = 'none';
  canvas.parentElement?.append(root);
  const peers = new Map<number, Trail>();
  let remotePeers: readonly BoardPeer[] = [];
  let localPeer: BoardPeer | null = null;
  let viewport: FitViewport | null = null;
  let frame: number | null = null;
  let closed = false;
  const now = () => view?.performance.now() ?? performance.now();

  const make = () =>
    new LaserPointer({
      simplify: 0,
      streamline: 0.4,
      sizeMapping: (point) => {
        const age = Math.max(0, Math.min(1, 1 - (now() - point.pressure) / DECAY_MS));
        const length = (50 - Math.min(50, point.totalLength - point.currentIndex)) / 50;

        return Math.min(easeOut(length), easeOut(age));
      },
    });

  const finish = (trail: Trail) => {
    if (!trail.current) return;
    trail.current.close();
    trail.current.options.keepHead = false;
    trail.previous.push(trail.current);

    if (trail.previous.length > MAX_TRAILS) trail.previous.shift();
    trail.current = null;
  };

  const add = (trail: Trail, x: number, y: number) => {
    if (!trail.current) trail.current = make();
    const previous = trail.current.originalPoints.at(-1);

    if (previous && previous[0] === x && previous[1] === y) return;

    if (previous && trail.current.originalPoints.length >= MAX_POINTS) {
      finish(trail);
      trail.current = make();
      trail.current.addPoint(previous);
    }

    trail.current.addPoint([x, y, now()]);
  };

  const schedule = () => {
    if (!closed && view && frame === null) frame = view.requestAnimationFrame(draw);
  };

  const draw = () => {
    frame = null;
    const currentViewport = viewport;

    if (closed || !currentViewport) return;
    let animating = false;

    for (const [id, trail] of peers) {
      const paths: string[] = [];

      const collect = (stroke: LaserPointer) => {
        let outline: ReturnType<LaserPointer['getStrokeOutline']>;

        try {
          outline = stroke.getStrokeOutline(stroke.options.size / currentViewport.zoom);
        } catch {
          if (trail.current === stroke) trail.current = null;

          return false;
        }

        if (outline.length < 4) return false;

        const points = outline.map(([x, y]) => ({
          x: (x + currentViewport.scrollX) * currentViewport.zoom,
          y: (y + currentViewport.scrollY) * currentViewport.zoom,
        }));

        if (points.some((point) => !Number.isFinite(Math.fround(point.x)) || !Number.isFinite(Math.fround(point.y)))) {
          if (trail.current === stroke) trail.current = null;

          return false;
        }

        const point = (value: { x: number; y: number }) => `${value.x.toFixed(2)},${value.y.toFixed(2)}`;
        const midpoint = (a: { x: number; y: number }, b: { x: number; y: number }) => point({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        let path = `M${point(points[0])} Q${point(points[1])} ${midpoint(points[1], points[2])} T`;

        for (let i = 2; i < points.length - 1; i++) path += `${midpoint(points[i], points[i + 1])} `;
        paths.push(`${path}Z`);

        return true;
      };

      trail.previous = trail.previous.filter(collect);
      const currentVisible = trail.current ? collect(trail.current) : false;
      trail.path.setAttribute('d', paths.join(' '));

      if (trail.previous.length || currentVisible) animating = true;
      else if (!trail.current) {
        trail.path.remove();
        peers.delete(id);
      }
    }

    if (animating) schedule();
    else if (!peers.size) root.style.display = 'none';
  };

  const clear = () => {
    if (frame !== null) view?.cancelAnimationFrame(frame);
    frame = null;
    viewport = null;
    remotePeers = [];
    localPeer = null;
    peers.clear();
    root.replaceChildren();
    root.style.display = 'none';
  };

  const render = (next: FitViewport, current: readonly BoardPeer[]) => {
    if (closed || !view) return;

    if (![next.zoom, next.scrollX, next.scrollY].every(Number.isFinite) || next.zoom <= 0) {
      clear();

      return;
    }

    const rect = canvas.getBoundingClientRect();

    if (rect.width <= 0 || rect.height <= 0) {
      clear();

      return;
    }

    viewport = next;
    Object.assign(root.style, { display: 'block', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    root.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);
    const visible = new Set(current.filter((peer) => peer.cursor).map((peer) => peer.clientId));

    for (const [id, trail] of peers)
      if (!visible.has(id)) {
        trail.path.remove();
        peers.delete(id);
      }

    for (const peer of current) {
      const cursor = peer.cursor;

      if (!cursor || !Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) {
        peers.get(peer.clientId)?.path.remove();
        peers.delete(peer.clientId);
        continue;
      }

      let trail = peers.get(peer.clientId);

      if (!trail && cursor.tool === 'laser' && cursor.button === 'down') {
        const path = doc.createElementNS(SVG_NS, 'path');
        root.append(path);
        trail = { current: null, previous: [], path };
        peers.set(peer.clientId, trail);
      }

      if (!trail) continue;
      trail.path.setAttribute('fill', view.CSS?.supports('color', peer.user.color) ? peer.user.color : '#868e96');

      try {
        if (cursor.tool === 'laser' && cursor.button === 'down') add(trail, cursor.x, cursor.y);
        else if (trail.current) {
          if (cursor.tool === 'laser') add(trail, cursor.x, cursor.y);
          finish(trail);
        }
      } catch {
        trail.path.remove();
        peers.delete(peer.clientId);
      }
    }

    if (peers.size) schedule();
    else {
      if (frame !== null) view.cancelAnimationFrame(frame);
      frame = null;
      root.style.display = 'none';
    }
  };

  return {
    render(next: FitViewport, current: readonly BoardPeer[]) {
      remotePeers = current;
      render(next, localPeer ? [...current, localPeer] : current);
    },
    local(peer: BoardPeer | null) {
      localPeer = peer;

      if (viewport) render(viewport, peer ? [...remotePeers, peer] : remotePeers);
    },
    clear,
    close() {
      if (!closed) {
        closed = true;
        clear();
        root.remove();
      }
    },
  };
}
