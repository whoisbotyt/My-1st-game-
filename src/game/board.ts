import type { BoardEdge, BoardLine, BoardNode, BoardRing, LineOrientation } from './types.ts';

/**
 * Exact 24-node symmetrical 12 Guti board geometry.
 * Three concentric squares (outer, middle, inner), each with:
 * - 4 corner positions (indices 0, 2, 4, 6)
 * - 4 side-midpoint positions (indices 1, 3, 5, 7)
 * Corresponding positions between all three squares are connected
 * horizontally, vertically, and diagonally at the four corners.
 */

const BOARD_VIEWBOX_SIZE = 700;
const GRID_MIN = 0;
const GRID_MAX = 6;
const BOARD_PADDING = 76;
const CELL_SIZE = (BOARD_VIEWBOX_SIZE - BOARD_PADDING * 2) / (GRID_MAX - GRID_MIN);

const RING_SPECS: ReadonlyArray<{
  ring: BoardRing;
  prefix: 'O' | 'M' | 'I';
  ringIndex: number;
  min: number;
  max: number;
}> = [
  { ring: 'outer', prefix: 'O', ringIndex: 0, min: 0, max: 6 },
  { ring: 'middle', prefix: 'M', ringIndex: 1, min: 1, max: 5 },
  { ring: 'inner', prefix: 'I', ringIndex: 2, min: 2, max: 4 },
];

const POSITION_NAMES = ['NW', 'N', 'NE', 'E', 'SE', 'S', 'SW', 'W'] as const;

function buildNodes(): BoardNode[] {
  const nodes: BoardNode[] = [];
  for (const spec of RING_SPECS) {
    const mid = 3;
    const coords: ReadonlyArray<[number, number]> = [
      [spec.min, spec.min], // 0: NW corner
      [mid, spec.min],      // 1: N midpoint
      [spec.max, spec.min], // 2: NE corner
      [spec.max, mid],      // 3: E midpoint
      [spec.max, spec.max], // 4: SE corner
      [mid, spec.max],      // 5: S midpoint
      [spec.min, spec.max], // 6: SW corner
      [spec.min, mid],      // 7: W midpoint
    ];
    coords.forEach(([gridX, gridY], positionIndex) => {
      const id = `${spec.prefix}${positionIndex}`;
      nodes.push({
        id,
        ring: spec.ring,
        ringIndex: spec.ringIndex,
        positionIndex,
        kind: positionIndex % 2 === 0 ? 'corner' : 'midpoint',
        gridX,
        gridY,
        x: Math.round((BOARD_PADDING + gridX * CELL_SIZE) * 100) / 100,
        y: Math.round((BOARD_PADDING + gridY * CELL_SIZE) * 100) / 100,
        label: `${spec.prefix}${positionIndex}`,
      });
    });
  }
  return nodes;
}

function buildEdges(): BoardEdge[] {
  const edges: BoardEdge[] = [];
  // 1. Perimeter edges for each concentric square (8 x 3 = 24 edges)
  for (const spec of RING_SPECS) {
    for (let i = 0; i < 8; i++) {
      const next = (i + 1) % 8;
      const from = `${spec.prefix}${i}`;
      const to = `${spec.prefix}${next}`;
      edges.push({
        id: `${from}-${to}`,
        from,
        to,
        kind: 'perimeter',
      });
    }
  }
  // 2. Radial edges connecting corresponding positions between squares (8 x 2 = 16 edges)
  for (let i = 0; i < 8; i++) {
    const kind = i % 2 === 0 ? 'radial-diagonal' : 'radial-orthogonal';
    edges.push({
      id: `O${i}-M${i}`,
      from: `O${i}`,
      to: `M${i}`,
      kind,
    });
    edges.push({
      id: `M${i}-I${i}`,
      from: `M${i}`,
      to: `I${i}`,
      kind,
    });
  }
  return edges;
}

