import type { NodeId } from './types';

export interface XY { x: number; y: number }

export const NODE_ORDER: NodeId[] = ['browser', 'server', 'gate', 'filter', 'session', 'sql', 'mysql', 'response'];

/** Default "stage map": browser left, server centre, database right. */
export const DEFAULT_POSITIONS: Record<NodeId, XY> = {
  browser: { x: 0, y: 12 },
  gate: { x: 300, y: 0 },
  server: { x: 300, y: 152 },
  filter: { x: 0, y: 252 },
  sql: { x: 300, y: 334 },
  response: { x: 610, y: 0 },
  mysql: { x: 610, y: 172 },
  session: { x: 610, y: 406 },
};

export function defaultPosition(id: NodeId): XY {
  return DEFAULT_POSITIONS[id] || { x: 0, y: 0 };
}
