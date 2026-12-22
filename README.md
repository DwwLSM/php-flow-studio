# PHP Flow Studio

**Live demo:** https://dwwlsm.github.io/php-flow-studio/ (GitHub Pages)  ·  mirror: https://fo3tfa419mrtw.space.mcode.cn (static deploy)  ·  source: https://github.com/DwwLSM/php-flow-studio

PHP Flow Studio is a beginner-friendly, zero-backend visual sandbox for PHP + MySQLi. You write PHP on the left; on the right, a draggable "visual stage" spawns actors for everything your code touches — Browser, PHP Server, Validation Gate, Sanitizer Halo, Session Vault, SQL Blueprint, MySQL Database and HTTP Response — and animates every step of the request from top to bottom.

No PHP or MySQL server is involved: a deterministic interpreter, compiled from **C++20 to WebAssembly**, produces an immutable **execution trace** in the browser. Playback is just a cursor moving over that trace, so **Run / Pause / Step Back / Step Forward / Reset / scrubbing / 0.25×–2× speed** are always perfectly consistent.

## Try it

- Pick one of **5 presets** (GET & POST Basics → Session vs Cookie → MySQLi Connect & Insert → Prepared Statement Shield → Full End-to-End Flow).
- Press **Run** and watch the active line, variable pills, actors, packets, MySQL rows and the explainer stay in sync.
- **Drag any actor** to build your own mental model; connected pipes re-route live. **Auto-layout** resets the stage.
- Open **Client inputs** to edit the simulated URL query and form body, or flip **Empty username** / **Wrong DB password** to watch the validation gate block the request and `die()` halt the script.
- Toggle explanations between **EN / 中文**, step with the timeline, and rewind freely.
- Type code directly: preview actors appear as you type (`new mysqli(` already spawns the MySQL node), incomplete syntax never crashes the stage, and friendly hints appear under the editor.

## Screenshots

| Full flow — live preview | After Run |
|---|---|
| ![Preview of the full preset](docs/screenshots/full-preview.png) | ![Completed run](docs/screenshots/full-end.png) |

| Wrong DB password edge case | 中文 explainer |
|---|---|
| ![Wrong DB password](docs/screenshots/wrong-db-password.png) | ![Chinese explainer](docs/screenshots/zh-step.png) |

## Quick start

Requirements: **Node 22+**.

```bash
npm ci
npm run dev          # http://localhost:5173
npm test             # 29 engine checks (vitest)
npm run build        # production build -> dist/ (works at any base path)
npm run preview      # serve the production build locally
```

The compiled engine `src/wasm/php_engine.wasm` is committed, so **Node alone is enough** to build and run the whole app.

### Rebuilding the C++20 → Wasm engine