export const BOARD_SIZE = BOARD_VIEWBOX_SIZE;
export const BOARD_NODES: readonly BoardNode[] = buildNodes();
export const BOARD_NODE_MAP: Readonly<Record<string, BoardNode>> = Object.fromEntries(
  BOARD_NODES.map((n) => [n.id, n]),
);
export const BOARD_EDGES: readonly BoardEdge[] = buildEdges();
export const NODE_IDS: readonly string[] = BOARD_NODES.map((n) => n.id);

function buildAdjacency(): Readonly<Record<string, readonly string[]>> {
  const adj: Record<string, string[]> = {};
  for (const node of BOARD_NODES) {
    adj[node.id] = [];
  }
  for (const edge of BOARD_EDGES) {
    if (!adj[edge.from].includes(edge.to)) adj[edge.from].push(edge.to);
    if (!adj[edge.to].includes(edge.from)) adj[edge.to].push(edge.from);
  }
  return adj;
}

export const BOARD_ADJACENCY: Readonly<Record<string, readonly string[]>> = buildAdjacency();

/**
 * Algorithmically generates ALL valid straight 3-node lines from the board
 * geometry and connection graph.
 *
 * A triplet (A, B, C) is valid if and only if:
 * 1. A, B, and C are distinct nodes.
 * 2. Edge (A, B) exists AND edge (B, C) exists in the board graph.
 * 3. Vectors (B - A) and (C - B) are strictly collinear and point in the same
 *    direction (no bent/L-shaped combinations).
 */
function generateValidLines(): BoardLine[] {
  const seen = new Set<string>();
  const lines: BoardLine[] = [];

  for (const center of BOARD_NODES) {
    const neighbors = BOARD_ADJACENCY[center.id];
    for (let i = 0; i < neighbors.length; i++) {
      for (let j = i + 1; j < neighbors.length; j++) {
        const a = BOARD_NODE_MAP[neighbors[i]];
        const c = BOARD_NODE_MAP[neighbors[j]];

        const dx1 = center.gridX - a.gridX;
        const dy1 = center.gridY - a.gridY;
        const dx2 = c.gridX - center.gridX;
        const dy2 = c.gridY - center.gridY;

        // Collinear: cross product === 0. Same direction through center: dot product > 0.
        const cross = dx1 * dy2 - dy1 * dx2;
        const dot = dx1 * dx2 + dy1 * dy2;
        if (cross !== 0 || dot <= 0) continue;

        const canonical = [a.id, center.id, c.id].sort().join('|');
        if (seen.has(canonical)) continue;
        seen.add(canonical);

        let orientation: LineOrientation;
        if (dy1 === 0) {
          orientation = 'horizontal';
        } else if (dx1 === 0) {
          orientation = 'vertical';
        } else {
          orientation = 'diagonal';
        }

        // Order endpoints neatly for visual glow rendering (a -> center -> c)
        const [first, last] = [a, c].sort((n1, n2) =>
          n1.gridY !== n2.gridY ? n1.gridY - n2.gridY : n1.gridX - n2.gridX,
        );

        lines.push({
          id: `${first.id}-${center.id}-${last.id}`,
          nodes: [first.id, center.id, last.id],
          orientation,
        });
      }
    }
  }

  return lines.sort((l1, l2) => l1.id.localeCompare(l2.id));
}

export const BOARD_LINES: readonly BoardLine[] = generateValidLines();

export const BOARD_LINE_MAP: Readonly<Record<string, BoardLine>> = Object.fromEntries(
  BOARD_LINES.map((line) => [line.id, line]),
);

export function areNodesAdjacent(a: string, b: string): boolean {
  const neighbors = BOARD_ADJACENCY[a];
  if (!neighbors) return false;
  return neighbors.includes(b);
}

export function describeNode(nodeId: string): string {
  const node = BOARD_NODE_MAP[nodeId];
  if (!node) return nodeId;
  const ringLabel =
    node.ring === 'outer' ? 'Outer' : node.ring === 'middle' ? 'Middle' : 'Inner';
  return `${ringLabel} ${POSITION_NAMES[node.positionIndex]}`;
}
