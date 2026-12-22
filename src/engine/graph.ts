import type { EdgeVisual, EngineResult, GraphSnapshot, NodeData, NodeId, TraceStep, VisualAction } from './types';

export interface GraphState {
  nodes: Record<string, NodeData>;
  edges: Record<string, EdgeVisual>;
  order: NodeId[];
}

export function graphFromSnapshot(snap: GraphSnapshot): GraphState {
  const nodes: Record<string, NodeData> = {};
  const order: NodeId[] = [];
  for (const n of snap.nodes) {
    nodes[n.id] = n.data;
    order.push(n.id);
  }
  const edges: Record<string, EdgeVisual> = {};
  for (const e of snap.edges) edges[e.id] = e;
  return { nodes, edges, order };
}

export function applyAction(g: GraphState, a: VisualAction): GraphState {
  if (a.type === 'spawn') {
    const nodes = { ...g.nodes, [a.node]: a.data };
    const order = g.order.includes(a.node) ? g.order : [...g.order, a.node];
    return { ...g, nodes, order };
  }
  if (a.type === 'update') {
    const prev = g.nodes[a.node];
    if (!prev) return g;
    return { ...g, nodes: { ...g.nodes, [a.node]: { ...prev, ...a.data } as unknown as NodeData } };
  }
  if (a.type === 'connect') {
    return { ...g, edges: { ...g.edges, [a.edge.id]: a.edge } };
  }
  return g;
}

/** Pure fold: graph after applying steps[0..cursor]. cursor < 0 -> base graph. */
export function graphAt(base: GraphState, steps: TraceStep[], cursor: number): GraphState {
  let g = base;
  const end = Math.min(cursor, steps.length - 1);
  for (let i = 0; i <= end; i++) {
    for (const a of steps[i].actions) g = applyAction(g, a);
  }
  return g;
}

export interface EngineDerived {
  result: EngineResult;
  baseGraph: GraphState;
  previewGraph: GraphState;
  lineToNodes: Record<number, NodeId[]>;
  nodeToLines: Partial<Record<NodeId, number[]>>;
  analyzeMs: number;
}

export function deriveFromResult(result: EngineResult, analyzeMs: number): EngineDerived {
  const lineToNodes: Record<number, NodeId[]> = {};
  for (const key of Object.keys(result.lineMap)) {
    const line = Number(key);
    if (!Number.isFinite(line)) continue;
    lineToNodes[line] = result.lineMap[key];
  }
  const nodeToLines: Partial<Record<NodeId, number[]>> = {};
  for (const key of Object.keys(lineToNodes)) {
    const line = Number(key);
    for (const node of lineToNodes[line]) {
      const existing = nodeToLines[node];
      if (existing) existing.push(line);
      else nodeToLines[node] = [line];
    }
  }
  for (const key of Object.keys(nodeToLines) as NodeId[]) {
    const lines = nodeToLines[key];
    if (lines) lines.sort((a, b) => a - b);
  }
  return {
    result,
    baseGraph: graphFromSnapshot(result.base),
    previewGraph: graphFromSnapshot(result.preview),
    lineToNodes,
    nodeToLines,
    analyzeMs,
  };
}
