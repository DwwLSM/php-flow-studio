export type ActorKind = 'browser' | 'server' | 'gate' | 'filter' | 'session' | 'sql' | 'mysql' | 'response';
/** Stage actors are singletons except databases, keyed by handle: `mysql:$conn`. */
export type NodeId = ActorKind | `mysql:${string}`;

/** Maps a node id (`mysql:$conn2`) to its actor component kind (`mysql`). */
export function actorKindOf(id: string): ActorKind {
  return (id.startsWith('mysql:') ? 'mysql' : id) as ActorKind;
}
export function isDbNodeId(id: string): boolean {
  return id.startsWith('mysql');
}
export type Tone = 'sky' | 'violet' | 'amber' | 'rose' | 'emerald' | 'lime' | 'cyan' | 'pink' | 'slate';
export type EdgeStatus = 'idle' | 'active' | 'ok' | 'error';

export interface QueryPair { key: string; value: string }
export interface CookieData { name: string; value: string; ttl: string; session: boolean; pending: boolean }

export interface BrowserData {
  kind: 'browser';
  url: string;
  method: string;
  query: QueryPair[];
  post: QueryPair[];
  cookies: CookieData[];
}
export interface ServerData {
  kind: 'server';
  status: 'idle' | 'running' | 'done' | 'halted' | 'error';
  line: number | null;
  method: string;
  headersSent: boolean;
}
export interface GateCheck { condition: string; status: 'idle' | 'pass' | 'blocked'; detail: string; line: number }
export interface GateData { kind: 'gate'; status: 'idle' | 'pass' | 'blocked'; checks: GateCheck[] }
export interface FilterStage {
  fn: string;
  raw: string | null;
  out: string | null;
  removed: string | null;
  arg: string;
  line: number;
  pending: boolean;
}
export interface FilterData { kind: 'filter'; status: 'idle' | 'applied'; stages: FilterStage[] }
export interface SessionSlot { key: string; value: string }
export interface SessionData { kind: 'session'; id: string; status: 'idle' | 'active'; slots: SessionSlot[] }
export interface SqlSlot { type: string | null; value: string | null; filled: boolean }
export interface SqlData { kind: 'sql'; sql: string; slots: SqlSlot[]; status: 'idle' | 'prepared' | 'bound' | 'executed' | 'closed' }
export interface MysqlData {
  kind: 'mysql';
  var: string;
  host: string;
  database: string;
  table: string;
  columns: string[];
  rows: Record<string, string>[];
  status: 'idle' | 'connected' | 'failed' | 'closed';
  error: string | null;
}
export interface ResponseData { kind: 'response'; status: number; lines: string[]; halted: boolean; redirect: string | null }

export type NodeData = BrowserData | ServerData | GateData | FilterData | SessionData | SqlData | MysqlData | ResponseData;

export interface EdgeVisual {
  id: string;
  from: NodeId;
  to: NodeId;
  label: string;
  tone: Tone;
  status: EdgeStatus;
  dashed: boolean;
  sourceHandle: string;
  targetHandle: string;
}

export interface PacketAction {
  type: 'packet';
  edge: string;
  label?: Bi;
  tone?: Tone;
  direction?: 'forward' | 'back';
}
export interface ToastAction {
  type: 'toast';
  tone: 'ok' | 'error' | 'info';
  title: Bi;
  detail: Bi;
}

export type VisualAction =
  | { type: 'spawn'; node: NodeId; data: NodeData }
  | { type: 'update'; node: NodeId; data: Record<string, unknown> }
  | { type: 'connect'; edge: EdgeVisual }
  | PacketAction
  | ToastAction;

export type StepKind =
  | 'assign' | 'sanitize' | 'guard' | 'branch' | 'loop' | 'die' | 'echo' | 'header' | 'connect'
  | 'prepare' | 'bind' | 'execute' | 'query' | 'session' | 'cookie' | 'close' | 'return'
  | 'done' | 'error' | 'exprstmt';

export interface Bi { en: string; zhHans: string; zhHant: string }
export interface VarWrite { name: string; value: string }

export interface TraceStep {
  line: number;
  kind: StepKind;
  nodes: NodeId[];
  actions: VisualAction[];
  explain: Bi;
  tip: Bi | null;
  writes: VarWrite[];
}

export interface ParseErrorInfo { line: number; message: string; friendly: Bi }

export interface GraphSnapshot {
  nodes: { id: NodeId; data: NodeData }[];
  edges: EdgeVisual[];
}

export interface EngineResult {
  parseErrors: ParseErrorInfo[];
  base: GraphSnapshot;
  preview: GraphSnapshot;
  trace: { steps: TraceStep[] };
  lineMap: Record<string, NodeId[]>;
}

export interface ClientInputs {
  get: QueryPair[];
  post: QueryPair[];
  flags: { emptyUsername: boolean; wrongDbPassword: boolean };
}

export type Language = 'en' | 'zh-Hans' | 'zh-Hant';
