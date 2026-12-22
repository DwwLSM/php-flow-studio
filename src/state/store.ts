import { create } from 'zustand';
import { analyze } from '../engine/wasm';
import { deriveFromResult } from '../engine/graph';
import type { EngineDerived, GraphState } from '../engine/graph';
import { defaultInputs, presetById, presets } from '../engine/presets';
import type { ClientInputs, EngineResult, Language, NodeId, QueryPair } from '../engine/types';
import { normalizeLanguage } from '../i18n';
import type { XY } from '../engine/layout';

const STORAGE_KEY = 'php-flow-studio:v1';
export const BASE_STEP_MS = 900;
export const SPEEDS = [0.25, 0.5, 1, 1.5, 2] as const;

function cloneInputs(i: ClientInputs): ClientInputs {
  return {
    get: i.get.map((p) => ({ key: p.key, value: p.value })),
    post: i.post.map((p) => ({ key: p.key, value: p.value })),
    flags: { emptyUsername: !!i.flags.emptyUsername, wrongDbPassword: !!i.flags.wrongDbPassword },
  };
}

function isPairArray(v: unknown): v is QueryPair[] {
  return Array.isArray(v) && v.every((x) => !!x && typeof x === 'object' && typeof (x as QueryPair).key === 'string' && typeof (x as QueryPair).value === 'string');
}

function sanitizeInputs(raw: unknown): ClientInputs | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ClientInputs>;
  if (!isPairArray(r.get) || !isPairArray(r.post)) return null;
  const flags = r.flags && typeof r.flags === 'object' ? r.flags : { emptyUsername: false, wrongDbPassword: false };
  return {
    get: r.get.map((p) => ({ key: p.key, value: p.value })),
    post: r.post.map((p) => ({ key: p.key, value: p.value })),
    flags: { emptyUsername: !!flags.emptyUsername, wrongDbPassword: !!flags.wrongDbPassword },
  };
}

interface PersistedData {
  presetId?: string;
  code?: string;
  inputs?: ClientInputs;
  language?: string;
  liveMode?: boolean;
  speed?: number;
}

function loadPersisted(): PersistedData {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PersistedData;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function savePersisted(data: PersistedData): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // storage may be unavailable (private mode) - persistence is optional
  }
}

function compute(code: string, inputs: ClientInputs): { derived: EngineDerived; engineKey: string } {
  const t0 = performance.now();
  const result = analyze(code, inputs);
  const ms = performance.now() - t0;
  return { derived: deriveFromResult(result, ms), engineKey: code + '\u0000' + JSON.stringify(inputs) };
}

export interface AppState {
  presetId: string;
  code: string;
  inputs: ClientInputs;
  language: Language;
  liveMode: boolean;
  speed: number;
  cursor: number;
  playing: boolean;
  inputsOpen: boolean;
  engineKey: string;
  result: EngineResult;
  baseGraph: GraphState;
  previewGraph: GraphState;
  lineToNodes: Record<number, NodeId[]>;
  nodeToLines: Partial<Record<NodeId, number[]>>;
  analyzeMs: number;
  positions: Partial<Record<NodeId, XY>>;
  fitRequest: number;
  selectedNode: NodeId | null;
  linkedLines: number[];
  hoveredLine: number | null;

  setCode: (code: string) => void;
  selectPreset: (id: string) => void;
  setInputs: (inputs: ClientInputs) => void;
  setLanguage: (language: Language) => void;
  setLiveMode: (live: boolean) => void;
  setSpeed: (speed: number) => void;
  setInputsOpen: (open: boolean) => void;
  recompute: (force?: boolean) => void;
  runOrPause: () => void;
  advance: () => void;
  finish: () => void;
  pause: () => void;
  stepForward: () => void;
  stepBack: () => void;
  reset: () => void;
  setCursor: (cursor: number) => void;
  moveNode: (id: NodeId, pos: XY) => void;
  resetLayout: () => void;
  selectNode: (id: NodeId | null) => void;
  setHoverLine: (line: number | null) => void;
}

function initialState(): AppState {
  const saved = loadPersisted();
  const preset = presetById(typeof saved.presetId === 'string' ? saved.presetId : presets[0].id);
  const code = typeof saved.code === 'string' && saved.code.trim().length > 0 ? saved.code : preset.code;
  const inputs = sanitizeInputs(saved.inputs) || cloneInputs(defaultInputs);
  const language: Language = normalizeLanguage(saved.language);
  const liveMode = typeof saved.liveMode === 'boolean' ? saved.liveMode : true;
  const speed = typeof saved.speed === 'number' && (SPEEDS as readonly number[]).includes(saved.speed) ? saved.speed : 1;
  const usablePreset = presets.some((p) => p.id === preset.id) ? preset.id : presets[0].id;
  const { derived, engineKey } = compute(code, inputs);
  return {
    presetId: usablePreset,
    code,
    inputs,
    language,
    liveMode,
    speed,
    cursor: -1,
    playing: false,
    inputsOpen: false,
    engineKey,
    result: derived.result,
    baseGraph: derived.baseGraph,
    previewGraph: derived.previewGraph,
    lineToNodes: derived.lineToNodes,
    nodeToLines: derived.nodeToLines,
    analyzeMs: derived.analyzeMs,
    positions: {},
    fitRequest: 0,
    selectedNode: null,
    linkedLines: [],
    hoveredLine: null,
    setCode: () => undefined,
    selectPreset: () => undefined,
    setInputs: () => undefined,
    setLanguage: () => undefined,
    setLiveMode: () => undefined,
    setSpeed: () => undefined,
    setInputsOpen: () => undefined,
    recompute: () => undefined,
    runOrPause: () => undefined,
    advance: () => undefined,
    finish: () => undefined,
    pause: () => undefined,
    stepForward: () => undefined,
    stepBack: () => undefined,
    reset: () => undefined,
    setCursor: () => undefined,
    moveNode: () => undefined,
    resetLayout: () => undefined,
    selectNode: () => undefined,
    setHoverLine: () => undefined,
  };
}

