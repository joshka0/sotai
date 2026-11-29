import { forceLink, forceManyBody, forceX, forceY, type Simulation, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import type { GraphSettings, ViewNode } from './graphModel';

export interface SimNode extends SimulationNodeDatum {
  id: string;
  view: ViewNode;
}

export type SimLink = SimulationLinkDatum<SimNode> & { count: number; tree: boolean };

/** Settings → forces (Obsidian's four sliders). */
export function applyForces(sim: Simulation<SimNode, SimLink>, s: GraphSettings, count: number): void {
  const link = sim.force('link') as ReturnType<typeof forceLink<SimNode, SimLink>> | undefined;

  if (link) {
    link.distance(s.linkDistance);
    // d3's default strength, scaled: 1 / min(degree of the two ends).
    const deg = new Map<string, number>();

    for (const l of link.links()) {
      const a = typeof l.source === 'object' ? (l.source as SimNode).id : String(l.source);
      const b = typeof l.target === 'object' ? (l.target as SimNode).id : String(l.target);
      deg.set(a, (deg.get(a) ?? 0) + 1);
      deg.set(b, (deg.get(b) ?? 0) + 1);
    }

    link.strength((l) => {
      const a = (l.source as SimNode).id;
      const b = (l.target as SimNode).id;

      return (s.linkForce * 1.6) / Math.min(deg.get(a) ?? 1, deg.get(b) ?? 1);
    });
  }

  sim.force('charge', forceManyBody<SimNode>().strength(-s.repelForce * 20).theta(count > 2000 ? 1.2 : 0.9).distanceMax(count > 2000 ? 600 : 1200));
  sim.force('x', forceX<SimNode>(0).strength(s.centerForce * 0.15));
  sim.force('y', forceY<SimNode>(0).strength(s.centerForce * 0.15));
  sim.alphaDecay(count > 2000 ? 0.04 : 0.0228);
}
