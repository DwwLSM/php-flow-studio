export interface XY { x: number; y: number }

export const NODE_ORDER: string[] = ['browser', 'server', 'gate', 'filter', 'session', 'sql', 'mysql', 'response'];

/** Default "stage map": browser left, server centre, database right. */
export const DEFAULT_POSITIONS: Record<string, XY> = {
  browser: { x: 0, y: 12 },
  gate: { x: 300, y: 0 },
  server: { x: 300, y: 152 },
  filter: { x: 0, y: 252 },
  sql: { x: 300, y: 334 },
  response: { x: 610, y: 0 },
  mysql: { x: 610, y: 172 },
  session: { x: 610, y: 406 },
};

const DB_SLOT = 252;
const DB_TOP = 140;

export function isDbId(id: string): boolean {
  return id === 'mysql' || id.startsWith('mysql:');
}

/**
 * Adaptive stage layout. With zero or one database the coordinates are the
 * classic map (zero visual regression); with N >= 2 handles the databases
 * stack in the right column and the Session vault drops below the last
 * cylinder so edges never cross nodes.
 */
export function defaultLayoutFor(ids: string[]): Record<string, XY> {
  const out: Record<string, XY> = {};
  for (const id of ids) {
    if (isDbId(id)) continue;
    const base = DEFAULT_POSITIONS[id] || { x: 0, y: 0 };
    out[id] = { x: base.x, y: base.y };
  }
  const dbs = ids.filter(isDbId);
  if (dbs.length <= 1) {
    if (dbs.length === 1) out[dbs[0]] = { ...DEFAULT_POSITIONS.mysql };
    return out;
  }
  dbs.forEach((id, i) => {
    out[id] = { x: 610, y: DB_TOP + i * DB_SLOT };
  });
  if (out.session) out.session = { x: 610, y: DB_TOP + dbs.length * DB_SLOT + 18 };
  return out;
}

export function defaultPosition(id: string): XY {
  if (isDbId(id)) return { ...DEFAULT_POSITIONS.mysql };
  const base = DEFAULT_POSITIONS[id];
  return base ? { x: base.x, y: base.y } : { x: 0, y: 0 };
}
