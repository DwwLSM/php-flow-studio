# PHP Flow Studio

**Live demo:** https://dwwlsm.github.io/php-flow-studio/ (GitHub Pages)  ·  mirror: https://q5b9mm7hah976.space.mcode.cn (static deploy)  ·  source: https://github.com/DwwLSM/php-flow-studio

PHP Flow Studio is a beginner-friendly, zero-backend visual sandbox for PHP + MySQLi. You write PHP on the left; on the right, a draggable "visual stage" spawns actors for everything your code touches — Browser, PHP Server, Validation Gate, Sanitizer Halo, Session Vault, SQL Blueprint, MySQL Database and HTTP Response — and animates every step of the request from top to bottom.

No PHP or MySQL server is involved: a deterministic interpreter, compiled from **C++20 to WebAssembly**, produces an immutable **execution trace** in the browser. Playback is just a cursor moving over that trace, so **Run / Pause / Step Back / Step Forward / Reset / scrubbing / 0.25×–2× speed** are always perfectly consistent.

## Try it

- Pick one of **5 presets** (GET & POST Basics → Session vs Cookie → MySQLi Connect & Insert → Prepared Statement Shield → Full End-to-End Flow).
- Press **Run** and watch the active line, variable pills, actors, packets, MySQL rows and the explainer stay in sync.
- **Drag any actor** to build your own mental model; connected pipes re-route live. **Auto-layout** resets the stage.
- Open **Client inputs** to edit the simulated URL query and form body, or flip **Empty username** / **Wrong DB password** to watch the validation gate block the request and `die()` halt the script.
- Switch the whole interface between **简体 / 繁體 / English** with the top-right `简 | 繁 | EN` pill — header, presets, client inputs, actor labels, playback controls, syntax hints and explanations all follow, using natural Traditional Chinese terminology and with **zero layout shift**.
- **Hover any actor header, badge or key term** (Browser, PHP Server, Validation Gate, Sanitizer, Session, SQL Blueprint, MySQL, Cookie Jar, `$_GET`, `$_POST`) to open a compact glossary card: localized name · English term, a 1–2 sentence definition and a one-line key distinction. It waits ~400 ms so sweeping across the stage stays quiet, closes on drag or `Escape`, stays inside the viewport and never shifts layout.
- Step with the timeline, rewind freely, and switch languages mid-run without losing your place.
- Type code directly: preview actors appear as you type (`new mysqli(` already spawns the MySQL node), incomplete syntax never crashes the stage, and friendly hints appear under the editor.

## Screenshots

| Full flow — live preview | After Run |
|---|---|
| ![Preview of the full preset](docs/screenshots/full-preview.png) | ![Completed run](docs/screenshots/full-end.png) |

| Wrong DB password edge case | 繁體中文 · connect step |
|---|---|
| ![Wrong DB password](docs/screenshots/wrong-db-password.png) | ![繁體中文教學與舞台](docs/screenshots/zh-hant.png) |

| 简体中文 · full preset preview | Glossary popover · English |
|---|---|
| ![简体中文界面](docs/screenshots/zh-hans.png) | ![Glossary popover in English](docs/screenshots/glossary-en.png) |

| Glossary popover · 繁體中文 (mid-run) |
|---|
| ![繁體術語浮層](docs/screenshots/glossary-zh-hant.png) |

### Trilingual UI (简体 / 繁體 / English)

- Every explanation, tip, parse hint, toast and packet label leaves the C++ core as `{ en, zhHans, zhHant }`; preset titles/subtitles, header buttons, client-input labels, actor titles/badges, playback copy and the explainer live in `src/i18n.ts`.
- Traditional Chinese uses natural computing terminology (資料庫、伺服器、變數、預處理、驗證、工作階段、跳脫) rather than character-level conversion.
- The selection is persisted in `localStorage`; legacy `'zh'` values are normalised to `'zh-Hans'`. `<html lang>` and the document title follow the selection.
- **Zero layout shift:** the top bar stays single-row with fixed-width buttons and a fixed-width `简 | 繁 | EN` pill; localized node text uses explicit line-heights so CJK fallback font metrics cannot change actor heights; the explainer has a fixed 112 px height (0 px overflow measured across all 18 steps × 3 languages at 1440 px). Dragged node positions and edge routes are untouched by a language switch.

### Hover glossary popovers

Hover (or keyboard-focus) any actor header, badge or key term and a compact glossary card appears after a short dwell — **localized name · canonical English term**, a 1–2 sentence plain-language definition, and a one-line key distinction. Twelve concepts are covered: Browser, PHP Server, HTTP Response, Validation Gate (`empty()` / `die()`), Sanitizer (`trim()` / `htmlspecialchars()`), Session (`session_start()` / `$_SESSION`), Cookie Jar (`setcookie()`), MySQLi Connection (`new mysqli`), SQL Blueprint (`prepare()` + `bind_param()`), MySQL Database (Table / Field / Record / Primary Key), `$_GET` and `$_POST`.

