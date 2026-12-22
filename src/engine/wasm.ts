import type { ClientInputs, EngineResult } from './types';

interface EngineExports {
  memory: WebAssembly.Memory;
  malloc(n: number): number;
  free(ptr: number): void;
  engine_analyze(codePtr: number, inputPtr: number): number;
  _initialize?: () => void;
}

let fns: EngineExports | null = null;
let loading: Promise<void> | null = null;

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

const WASM_URL = new URL('../wasm/php_engine.wasm', import.meta.url);

export type WasmSource = () => Promise<ArrayBuffer>;

async function defaultSource(): Promise<ArrayBuffer> {
  const res = await fetch(WASM_URL);
  if (!res.ok) throw new Error('Engine download failed (' + res.status + ')');
  return res.arrayBuffer();
}

/** Initialise the C++ -> WebAssembly engine. Safe to call more than once. */
export async function initEngine(source?: WasmSource): Promise<void> {
  if (fns) return;
  if (loading) return loading;
  loading = (async () => {
    const bytes = await (source ? source() : defaultSource());
    let mod: WebAssembly.Module;
    try {
      mod = await WebAssembly.compile(bytes);
    } catch (err) {
      throw new Error('The engine module could not be compiled: ' + String(err));
    }
    const imports: WebAssembly.Imports = {};
    for (const imp of WebAssembly.Module.imports(mod)) {
      const ns = (imports[imp.module] || (imports[imp.module] = {})) as Record<string, WebAssembly.ImportValue>;
      if (!(imp.name in ns)) ns[imp.name] = () => 0;
    }
    const instance = await WebAssembly.instantiate(mod, imports);
    const ex = instance.exports as unknown as EngineExports;
    if (typeof ex._initialize === 'function') ex._initialize();
    if (typeof ex.engine_analyze !== 'function' || !ex.memory) {
      throw new Error('The engine module is missing its exports');
    }
    fns = ex;
  })();
  try {
    await loading;
  } finally {
    loading = null;
  }
}

export function isEngineReady(): boolean {
  return fns !== null;
}

/** Call the Wasm core: code + simulated client inputs -> trace / preview / lineMap. */
export function analyze(code: string, inputs: ClientInputs): EngineResult {
  if (!fns) throw new Error('Engine is not initialised yet');
  const ex = fns;
  const codeBytes = encoder.encode(code);
  const inputBytes = encoder.encode(JSON.stringify(inputs));
  const pCode = ex.malloc(codeBytes.length + 1);
  const pInput = ex.malloc(inputBytes.length + 1);
  if (!pCode || !pInput) throw new Error('Engine is out of memory');
  try {
    let mem = new Uint8Array(ex.memory.buffer);
    mem.set(codeBytes, pCode);
    mem[pCode + codeBytes.length] = 0;
    mem.set(inputBytes, pInput);
    mem[pInput + inputBytes.length] = 0;
    const resPtr = ex.engine_analyze(pCode, pInput);
    mem = new Uint8Array(ex.memory.buffer);
    let end = resPtr;
    while (mem[end] !== 0) end++;
    const text = decoder.decode(mem.slice(resPtr, end));
    const parsed = JSON.parse(text) as EngineResult;
    return parsed;
  } finally {
    ex.free(pCode);
    ex.free(pInput);
  }
}