function persist(s: AppState): void {
  savePersisted({
    presetId: s.presetId,
    code: s.code,
    inputs: s.inputs,
    language: s.language,
    liveMode: s.liveMode,
    speed: s.speed,
  });
}

// Warm up the Wasm module once so the first measured analysis is representative.
try {
  analyze('<?php echo 1;', defaultInputs);
} catch {
  // ignore: initEngine() will surface a real error in main.tsx
}

const initial = initialState();

export const useAppStore = create<AppState>()((set, get) => ({
  ...initial,

  setCode: (code) => {
    if (get().code === code) return;
    set({ code, playing: false });
    persist(get());
  },

  selectPreset: (id) => {
    const preset = presetById(id);
    set((s) => ({
      presetId: preset.id,
      code: preset.code,
      inputs: cloneInputs(defaultInputs),
      cursor: -1,
      playing: false,
      selectedNode: null,
      linkedLines: [],
      hoveredLine: null,
      positions: {},
      fitRequest: s.fitRequest + 1,
    }));
    get().recompute(true);
    persist(get());
  },

  setInputs: (inputs) => {
    set({ inputs, playing: false });
    persist(get());
  },

  setLanguage: (language) => {
    set({ language });
    persist(get());
  },

  setLiveMode: (liveMode) => {
    set({ liveMode });
    persist(get());
  },

  setSpeed: (speed) => {
    if (!(SPEEDS as readonly number[]).includes(speed)) return;
    set({ speed });
    persist(get());
  },

  setInputsOpen: (inputsOpen) => set({ inputsOpen }),

  recompute: (force = false) => {
    const s = get();
    const key = s.code + '\u0000' + JSON.stringify(s.inputs);
    if (!force && key === s.engineKey) return;
    const { derived, engineKey } = compute(s.code, s.inputs);
    set({
      result: derived.result,
      baseGraph: derived.baseGraph,
      previewGraph: derived.previewGraph,
      lineToNodes: derived.lineToNodes,
      nodeToLines: derived.nodeToLines,
      analyzeMs: derived.analyzeMs,
      engineKey,
      cursor: -1,
      playing: false,
      selectedNode: null,
      linkedLines: [],
    });
  },

  runOrPause: () => {
    const s = get();
    const last = s.result.trace.steps.length - 1;
    if (s.playing) {
      set({ playing: false });
      return;
    }
    if (last < 0) return;
    if (s.cursor < 0 || s.cursor >= last) set({ cursor: 0, playing: true });
    else set({ playing: true });
  },

  advance: () => {
    const s = get();
    const last = s.result.trace.steps.length - 1;
    if (s.cursor < last) set({ cursor: s.cursor + 1 });
    else set({ playing: false });
  },

  finish: () => set({ playing: false }),

  pause: () => set({ playing: false }),

  stepForward: () => {
    const s = get();
    const last = s.result.trace.steps.length - 1;
    if (last < 0) return;
    set({ playing: false, cursor: Math.min(s.cursor + 1, last) });
  },

  stepBack: () => {
    const s = get();
    set({ playing: false, cursor: Math.max(s.cursor - 1, -1) });
  },

  reset: () => set({ playing: false, cursor: -1, selectedNode: null, linkedLines: [] }),

  setCursor: (cursor) => {
    const s = get();
    const last = s.result.trace.steps.length - 1;
    set({ playing: false, cursor: Math.max(-1, Math.min(cursor, last)) });
  },

  moveNode: (id, pos) => set((s) => ({ positions: { ...s.positions, [id]: pos } })),

  resetLayout: () => set((s) => ({ positions: {}, fitRequest: s.fitRequest + 1 })),

  selectNode: (id) => {
    if (id === null) {
      set({ selectedNode: null, linkedLines: [] });
      return;
    }
    const s = get();
    const lines = s.nodeToLines[id] || [];
    set({ selectedNode: id, linkedLines: lines.slice(0, 18) });
  },

  setHoverLine: (line) => {
    if (get().hoveredLine === line) return;
    set({ hoveredLine: line });
  },
}));