- **Source of truth:** `src/glossary.ts` holds the trilingual copy (`{ en, zhHans, zhHant }`) plus the pure `glossaryTitle()` and `placeGlossary()` helpers. `GlossaryId` extends `NodeId`, so every stage actor is forced by the type system to own an entry. Traditional Chinese uses natural HK terms (用戶端、伺服器端腳本、資料表、欄位、記錄、主鍵、存在性檢驗、數據有效性檢驗、預備語句、SQL 注入、無狀態協定).
- **Declarative triggers:** a `data-gloss="<id>"` attribute (plus `tabIndex=0`) applied through `glossAttrs(id)` on existing text elements — all 8 actor headers, the Browser URL bar (`$_GET`), Form body (`$_POST`), Cookie jar, the MySQL status chip (MySQLi connection), and the Client inputs `$_GET` / `$_POST` chips. No wrapper markup, no per-node state, no canvas re-render on hover.
- **One provider, one portal:** `GlossaryProvider` delegates pointer/focus events on `document`, waits **400 ms** (180 ms for keyboard `:focus-visible`) before opening, and closes immediately on pointer leave, blur, `Escape`, any `pointerdown` (so starting a node drag never shows a popover), wheel, scroll or resize. The card is a single `position: fixed` portal on `document.body` with `pointer-events: none`, clamped 8 px inside the viewport (below → above → the roomier side) by `placeGlossary()`.
- **Invariants:** zero layout shift (the card is out of flow; the dotted-underline affordance is paint-only), no interference with dragging, and switching `简 / 繁 / EN` while a popover is open re-renders its copy in place and re-clamps it — without reloading the page, re-running Wasm, or losing editor text, playback cursor or dragged node positions. No exam or curriculum labels appear in any copy.

## Quick start

Requirements: **Node 22+**.

```bash
npm ci
npm run dev          # http://localhost:5173
npm test             # 45 checks: engine + glossary/positioning (vitest)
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
| `src/glossary.ts` | Hover glossary source of truth: 12 trilingual entries (`GlossaryId = NodeId \| 'mysql-connect' \| 'get' \| 'post' \| 'cookie'`), `glossaryTitle()` (name · English term) and the pure viewport-clamping `placeGlossary()` shared by the UI and unit tests. |
| `src/components/GlossaryProvider.tsx` | One delegated provider for every glossary popover: dwell timer, pointer/focus/keyboard listeners, drag-aware dismissal, single `document.body` portal card, re-measure and re-clamp when the language or copy height changes. |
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

- **Unit tests** — `npm test`: **45 passed** (vitest): 31 engine checks on the real wasm module (all five presets, deterministic fold / step-back equivalence, empty-username guard, wrong DB password, SQL injection stored as data, tolerant parser cases, friendly runtime errors, warnings, functions and loops, trilingual engine copy) plus 14 glossary checks (all 12 entries complete in three languages, title dedupe, natural Traditional Chinese terminology, no exam labels, safe `isGlossaryId`, and `placeGlossary()` clamping/flipping across viewport edges including a full sweep).
- **End-to-end smoke test** — `tests/e2e_smoke.py` (Playwright + headless Chromium) runs the **production build served from a sub-path** (`/php-flow-studio/`) and checks **152 assertions**:

```bash
npx vite build
mkdir -p .preview/php-flow-studio && cp -r dist/* .preview/php-flow-studio/
python3 -m http.server 4173 --directory .preview &
STUDIO_URL=http://127.0.0.1:4173/php-flow-studio/ E2E_SHOTS=.tmp/e2e python3 tests/e2e_smoke.py
```

It covers: live preview actors, Run to completion at 2× (18 steps), MySQL row insertion, cookie jar, session vault, SQL capsules, variable pills, Step Back restoring earlier states (actors disappear again), Reset, step-forward, wrong DB password (blocked gate, failed connection, halted response), empty username (stops after 6 steps, no DB actor), prepared-statement injection staying literal data, typing incomplete `new mysqli(` (spawns MySQL + hints) then fixing it, bidirectional line ↔ node linking, dragging + position persistence + Auto-layout, the trilingual switcher (简 / 繁 / EN copy for header, presets, actors, dock and explainer; natural Traditional terms; PHP code unchanged; TTL localisation), zero layout shift across all three languages (geometry of header controls, all 8 actors, editor, stage, dock and explainer compared before/after each switch), single-row top bar, `zh-Hant` persistence across reload, legacy `zh` → `zh-Hans` migration, 0.25× vs 2× pacing, live-preview off/on, hover glossary popovers (measured dwell ≈ 400 ms, content for all 12 concepts across 12 stage triggers + 2 drawer chips, single portal card, quick-sweep silence, `Escape`, keyboard `:focus-visible`, drag-aware dismissal without blocking the drag, zero layout shift while open, viewport clamping at the right edge and on a 390 px phone, in-place 简/繁/EN copy swap mid-run with code / step cursor / dragged node preserved and no reload, no exam labels), responsive 1024/390 layouts, zero console errors / page errors / failed requests.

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
| Top-right `简 / 繁 / EN` pill localizes the whole interface; PHP code unchanged | E2E J1–J10; engine test "trilingual engine copy" |
| Zero layout shift: single-row top bar, stable actor nodes, stable dock/explainer | E2E J11–J13 (max rect delta ≤ 0.6 px; top bar height 62 px, no overflow) |
| Language persists; legacy `zh` maps to `zh-Hans` | E2E J14–J17 |
| Hovering actor headers and key terms opens a glossary card after ~350–450 ms | E2E N1–N17 (dwell measured inside the page; 12 stage triggers + `$_GET` / `$_POST` chips) |
| Fast sweeps never flash popovers; a node drag dismisses instantly without breaking the drag | E2E N10–N11, N19–N21 |
| Popovers stay inside the viewport near edges and cause zero layout shift | E2E N6–N7, N23 (rect delta 0), N31, N36–N37; unit tests for `placeGlossary()` |
| 简 / 繁 / EN updates glossary copy in place — no reload, no engine rerun, no lost editor text / cursor / dragged nodes | E2E N27–N34 (positioned at step 5 with a dragged node) |
| No exam or curriculum labels anywhere in the UI | E2E N35; unit test scanning every glossary string |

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