1. Install [wasi-sdk 35](https://github.com/WebAssembly/wasi-sdk/releases) (`x86_64-linux` tarball).
2. `WASI_SDK_PATH=/path/to/wasi-sdk npm run build:wasm` (runs `scripts/build-wasm.sh`).
3. `npm test && npm run build`.

CI does the same on every push (see `.github/workflows/deploy.yml`), so the deployed core is always compiled from `native/php_engine.cpp`.

## Architecture

```
UI (React 19)  ──  zustand store  ──  pure graph fold (graphAt)
        │                  ▲
        │ debounced        │ immutable trace + preview + lineMap
        ▼                  │
  thin TS bridge (src/engine/wasm.ts) ── JSON over one C ABI export ──▶  C++20 core (.wasm)
                                                                        • tolerant PHP lexer/parser
                                                                        • deterministic trace VM
                                                                        • in-memory MySQL table
                                                                        • bilingual explainer
```

| Path | Responsibility |
|---|---|
| `native/php_engine.cpp` | The whole computational core in one C++20 file (std lib only, `-fno-exceptions -fno-rtti`): lexer, recursive-descent parser with error recovery, interpreter / trace VM, `users` table simulation, session/cookie simulation, bilingual explanations, preview graph and line→node map. Export: `const char* engine_analyze(code, inputsJson)`. |
| `src/engine/wasm.ts` | Instantiates the `.wasm` (fetch in the browser), passes UTF-8 code + inputs JSON through `malloc`, parses the result JSON, measures timing. A tiny WASI shim answers the four imported no-op syscalls; the core never performs I/O. |
| `src/engine/graph.ts` | `graphAt(base, steps, cursor)` — a pure fold of `VisualAction`s. This is why Step Back / Reset / timeline scrubbing / speed changes can never desynchronise state. |
| `src/engine/presets.ts`, `types.ts`, `layout.ts` | Presets + default client inputs, the typed JSON contract, default stage layout. |
| `src/state/store.ts` | zustand store: code, inputs, language, live mode, speed, cursor, playback clock, layout overrides, selection. |
| `src/components/` | CodeMirror 6 PHP editor (highlighting, execution spotlight, variable pills, error squiggles, linked-line highlight), React Flow canvas with 8 custom actors, animated packet edge, bottom dock, explainer, client-input drawer. |
| `src/index.css` | Hand-written design system: ink-indigo "control-room theater", per-actor accents, glass panels, GPU-friendly transforms/opacity animations. |

### Trace contract (at a glance)

```ts
interface TraceStep {
  line: number;                       // 1-based source line
  kind: StepKind;                     // assign | guard | sanitize | session | connect | prepare | bind | execute | echo | die | ...
  nodes: NodeId[];                    // actors touched (active glow, line map)
  actions: VisualAction[];            // spawn | update | connect | packet | toast
  explain: { en: string; zh: string };
  tip: { en: string; zh: string } | null;
  writes: { name: string; value: string }[];  // variable pills
}
```

`analyze(code, inputs)` returns `{ parseErrors, base, preview, trace, lineMap }`. Preview = static scan of the AST in "standby" state; trace = runtime effects with real data.

Editor ↔ stage linking: hovering a source line spotlights the actors mapped to it; clicking an actor highlights and scrolls to its source lines.

## Verification

- **Unit tests** — `npm test`: **29 passed** (vitest on the real wasm module): all five presets, deterministic fold / step-back equivalence, empty-username guard, wrong DB password, SQL injection stored as data, tolerant parser cases, friendly runtime errors, warnings, functions and loops.
- **End-to-end smoke test** — `tests/e2e_smoke.py` (Playwright + headless Chromium) runs the **production build served from a sub-path** (`/php-flow-studio/`) and checks **87 assertions**:

```bash
npx vite build
mkdir -p .preview/php-flow-studio && cp -r dist/* .preview/php-flow-studio/
python3 -m http.server 4173 --directory .preview &
STUDIO_URL=http://127.0.0.1:4173/php-flow-studio/ E2E_SHOTS=.tmp/e2e python3 tests/e2e_smoke.py
```

It covers: live preview actors, Run to completion at 2× (18 steps), MySQL row insertion, cookie jar, session vault, SQL capsules, variable pills, Step Back restoring earlier states (actors disappear again), Reset, step-forward, wrong DB password (blocked gate, failed connection, halted response), empty username (stops after 6 steps, no DB actor), prepared-statement injection staying literal data, typing incomplete `new mysqli(` (spawns MySQL + hints) then fixing it, bidirectional line ↔ node linking, dragging + position persistence + Auto-layout, 0.25× vs 2× pacing, EN/中文 toggle, live-preview off/on, responsive 1024/390 layouts, zero console errors / page errors / failed requests.

### Acceptance criteria → where it is verified

| Criterion | Verified by |
|---|---|
| `$conn = new mysqli(...)` spawns MySQL + links to the server; incomplete keystrokes never crash | E2E F1–F6; engine tests "tolerant parser" |
| Any node can be dragged; edges/packets keep tracking it | E2E H1–H4; packet dots read the live edge path every frame (`FlowEdge.tsx`) |
| Run animates line-by-line in sync with editor spotlight + explainer; Step/Pause/Reset consistent | E2E B3–B30; engine fold tests |
| Speed (0.25×–2×) scales pacing in real time | E2E I1–I3 (3.6 s vs 0.45 s per step) |
| Full preset demonstrates GET, POST, cleaning, `$_SESSION`, `setcookie`, mysqli, prepare/bind/execute row, echo | E2E B1–B16; engine test "full flow touches all eight actors" |
| Errors surface as friendly hints, not page crashes | E2E F2/F6, M1–M3; engine tests for unknown function/session misuse |
| Production build loads from a Pages-style sub-path with no 404s | E2E run against `/php-flow-studio/`; M1–M3 |

## Deploying to GitHub Pages

The repository is ready to publish as-is:

1. Create a GitHub repository named `php-flow-studio` and push this folder to `main`.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The workflow (`.github/workflows/deploy.yml`) downloads wasi-sdk 35, rebuilds `php_engine.wasm`, runs `npm test`, builds with Vite and deploys `dist/`.
4. The site appears at `https://<owner>.github.io/php-flow-studio/`. Vite uses `base: './'`, so assets work under any sub-path.

## Known limitations (teaching subset)

- Simulated: `if/elseif/else`, `while` (200-iteration budget), user `function` / `return`, arrays, string interpolation, `??`, ternary, arithmetic/comparison/logic operators, `echo`, `die/exit`, `trim/ltrim/rtrim`, `htmlspecialchars`, `strip_tags`, `strlen`, `strtolower/strtoupper`, `intval`, `is_numeric`, `empty`, `isset`, `time`, `session_start`, `setcookie`, and MySQLi `new mysqli`, `prepare`, `bind_param`, `execute`, `query` (single INSERT), `close`.
- Not simulated: `foreach` / `for` / `switch` (a friendly hint explains this), other MySQLi methods or SELECT result sets, real HTTP headers (the "headers already sent" warning is a simulation), multiple database tables, references & objects beyond mysqli. Unknown constructs become friendly error steps/hints instead of silent wrong behaviour.
- Variables are shown as pills; complex PHP semantics (references, variable variables) are intentionally out of scope.

## License

MIT — use it in classes, workshops and your own learning notes.
