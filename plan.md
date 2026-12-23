# PHP Flow Studio — Implementation Plan

> Status: initial hypothesis, written before application code. If implementation reveals a cleaner abstraction, the change and its trade-off are recorded in the Decision log at the bottom.

## 1. Goal

A standalone, zero-backend web app that turns a beginner's PHP + MySQLi code into a live, draggable visual theater:

- **Left:** a friendly PHP editor (syntax highlighting, line numbers, execution spotlight, inline variable pills) plus 5 ready-to-run presets and a collapsible simulated-client inputs drawer.
- **Right:** an interactive node canvas (React Flow) whose actors — Browser, PHP Server, Validation Gate, Sanitization Filter, Session Vault, MySQL Database, SQL Blueprint, HTTP Response — appear as the learner types and animate as the script runs.
- **Bottom:** transport controls (Run / Pause / Step Back / Step Forward / Reset), speed (0.25×–2×), a live-as-you-type toggle, and a plain-language explainer (EN / 中文) with tips.

Everything runs client-side and ships as a static build (Vite base `./`) that works on GitHub Pages or any static host.

## 2. Engineering principles

**Core axiom:** *Humans declare intent and guarantees; the engine handles the messy work.*

1. **Complexity sinking** — incremental PHP lexing/parsing, deterministic execution tracing, in-memory SQL table simulation and layout math live inside a small, pure engine layer; UI components only read immutable results and stay declarative.
2. **Intent & guarantees over mechanics** — the engine exposes a few strong invariants instead of procedural glue:
   - `analyze(code, inputs)` is **total**: it never throws, always returns a result with friendly parse hints and the partial preview it could recover.
   - The graph at any cursor is a **pure fold** of the immutable trace: step back / reset / scrub / speed changes can never desynchronise state.
   - Playback reads a trace; it never re-executes user code.
   - Parse/runtime errors are data (hints, error steps), never uncaught exceptions.
   - Dragging is GPU-composited transforms and never re-runs the engine.
3. **Structural elevation** — when special cases pile up (e.g., "incomplete mysqli(", "gate with two guards", "setcookie before any output"), fix the abstraction (tolerant parser soft-closes, gate = list of checks, headers warning helper) instead of patching symptoms.
4. **Zero-cost aesthetics** — small structs, immutable trace, memoised selectors, CSS transforms/opacity animations; beauty and 60 fps are the same budget.
5. **Minimalism & transparency** — few modules, one JSON contract, the engine build is a single readable C++ file; timing and engine provenance are surfaced in the UI.

**Sensibility principle (感性原则):** these are contextual defaults, not rigid rules — leave room for craft, warmth and teaching judgment (e.g., hand-written copy and node illustrations beat generic components).

**Circuit-breaker:** priority is **Proposal (intent) → actual code & engineering principles (fact) → `plan.md` (initial hypothesis)**. If this file conflicts with reality, forces hacks, or a cleaner design emerges: pause, note the flaw here, update the plan, then continue.

## 3. Architecture — where the complexity lives

```
┌────────────────────────── Browser (static, GitHub Pages) ──────────────────────────┐
│  React UI  ──reads──▶  store (zustand)  ◀── pure graph fold ──  immutable trace    │
│      │                        ▲                                                     │
│      └── debounced code/inputs┘                                                     │
│                               │                                                     │
│  thin TS bridge (src/engine/wasm.ts)  ── JSON over C ABI ──▶  C++20 core (.wasm)   │
│                                                              • tolerant PHP lexer   │
│                                                              • recursive-descent    │
│                                                                parser + recovery    │
│                                                              • deterministic trace │
│                                                                VM + mock MySQL      │
│                                                              • preview structure   │
│                                                              • bilingual explainer │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### 3.1 C++20 → WebAssembly performance core (`native/php_engine.cpp`)

- One self-contained C++20 translation unit (std::string/vector only, `-fno-exceptions -fno-rtti`), compiled with wasi-sdk clang++ to `--target=wasm32-wasi` (reactor model, no WASI I/O imports needed in practice; the TS loader provides a tiny WASI shim).
- Single C ABI export: `const char* engine_analyze(const char* code, const char* inputsJson)` returning a UTF-8 JSON document (pointer valid until next call). Allocation via exported `malloc/free`; memory growth supported.
- Owns the hot path: tokenizer, tolerant parser, static structure scan, execution trace VM, in-memory `users` table / prepared-slot simulation, bilingual explanations, preview graph + base graph + line→node map.
- Why Wasm: deterministic, isolated engine with sub-millisecond re-analysis (no GC pauses while typing), one JSON contract on both sides, and a static asset that ships next to the Vite bundle. If the core ever turns out slower than the JS boundary cost for our input sizes, the contract is narrow enough to swap — but there is **one** engine implementation (no duplicated TS fallback to drift out of sync).
- Build: `scripts/build-wasm.sh` → `src/wasm/php_engine.wasm` (committed artifact for zero-toolchain local builds); GitHub Actions rebuilds it from source with wasi-sdk before `npm run build`, so the deployed core is compiled in CI.

### 3.2 TypeScript engine layer (thin, typed, pure)

- `src/engine/wasm.ts` — instantiate the .wasm (fetch in browser, bytes in tests), marshal code + inputs JSON, `JSON.parse` to typed `EngineResult`, measure timing.
- `src/engine/types.ts` — TypeScript mirror of the JSON contract (AST not exposed; Trace, actions, node data, inputs).
- `src/engine/graph.ts` — `applyStep/applySteps(base, steps, cursor)` pure reducer over visual actions; `buildLineIndex(lineMap)`.
- `src/engine/layout.ts` — actor default positions + auto-layout math (small constant table in TS; pure data, no engine coupling).
- `src/engine/presets.ts` — 5 example programs + default client inputs.

## 4. Repository layout

```
php-flow-studio/
├─ plan.md                     ← this file
├─ README.md                   ← live URL, quick start, architecture, deploy steps
├─ index.html
├─ package.json / package-lock.json
├─ vite.config.ts              ← base: './' (repo-subpath safe)
├─ .github/workflows/deploy.yml← wasi-sdk build → Vite build → GitHub Pages
├─ public/.nojekyll
├─ native/php_engine.cpp       ← C++20 Wasm core (lexer, parser, trace VM, SQL, explainer)
├─ scripts/build-wasm.sh       ← reproducible wasi-sdk build
├─ src/
│  ├─ main.tsx / App.tsx / index.css
│  ├─ engine/                  ← wasm.ts bridge, types.ts, graph.ts, layout.ts, presets.ts
│  ├─ wasm/php_engine.wasm     ← committed build artifact (+ optional .sha256)
│  ├─ state/store.ts           ← zustand store (code, inputs, trace, cursor, speed, layout…)
│  ├─ components/
│  │  ├─ Header.tsx, EditorPane.tsx, CodeEditor.tsx, InputsDrawer.tsx
│  │  ├─ FlowCanvas.tsx, FlowEdge.tsx
│  │  ├─ nodes/*.tsx            ← 8 custom node cards
│  │  ├─ BottomDock.tsx, ExplainerCard.tsx, Toast.tsx, Icons.tsx
│  └─ lib/…
└─ tests/engine.test.ts        ← vitest: wasm engine, reducer, presets, resilience
```

## 5. Parser strategy (inside the C++ core)

A **tolerant recursive-descent parser for the teaching subset**, not a full PHP parser:

- Supported: `$vars`, `$_GET/$_POST/$_SESSION/$_COOKIE/$_SERVER` indexing, string/number/bool/null, double-quoted interpolation, arrays, `??`, `.`, arithmetic, comparisons, `&&/||/!`, ternary, assignment (incl. `.=`), `echo`, `if/elseif/else`, `while` (budgeted), user `function` + `return`, `new mysqli(...)`, method calls `prepare/bind_param/execute/query/close`, property read `connect_error`, builtins (`trim`, `htmlspecialchars`, `session_start`, `setcookie`, `die/exit`, `empty`, `isset`, `time`, `strlen`, `strtolower`, `strtoupper`, `strip_tags`, `ltrim`, `rtrim`, `intval`, `is_numeric`).
- Tolerance rules:
  - missing `)`/`]`/`}` at EOF soft-closes the construct (so `$conn = new mysqli(` still yields a MySQL actor in preview);
  - missing `;` at a line break inserts an implicit terminator;
  - an unparseable statement records a friendly hint and skips to the next `;` / `}` boundary;
  - unterminated strings are accepted with a hint; unknown constructs (`foreach`…) get a "not simulated yet" hint, never a crash.
- Errors are collected as `{ line, message, friendly }`; the parser never throws.

## 6. Trace / IR schema

`analyze(code, inputs)` returns one JSON document:

```ts
type VisualAction =
  | { type:'spawn'; node:NodeId; data:NodeData }
  | { type:'update'; node:NodeId; data:Partial<NodeData> }
  | { type:'connect'; edge:EdgeVisual }
  | { type:'patchEdge'; edge:string; patch:Partial<EdgeVisual> }
  | { type:'packet'; edge:string; label?:string; tone?:Tone; direction?:'forward'|'back' }
  | { type:'toast'; tone:'ok'|'error'|'info'; title:string; detail?:string };

interface TraceStep {
  line: number;              // 1-based source line
  kind: 'assign'|'guard'|'die'|'echo'|'connect'|'prepare'|'bind'|'execute'|'query'|'session'|'cookie'|'close'|'branch'|'loop'|'return'|'done'|'error';
  nodes: NodeId[];           // actors touched (active glow, lineMap)
  actions: VisualAction[];   // atomic visual actions applied at this step
  explain: { en: string; zh: string };
  tip?: { en: string; zh: string };
  writes: { name: string; value: string }[];  // variable pills for this line
}

interface EngineResult {
  parseErrors: { line:number; message:string; friendly:string }[];
  base:    { nodes: BaseNode[]; edges: EdgeVisual[] };   // browser + server + http edge
  preview: { nodes: NodeState[]; edges: EdgeVisual[] };  // standby actors from static scan
  trace:   { steps: TraceStep[] };
  lineMap: Record<number, NodeId[]>;
}
```

- **Runtime state (in core):** local vars (scope stack), superglobals, session vault (PHPSESSID), browser cookie jar, output buffer, mock MySQL (`users` table in memory), connections/statements, function table.
- **Inputs:** GET/POST maps from the Client Inputs drawer; edge toggles override them (`emptyUsername` → `POST.user = ""`, `wrongDbPassword` → MySQL 1045 access denied).
- **Errors:** parse hints mark editor lines and show in a strip; runtime errors become a terminal `error` step with a friendly explainer + toast.

## 7. Visual actor topology

Backbone (always present): `browser` → `server` via the `http` edge (packets travel both ways).

| Actor | Spawned by | Edges |
|---|---|---|
| `browser` (URL bar, form payload, cookie jar) | always | `http` |
| `server` (PHP Server) | always | `http` (in), `gate-server`, `db-link`, `prepare-link`, `response-link` |
| `gate` (validation gate, list of checks) | first guard `if` containing `die` | `gate → server` |
| `filter` (sanitization halo, raw → clean) | `trim()` / `htmlspecialchars()` | — (halo card) |
| `session` (vault, PHPSESSID, key/value slots) | `session_start()` / `$_SESSION` | — |
| `mysql` (cylinder + live `users` table) | `new mysqli(...)` | `server → mysql`, `sql → mysql` |
| `sql` (blueprint, `?` slots, shield, bound capsules) | `$conn->prepare(...)` | `server → sql`, `sql → mysql` |
| `response` (200 OK / browser output) | first `echo` / `die` message | `server → response` |

`setcookie()` animates a cookie badge **backwards** along the `http` edge into the browser's cookie jar (no extra actor needed); `session_start()` also drops `PHPSESSID` into the jar. Live preview (debounced) builds the same actors in a "standby" state from the static AST scan, so typing `new mysqli(` immediately shows the MySQL node. Node positions live in a layout map (defaults + user drags); **Auto-layout** resets them and calls fit-view.

## 8. Playback & state model

- Store (zustand): `code`, `presetId`, `inputs`, `language`, `liveMode`, `speed`, `cursor` (`-1` = idle/preview), `playing`, `engine` result, node positions, selection/spotlight.
- Debounced `analyze` (~180 ms) on code/inputs changes resets playback to preview; editing while playing pauses.
- `Run` sets `cursor = 0` and starts a self-rescheduling timer: `stepMs = BASE_MS / speed` (`BASE_MS = 950`). Changing speed mid-play re-times the next tick immediately. `Pause`, `Step Forward/Back`, `Reset`, timeline scrubbing are pure cursor updates.
- Node "active" glow = `step.nodes`; packets/toasts are ephemeral effects of the current step.
- **Bidirectional linking:** hovering a line spotlights its node(s) from `lineMap`; clicking a node derives its source lines from `lineMap` and highlights + scrolls to them.

## 9. UI / design direction

Dark "control-room theater" aesthetic: ink-indigo background, aurora glow behind the canvas, dot-grid stage, glass panels, Space Grotesk + JetBrains Mono (bundled via @fontsource, no runtime font CDN). Each actor has its own accent (browser sky, server violet, mysql amber, sql rose, session emerald, gate pink, filter cyan, response lime) and a bespoke mini illustration (cylinder table, vault, blueprint slots, shield). CodeMirror 6 custom PHP stream highlighter + line decorations for execution spotlight, variable-pill widgets, error squiggles, linked-line highlight. Layout: header / split main (editor ~42% + stage ~58%) / bottom dock; responsive stack under 1080 px. Hand-written CSS with design tokens (no Tailwind plugin needed). The header/footer surfaces engine provenance: "C++→Wasm · 0.4 ms".

## 10. Cloud build & deployment

- Node 22 + Vite + TypeScript; `npm ci && npm run build` produces `dist/` with relative asset URLs (`base: './'`).
- Wasm core: `scripts/build-wasm.sh` uses wasi-sdk clang++ (`--target=wasm32-wasi -mexec-model=reactor`); artifact `src/wasm/php_engine.wasm` is committed so local `npm run build` needs only Node.
- GitHub Pages: `.github/workflows/deploy.yml` (checkout → setup-node → fetch wasi-sdk → `npm run build:wasm` → npm ci → build → configure-pages → upload-pages-artifact → deploy-pages), `.nojekyll` included, live URL recorded at the top of `README.md`.
- Verification without local PHP/MySQL: vitest engine suite + headless Chromium (Playwright) smoke run against the **production build served from a sub-path** (GitHub Pages style): zero 404s, zero console errors, drag + run + step + speed + presets + edge toggles.

## 11. Milestones

1. **M1 — Wasm engine core:** wasi-sdk build, tokenizer, parser, trace VM, SQL table, preview builder, bilingual explainer, 5 presets; vitest suite (parser resilience, full-flow trace, deterministic step-back, injection-as-data).
2. **M2 — Core UI loop:** split layout, CodeMirror editor, React Flow canvas with all 8 actors + edges/packets, bottom dock (run/step/reset/speed/explain), live preview.
3. **M3 — Full state & teaching ergonomics:** inputs drawer, sanitization/bind/execute animations, session/cookie flows, EN/中文 explainer, bidirectional linking, auto-layout, timeline.
4. **M4 — Verification & deploy:** production build, Playwright pass on sub-path, screenshots reviewed, GitHub Pages workflow + README, live static URL.

- **Trilingual switcher (简体 / 繁體 / English), added after the first deploy.** The C++ core now emits `{ en, zhHans, zhHant }` for every explanation, tip, parse hint, toast and packet label; UI copy lives in a typed dictionary (`src/i18n.ts`) plus per-preset title/subtitle strings; edge labels and cookie TTLs are mapped in the UI. Traditional Chinese is hand-written with natural computing terms (資料庫、伺服器、變數、預處理、驗證、工作階段、跳脫、權杖) rather than character conversion. The lower EN/ZH toggle was removed in favour of one top-right `简 | 繁 | EN` pill.
- **Zero-layout-shift mechanics.** Measured first: CJK fallback font metrics changed localized text line boxes and made nodes 1–4 px taller and the preset button 2 px taller between EN and 简. Fix: fixed widths for brand / preset picker / action buttons / language pill with `white-space: nowrap`, explicit `line-height` (and fixed heights where useful) on every localized text element, fixed 112 px explainer height (verified 0 px overflow across 18 steps × 3 languages), fixed 50 px hints strip, and a compact mobile rule (≤ 520 px). Result: rect deltas are 0 across EN ↔ 简 ↔ 繁 for header, all 8 actors, editor, stage, dock and explainer.
- **Language persistence & compatibility.** `localStorage` keeps `'zh-Hans' | 'zh-Hant' | 'en'`; `normalizeLanguage()` maps legacy `'zh'`/`'zh-CN'` to `'zh-Hans'` and `'zh-TW'/'zh-HK'` to `'zh-Hant'`. `<html lang>` and `document.title` follow the selection; preset switches keep the current language.

- **Hover glossary popovers (added after the trilingual release).**
  - *Data:* `src/glossary.ts` is the single source of truth: `GLOSSARY: Record<GlossaryId, { title: Bi; term: string; body: Bi; contrast: Bi; tone: Tone }>` for 12 concepts. `GlossaryId = NodeId | 'mysql-connect' | 'get' | 'post'`, so every stage actor is forced by the type system to own an entry. Pure helpers: `glossaryTitle(entry, lang)` → `localized name · canonical English term` (collapsed when identical, e.g. `伺服器工作階段 · Session`), and `placeGlossary(anchor, card, viewport, margin, gap)` → viewport-clamped `{ left, top, placement }`.
  - *Triggers:* plain `data-gloss="<id>"` + `tabIndex=0` via `glossAttrs(id)` on existing text nodes — all 8 actor headers (derived from the actor `type`), Browser URL bar (`get`), Form body (`post`), Cookie jar (`cookie`), MySQL status chip (`mysql-connect`), Client inputs `$_GET` / `$_POST` chips. No wrapper markup, no per-node state, no React re-render on hover.
  - *Overlay:* a single `GlossaryProvider` at the app root delegates `pointerover/pointerout/focusin/focusout` on `document` and `pointerdown/pointerup/keydown/wheel/scroll/resize` on `window`/`document` (capture). 400 ms dwell (180 ms for keyboard `:focus-visible`) before opening; immediate close on leave, blur, `Escape`, `pointerdown` (drag start), wheel, scroll, resize. One `createPortal` card mounted on `document.body` (`position: fixed; z-index: 300; pointer-events: none; role="tooltip"`), `aria-describedby` wired while open; the card re-measures in `useLayoutEffect` before paint, re-clamps when the language changes, and a store subscription closes it if its trigger unmounts (stepping past an actor, preset switch).
  - *Invariants:* portal + paint-only affordance (`text-decoration: underline dotted`, `cursor: help`) → zero layout shift; `pointer-events: none` + capture `pointerdown` → drags and clicks are never obstructed; the card reads zustand `language` directly → switching 简/繁/EN while open re-renders copy in place without an engine run or playback reset; motion uses only `transform`/`opacity`; no exam or curriculum labels in any copy.

## 12. Risks / trade-offs

- **Wasm boundary cost vs. work size:** parsing a ~40-line program is microseconds in JS too; the Wasm core is justified by determinism, isolation and the performance-core direction, not by measured JS slowness. Mitigation: one JSON call per debounce; bridge timing shown in UI; no per-node calls into Wasm. If profiling shows the JSON boundary dominates, batch/compress before swapping the engine.
- **C++ toolchain in CI:** wasi-sdk 35 is downloaded (and cached) in the workflow before `npm run build:wasm`; local builds need only Node because `src/wasm/php_engine.wasm` is committed. The CI step is blocking: the deployed core is always freshly compiled from `native/php_engine.cpp`.
- **Canvas density:** 8 actors in ~920×700 world; fit-view zoom may shrink text. Mitigation: compact node bodies, default columns, 0.8–0.9 zoom.
- **Semantic shortcuts:** teaching subset (no references, no real objects beyond mysqli, headers warnings are simulated). Unknown constructs produce friendly hints, not silent wrong behavior.

## 13. Decision log

- **Engine language/runtime: C++20 compiled with wasi-sdk 35 clang++ to `wasm32-wasip1` (reactor), not Emscripten.** No Emscripten in the build sandbox, while a wasi-sdk tarball from GitHub worked immediately; the result is a single 466 KB wasm (137 KB gzip) with only four no-op WASI syscall imports, loaded by a ~60-line typed TS bridge. Compiled with `-fno-exceptions -fno-rtti`, `-O2`, `-Wl,--strip-all`; exports: `memory`, `_initialize`, `engine_analyze`, `malloc`, `free`. Measured cost after warm-up: ~0.4–1 ms per analyze (shown live in the editor footer).
- **One JSON export (`engine_analyze(code, inputsJson)`).** Chosen over many small ABI calls so one debounce = one boundary crossing; result is a static UTF-8 buffer owned by the core (valid until next call), inputs are parsed by a tiny in-core JSON reader. A TypeScript fallback interpreter was rejected on purpose: a second engine would drift out of sync; boot failure shows a friendly error screen instead.
- **Node data is emitted as JSON strings built directly by the C++ core** (`spawn` = full data, `update` = partial shallow merge, `connect` = full edge replace). Dropped the planned `patchEdge` action: edge updates simply re-`connect`. This cut reducer complexity and kept the JSON contract single-sourced in the core.
- **Context-free preview scan instead of a partial execution.** Live preview walks the AST (including inside function bodies) without side effects, so typing never mutates simulated state; standby actors (gate checks, sanitizer stages, SQL slots, pending cookies) share the same node-data shapes as runtime actors.
- **Gate = list of checks; guard detection = an `if` whose consequent contains `die`/`exit`.** Structural elevation after noticing the full preset has two guards (empty input + failed connection); one Gate actor accumulates checks instead of spawning per-if actors. The `gate-server` edge always reflects the latest check.
- **Cookie actor folded into the Browser cookie jar + a reverse packet on the `http` edge.** setcookie() still animates a cookie badge with TTL flying back, without adding a 9th actor and a long edge across the canvas; session_start() also drops PHPSESSID into the jar.
- **Hand-written CSS design system instead of Tailwind (proposed in the original brief).** The actor cards are bespoke illustrations; a single tokens-based stylesheet kept the bundle plugin-free and made the dark control-room look coherent. Trade-off: no utility classes for new markup; acceptable at this size.
- **Auto-fit:** @xyflow/react 13 changed `fitView({ padding })` from a fraction to a px/percentage value — discovered via measurement; now uses `padding: 22`. Fit runs on preview actor-set changes (first paint, preset switch, typing) with a delayed settle pass because node heights depend on fonts/data; it does not refit during playback.
- **Preset switch resets Client inputs to defaults** so each example starts from a predictable, runnable state; edge-case toggles still re-apply live via the debounced analyze.
- **Live preview off** shows only the Browser→Server backbone plus a hint; editing still recomputes the trace, so Run is instant.
- **Deployment:** GitHub Pages is live at https://dwwlsm.github.io/php-flow-studio/ via `.github/workflows/deploy.yml` (wasi-sdk rebuild → tests → Vite build → Pages, run 50953350965 succeeded), and a platform static deployment mirrors the same `dist/` at https://q5b9mm7hah976.space.mcode.cn. Both are built from the same source; the committed wasm + workflow keep the flow reproducible on any push to `main`.
- **Glossary popovers: one delegated provider + one portal, not per-node tooltip components.** Every trigger is just a `data-gloss` attribute on an existing text element, so actor nodes stay declarative and hovering never re-renders the React Flow canvas; a single fixed card in a `document.body` portal is clamped by the pure `placeGlossary` function (8 px viewport margins; below → above → the roomier side) and can never be clipped by canvas overflow or shift layout.
- **Glossary copy is authored in `src/glossary.ts` (typed `Bi`), not emitted by the C++ core.** It is static teaching copy rather than trace-derived output; keeping it in the typed data layer leaves the Wasm contract untouched and lets a language switch update an open popover in place. Traditional Chinese is written with natural HK terms (用戶端、伺服器端腳本、資料庫、資料表、記錄、欄位、主鍵、存在性檢驗、數據有效性檢驗、預備語句、SQL 注入、無狀態協定).
- **`GlossaryId` extends `NodeId`.** `ActorShell` applies `glossAttrs(type)`, so all eight actor headers are glossary-enabled automatically and adding an actor without an entry is a type error. `mysql-connect` lives on the MySQL actor's status chip (connection state) while the header carries the database concept; `get` / `post` also trigger from the Client inputs chips.
- **Dwell = 400 ms (hover) / 180 ms (focus-visible).** Inside the proposed 350–450 ms window: slow enough that sweeping across the stage never flashes cards, fast enough that a deliberate pause feels immediate. `pointerdown` suppresses scheduling until the next pointer-over, so dragging a node never pops a card.
- **Observed numbers (this environment):** vitest 45/45 (31 engine + 14 glossary/positioning); Playwright E2E 152/152 against the production build served from `/php-flow-studio/`; hover-glossary dwell measured at ~405 ms; zero layout-shift delta while a popover is open; 8 actors / 18 steps for the full preset at 2× (~8 s); step pacing 3.6 s at 0.25× vs ~0.45 s at 2×; zero console errors / 404s.


## 14. v2 — C++23 multi-database Learning Theater & Web Studio (`#/studio`)

> Added after the hover-glossary release. This section is the working hypothesis for v2; trade-offs found while implementing are appended to §14.8.

### 14.1 Routing & entry points
- Hash routes: `#/` (Learning Theater, default) and `#/studio` (Web Studio). `App.tsx` reads `location.hash` and listens for `hashchange`; `StudioApp` is lazy-loaded (`React.lazy` + dynamic `import()`), so the `#/` bundle never downloads the PHP-Wasm chunk or its wasm binary.
- The header gains a fixed-width settings gear (`[data-act="settings"]`, last item in `.topbar-actions`, so the top bar stays single-row and language switching stays zero-shift). Its popover holds: switch mode (Open Web Studio / Back to Learning Theater), Reset virtual database, Copy Studio link, editor font-size toggle. `#/studio` has its own slim top bar with the same `简 | 繁 | EN` pill and gear; its status bar also links back to the theater.

### 14.2 C++23 engine core (`native/php_engine.cpp`)
- Build switches to `-std=c++23` on the same pinned wasi-sdk 35 (clang 23; libc++ ships `<expected>`). C++23 is used where it clarifies the VM: `std::expected<T, E>` for tolerant SQL/parse helpers, `std::string_view::contains()` in the scanner/SQL classifier, `std::unreachable()` in exhaustive dispatch; `<print>` is not used (the reactor ABI returns JSON).
- **Instance-scoped connections.** `DbConn` becomes per-handle: `{ key, nodeId, host, user, db, connected, closed, errno, error, table, columns, rows }`. A connection created as `$conn = new mysqli(...)` gets `key = "conn"` and node id `mysql:$conn`; `$conn2 = new mysqli(...)` → `mysql:$conn2`. The assignment target is captured before the RHS is evaluated (pending key), so the node id is known at spawn time; anonymous `new mysqli(...)` keeps the legacy `mysql` id.
- **Edges.** `db-link:<key>` (server → `mysql:$key`), `exec-link:<key>` (sql → `mysql:$key`); anonymous connections keep `db-link` / `exec-link`. `edgeEnds()` parses the suffix so packets still highlight both endpoints. The single `sql` actor shows the most recently prepared/bound/executed statement; `PreparedStmt.conn` records the owning connection index, so `$stmt->execute()` routes its packet, writes and result set exclusively to the owning handle's tables.
- **MySQL node data** gains `var` (`"$conn"` or `""`) and `host`; existing fields (`database`, `table`, `columns`, `rows`, `status`, `error`) stay. The preview scanner mirrors the runtime: it keys preview databases by assignment variable, tracks `$stmt = $conn->prepare(...)` ownership, and emits one `mysql:$var` node + `db-link:<key>` edge per handle.
- **Broader syntax.** Low-precedence `and` / `or` (below `=`, matching PHP) so `$conn->connect_error and die(...)`, `... || die(...)` and `... or die(...)` short-circuit correctly with `die` as an expression. Added: `foreach (… as $v)` / `foreach (… as $k => $v)`, `for (init; cond; step)`, `switch/case/default`, `break`/`continue`, `++`/`--`, `$arr[] = …`, `count()`, `in_array()`, `header('Location: …')`, `http_response_code()`, and deterministic `password_hash()` / `password_verify()` in the VM. SQL in the VM grows to `SELECT … FROM … [WHERE …] [ORDER BY …] [LIMIT …]`, `UPDATE … SET … [WHERE …]`, `DELETE FROM … [WHERE …]` over the per-connection table, plus `$stmt->get_result()`, `$res->fetch_assoc()`, `$res->fetch_row()`, `$res->fetch_all()`, `$res->num_rows` and `while ($row = $res->fetch_assoc())`. `StepKind` gains `'header'`; `foreach`/`for` reuse `'loop'`, `switch` reuses `'branch'`.

### 14.3 Multi-database theater UI
- `FlowCanvas` maps dynamic node ids to the base React Flow component (`mysql:$conn` → `MysqlNode`) and passes `__focus` / `__multiDb` / `__dbIndex` flags. With one database the actor renders exactly as before. With 2+ databases each gets an accent stripe + identity pill (`$conn · localhost` emerald, `$conn2 · 129.23.12.23` sky, …) and **focus-expand**: only the active database shows its table; the others collapse to a compact pill (`$var · host`, status chip, `N rows` badge). Active = the database touched by the current step (most recent DB mention folded back from the cursor) or the user-selected node (clicking a collapsed database expands it; clicking the pane clears selection); in preview the first database is expanded.
- **Adaptive layout** (`src/engine/layout.ts`): `defaultLayoutFor(ids)` keeps today's coordinates for 0–1 database; for N≥2 it stacks databases in the right column (y = 140 + 252·i) and moves the Session vault below the last cylinder so edges never cross nodes.

### 14.4 Web Studio runtime (lazy, static-hostable)
- **PHP-Wasm choice: `@php-wasm/web-8-3@3.1.72` + `@php-wasm/universal@3.1.72` (WordPress Playground v3 runtime), imported directly instead of the `@php-wasm/web` umbrella.** `@php-wasm/web` depends on all 8 PHP-version packages; importing it would emit ~16 wasm binaries (≈300 MB) into `dist/`. The version package exposes `getPHPLoaderModule()` + `jspi()`; we call `loadPHPRuntime(loader, { phpWasmAsyncMode })` ourselves, so Vite emits only the 8.3 asyncify + jspi wasm (~18 MB each) and their loader chunks. Verified in headless Chromium from a static sub-path with **no COOP/COEP headers and no SharedArrayBuffer**: JSPI is chosen when available, Asyncify otherwise; both boot in ~0.6 s locally and ship `pdo_sqlite`, `sqlite3`, `session`, `openssl`, `mbstring` (and no `mysqli` extension, so the shim classes cannot clash). Vite config adds `assetsInclude: [/\.dat$/, /\.so$/, /\.la$/]` and `optimizeDeps.exclude: ['@php-wasm/web-8-3']` as upstream documents; `base: './'` keeps wasm URLs relative for GitHub Pages sub-paths. The Studio entry is a dynamic `import()` from `App.tsx`, so `#/` never fetches it.
- **User-code namespace.** PHP cannot override built-in functions such as `header()`/`setcookie()`/`session_start()`, and the web runtime has no `mysqli` class. Each project PHP file is compiled into `/app` with a one-line prefix: `<?php namespace StudioApp; use PDO; use PDOException; use DateTime; … ?>` (or placed after `declare(strict_types=1);`). The shim defines `StudioApp\mysqli`, `mysqli_stmt`, `mysqli_result`, `header`, `http_response_code`, `setcookie`, `session_start`, `session_destroy`, and aliases the three classes to the global namespace when those names are free. Original files stay untouched in IndexedDB/exports; only the VFS copies are prefixed.
- **Runner (`/internal/runner.php`)** per request: resets `StudioState`, injects `$_GET/$_POST/$_COOKIE/$_SERVER` from `/internal/req.json`, `chdir('/app')`, `require`s the compiled target, and a shutdown function writes `/internal/result.json` (status, headers, redirect, SQL log, session snapshot). User output is the script's stdout; PHP diagnostics (`display_errors=0`, `log_errors=1`) land on stderr and are parsed into `{file, line, severity, message}` for editor squiggles and the "What just happened" panel.
- **Request router (TS).** `navigate(method, url, post)` resolves the docroot file (`/` → `/index.php`), executes PHP through the runner, follows `Location` redirects (≤5 hops, logging every hop in one transaction), applies `Set-Cookie`/expiry to the JS cookie jar, and renders HTML in a same-origin `srcdoc` iframe after inlining `<link rel="stylesheet">` files from the project. Click and submit listeners inside the iframe call back into the router, so `<a href>` and `<form method="GET|POST">` work; static files (`.css`, `.js`, plain `.html`) are served directly.

### 14.5 Virtual MySQLi → SQLite → IndexedDB
- **SQLite per connection**: `new mysqli($host, $user, $pass, $db)` opens `/persist/dbs/<host>__<db>.sqlite` (PDO SQLite, exception mode) and records `{host, db}` in `/persist/dbs/_catalog.json`. Multiple hosts/databases are multiple files (`localhost__demo_app`, `129.23.12.23__demo_app`, …). MySQL DDL is normalised for SQLite (AUTO_INCREMENT → INTEGER PRIMARY KEY AUTOINCREMENT, INT(n)/TINYINT → INTEGER, DATETIME/TIMESTAMP → TEXT, NOW() → CURRENT_TIMESTAMP, ENGINE/CHARSET/KEY/UNIQUE KEY/ON UPDATE/COMMENT stripped); `NOW()` and `CONCAT()` are registered as SQLite functions.
- **Shim API**: `mysqli` (connect_error/errno, error/errno, insert_id, affected_rows, query, prepare, real_escape_string, set_charset, transactions, close), `mysqli_stmt` (bind_param with type letters s/i/d/b and by-ref values, execute, get_result, close), `mysqli_result` (fetch_assoc, fetch_row, fetch_array, fetch_all, num_rows, free). Every executed statement appends `{db, sql (template), params, action, rows, error}` to the request's SQL log.
- **Sessions & cookies**: `StudioApp\session_start()` uses `/persist/sessions.json` keyed by the `PHPSESSID` cookie (issued via a `Set-Cookie` header when new); `session_destroy()` removes the entry and expires the cookie. `setcookie()`/`header()` build real headers; the TS jar persists in IndexedDB and is replayed into `$_COOKIE` on the next request.
- **Persistence**: IndexedDB database `php-flow-studio-studio` holds `project` (files + tabs), `dbFiles` (binary snapshots of `/persist/dbs/*` + `sessions.json`) and `settings`. Restored into the VFS on boot; snapshotted back after every request. **Reset virtual database** deletes DB files in the VFS and IndexedDB; project files are untouched.
- **Inspector & schema export** run through `/internal/admin.php` (`inspect` → databases/tables/columns/rows; `query` → quick SQL runner; `schema` → original `CREATE TABLE` from the catalog or synthesised MySQL DDL + INSERTs). Export `.zip` uses a dependency-free STORE-method zip writer (crc32 + local headers + central directory) containing the project files + `schema.sql`.

### 14.6 Studio workspace (VS Code-inspired)
- Activity bar (Explorer / Database / Templates+Export) + collapsible sidebar; Explorer with file CRUD and the starter-project picker (Guestbook CRUD, Login & Session Dashboard, Dual-Database Sync Demo, Blank PHP + CSS); Database Inspector with tables, columns/PK, rows, SQL runner, Reset DB, Export schema.sql; center multi-tab CodeMirror 6 editor (PHP/HTML mixed, CSS, JS, SQL grammars; unsaved dots; Mod-S saves and reloads preview; error-line decorations; jump-to-line from the error list); right live preview (virtual address bar, back/forward/reload, desktop/mobile toggle, iframe); collapsible bottom panel (Requests & Redirects, SQL log, State snapshot, PHP errors); draggable sashes between sidebar/editor/preview and above the bottom panel; status bar (language, Ln/Col, DB status, back-to-theater link). Every label lives in `src/i18n.ts` (简/繁/EN, natural HK terms); switching language never reloads or resets Studio state because language stays in the shared zustand store.

### 14.7 Verification plan
1. Engine: `npm run build:wasm` (C++23), vitest for multi-DB (two connections, independent rows, statement ownership, close isolation), short-circuit `and/or die`, CRUD/result loops, arrays/foreach/for/switch, `header()`, password helpers; existing engine tests migrated where node ids changed.
2. Glossary/positioning tests (14) stay green.
3. Playwright E2E on the production build at `/php-flow-studio/`: existing theater checks + multi-DB checks + `#/studio` deep link: lazy-load check (`#/` loads no wasm), Studio boot, template load, preview render, form POST → DB row → redirect → session guard, SQL log, Inspector, reload persistence, language switch without reload/state loss, sash resize, export zip (download → Python `zipfile` validates entries incl. `schema.sql`), zero console errors/404s.
4. Deploy through GitHub Actions (wasi-sdk rebuild with `-std=c++23` → `npm test` → Vite build → Pages), then online smoke on the live URL.

### 14.8 Decision log (v2)
- **C++23 features used where they clarify the core:** `std::expected<SqlPlan, std::string>` for the new SQL planner (`planSql`), `std::string_view` `contains`/`starts_with` in edge-endpoint routing and SQL keyword tests, and `std::unreachable()` in the exhaustive `formatValue`/`execStmt` switches. The pinned wasi-sdk 35 (clang 23) compiles the 3.3k-line core with `-std=c++23 -O2 -fno-exceptions -fno-rtti`; the artifact grew from ~556 KB to ~713 KB and every existing engine test kept passing after migrating node ids.
- **Database handles are keyed by assignment variable, not by ordinal.** `$conn = new mysqli(...)` → node `mysql:$conn`, edges `db-link:conn` / `exec-link:conn`; `$pc = ...` → `mysql:$pc`. Unassigned `new mysqli(...)` keeps the legacy `mysql` / `db-link` / `exec-link` ids. The assignment target is captured as `pendingConnKey` before the RHS is evaluated so the spawn action already carries the final node id; the preview scanner mirrors the mapping and additionally tracks `$stmt = $conn->prepare(...)` ownership. All previous E2E/unit selectors were migrated from `mysql` to `mysql:$conn`.
- **Statement ownership routes execution, closing stays per handle.** `PreparedStmt.conn` decides which `exec-link:<key>` packet fires, which DbConn's tables receive INSERT/UPDATE/DELETE and where SELECT results come from; `close()` mutates only its own DbConn (status chip + edge label) and leaves other handles connected.
- **SQL subset in the trace VM is planned by a small `std::expected` planner plus a WHERE evaluator** (OR/AND/NOT, comparisons, LIKE, IN, IS [NOT] NULL, ORDER BY, LIMIT, parenthesis). One `sql` actor keeps showing the latest statement; every prepared statement emits its own `exec-link:<key>` so multiple databases stay wired to the blueprint.
- **Multi-DB stage: focus-expand + auto-collapse.** `activeDbId = selected DB node ?? last DB touched by the current step (folded back from the cursor) ?? first DB`. With ≥2 databases the inactive ones render a compact one-line body (`var · host`, `db / table`, `Rows: N` badge) and a per-index accent (emerald, sky, amber, pink, violet); clicking a collapsed node selects it and expands it. `defaultLayoutFor(ids)` keeps the classic coordinates for 0–1 database and stacks N databases at y = 140 + 252·i, moving the Session vault below the last cylinder. Single-DB previews/runtime are visually unchanged.
- **Sixth preset `dual-db` ("Dual-Database Sync")** exercises two connections, statement reassignment and closing only the local handle; it is the fixture for the multi-DB E2E checks.
- **Browser PHP-Wasm: `@php-wasm/web-8-3@3.1.72` + `@php-wasm/universal@3.1.72`, loaded through `loadPHPRuntime(loader, { phpWasmAsyncMode })` instead of the `@php-wasm/web` umbrella.** The umbrella depends on all eight PHP-version packages (≈300 MB of wasm in `dist`); our direct path lets Vite emit only PHP 8.3 (asyncify 18.3 MB + jspi 18.1 MB, plus the unused intl `.so` assets the package statically references). Verified in headless Chromium from a static sub-path with **no COOP/COEP and no SharedArrayBuffer**: JSPI is chosen when present, Asyncify otherwise; both boot cleanly. `vite.config.ts` adds `assetsInclude: [/\.dat$/, /\.so$/, /\.la$/]` and `optimizeDeps.exclude: ['@php-wasm/web-8-3']`.
- **User code is compiled into `namespace StudioApp` in the VFS.** The web PHP build has no `mysqli` extension, but PHP still cannot redeclare built-in functions (`header`, `setcookie`, `session_start`), so each project PHP file gets a one-line prefix (`<?php namespace StudioApp; use PDO; ... ?>`, placed after `declare(strict_types=1);` when present) that makes those calls resolve to the shim while global functions/constants still fall back to PHP. The shim aliases `StudioApp\mysqli`/`mysqli_stmt`/`mysqli_result` to the global names when they are free. IndexedDB, the editor and exports always keep the user's original source.
- **Virtual MySQLi is PDO SQLite (one file per host+db) behind a hand-written shim.** `mysqli`/`mysqli_stmt`/`mysqli_result` implement prepare/bind_param (by-ref, type letters)/execute/get_result/fetch_assoc/fetch_row/fetch_array/fetch_all/num_rows/insert_id/affected_rows/query/real_escape_string/close; MySQL DDL is normalised for SQLite (AUTO_INCREMENT, INT(n), TINYINT, DATETIME/TIMESTAMP/DATE → TEXT, ENUM, ENGINE/CHARSET/KEY/UNIQUE KEY/ON UPDATE/COMMENT); `NOW()` and `CONCAT()` are registered as SQLite functions. Every statement is logged with db, template, params, rows and error.
- **Runner + shutdown result file.** `/internal/runner.php` resets `StudioState`, injects `$_GET/$_POST/$_COOKIE/$_SERVER/$_FILES`, `chdir('/app')` and requires the compiled page; stdout is the response body and a shutdown function always writes `/internal/result.json` (status, headers, queries, session, fatal) — so `exit`, `die` and fatal errors are all captured. PHP diagnostics are parsed from stderr into `{file,line,severity,message}` for the editor + errors panel; failures map the hop status to 500.
- **Sessions & cookies are real headers.** `StudioApp\session_start()` loads/stores `/persist/sessions.json` by the `PHPSESSID` cookie and emits `Set-Cookie`; `session_destroy()` clears the entry and expires the cookie; `setcookie()`/http_response_code()/header('Location') build real headers that the TS router applies to a JS cookie jar persisted in IndexedDB. Redirects are followed (max 5 hops) and logged as one transaction (`POST /login.php 302 Redirect → GET /dashboard.php 200`).
- **Preview iframe is a CSP-locked same-origin `srcdoc`.** Local stylesheets/scripts are inlined and every other `<link>`/missing script is dropped; CSP `default-src 'none'; style-src/script-src 'unsafe-inline'; form-action 'none'` guarantees zero stray network requests. Click/submit listeners are attached by the parent on load and use **duck-typed** element access — events come from the iframe realm, so parent-realm `instanceof` failed silently and blocked form interception during the first probe. The `<base href="about:srcdoc">` idea was dropped because CSP `base-uri 'none'` rejected it (fixed by removing the tag).
- **Persistence layout (`php-flow-studio-studio` IndexedDB):** `kv.project` (files, fileOrder, folders, openTabs, activeTab, templateId), `kv.cookies`, and `dbFiles` (binary snapshots of `/persist/dbs/*.sqlite` + `/persist/sessions.json`, restored into the VFS on boot and written back after every request/admin call). Resetting the virtual database clears `dbFiles` + live VFS files and notifies the runtime through a tiny listener registry, so the settings gear can reset without loading PHP-Wasm.
- **Editor rebuilt per file/template.** CodeMirror 6 views are recreated when `activeTab`, content presence or `editorEpoch` changes; `editorEpoch` was added after noticing that switching from the guestbook to the login template kept the same active path `/index.php` and therefore left stale text in the editor.
- **C++ engine bugs found by the new tests and fixed:** (1) `for` init/step expressions and `foreach` subjects were evaluated with an empty step stack → `writeVar/pushAction` touched `stack.back()` and trapped the wasm instance; fixed with a `evalSilent()` throwaway step context. (2) `foreach ($rows as $k => $v)` stored variables in syntactic order while the VM treated slot 0 as the value; the parser now stores `[value, key]`. (3) `++/--` needed an `EK::Unary` evaluation branch (post/pre), restored together with an accidental splice that had dropped three switch cases. (4) `resolveUrl('?edit=3', ...)` treated query-only links as relative paths; fixed in `url.ts`.
- **Observed numbers (this environment):** vitest **65/65** (53 engine + 12 studio helper/zip/schema/compile/copy checks); Playwright E2E **200/200** on the production build at `/php-flow-studio/` (152 from the theater/glossary suite + sections O/P/Q: 12 multi-DB + 8 settings/routing/lazy-load + 28 Studio); Studio boots in ~2.2 s locally (lazy chunk + wasm) with 0 console errors; guestbook POST → 302 → GET round-trip 8 ms + 6 ms in the router; `dist/` ≈ 51 MB (36 MB of wasm + 13 MB intl assets + app chunks) while `#/` still loads only the 223 KB main entry.

## 15. v3 — Multi-project workspaces, stale-chunk recovery & dark-mode caret

> Working hypothesis written before implementation (proposal §2 asks for the plan first). Trade-offs found while building are appended to §15.7.

### 15.1 IndexedDB schema v2 & migration (`src/studio/runtime/persistence.ts`)

`php-flow-studio-studio` moves from version 1 to version 2. New object stores are created in `onupgradeneeded`; the legacy `kv` and `dbFiles` stores stay in place so migration can read them once:

| store | key | value |
|---|---|---|
| `projects` | project id (`p_<time><rand>`) | `ProjectRecord { id, name, createdAt, updatedAt, files, fileOrder, folders, openTabs, activeTab, templateId }` |
| `projectDb` | project id | `Record<"/persist/…", Uint8Array \| string>` — that project's `/persist/dbs/*.sqlite`, `_catalog.json` and `sessions.json` snapshot |
| `kv` | `activeProjectId`, `cookies:<projectId>` | active project pointer; per-project browser cookie jar |
| `kv` / `dbFiles` (legacy, v2) | `project`, `cookies`, snapshot paths | read once for migration, then cleared |

- **Migration (first boot after upgrade).** When `listProjects()` is empty, `loadLegacyWorkspace()` reads the v2 `kv.project`, `kv.cookies` and all `dbFiles` rows. A valid legacy project becomes one saved project named after its template (`guestbook-app`, `login-app`, `dual-db-app`, `untitled-php-app` for blank), with the legacy DB snapshot copied into `projectDb[id]` and the cookie jar into `kv["cookies:" + id]`; the legacy keys/store are cleared afterwards so the migration cannot duplicate. With no legacy data, first-run creates the Guestbook starter as `guestbook-app` (same first impression as v2). If `activeProjectId` is missing or dangling, the most recently updated project wins.
- **Writes are serialised** through one promise chain so a debounced autosave can never overtake a project switch or a DB snapshot write.
- `resetVirtualDatabase()` (settings gear in either mode) now clears `projectDb[activeProjectId]` + live VFS files of the active project only; other projects keep their rows. `resetVirtualDatabase` stays valid without loading PHP-Wasm (it reads the active id from `kv`).

### 15.2 Runtime & store isolation

- `StudioRuntime.ensureLoaded()` only boots PHP and writes the internal shims; it no longer restores a global snapshot. `activateProject(id, snapshot)` sets the current project id, removes live `/persist/dbs/*` and `/persist/sessions.json`, then writes the snapshot into the VFS. `persistDb()` saves to `saveProjectDb(this.projectId, entries)`. `syncProject()` already diffs by content, so switching projects re-syncs `/app` automatically.
- Store gains `projectId`, `projectName`, `projects: ProjectSummary[]` and `newProject: { templateId }` (dialog state). Switching/creating resets every transient field that belongs to a project: `files/fileOrder/folders/openTabs/activeTab/templateId/dirty`, `editorEpoch`, preview `url/doc/history/histIndex`, `transactions`, `sqlLog`, `session`, `cookies`, `errors`, `dbInfo`, `jump`. Cookies are per project (`kv["cookies:" + id]`); sessions live in `/persist/sessions.json` inside the project snapshot, so a login in Project A never appears in Project B.
- Actions: `openNewProjectDialog(templateId?)`, `closeNewProjectDialog()`, `createProject({ name, templateId })`, `switchProject(id)`, `renameProject(id, name)`, `duplicateProject(id)` (clones files + DB snapshot + cookies into a new project and switches to it), `deleteProject(id)` (refuses the last remaining project; deleting the active one activates the most recently updated survivor), `importProjectZip(file)` (optional, stored as a new project with a fresh DB). `loadTemplate(id)` (overwrite-in-place) is removed: every starter entry point opens the New Project dialog preset to that template, so starters only ever clone.
- Pure helpers live in `src/studio/projects.ts` (`defaultProjectName`, `uniqueProjectName`, `recordFromTemplate`, `summaryOf`) so the logic is unit-testable without IndexedDB.

### 15.3 Top bar, project switcher & New Project dialog

- `StudioTopBar`: brand · project switcher (`[data-act="project-switcher"]`, active name + chevron) · `+ New Project` (`[data-act="new-project"]`) · subtitle · Save & run · `简 | 繁 | EN` · settings gear. The switcher popover lists **MY PROJECTS** (switch / rename inline / duplicate / delete with inline confirm) and, behind a separator, **STARTER EXAMPLES** (Guestbook, Login & Session, Dual-Database Sync, Blank — each opens the dialog preset to that template). Nothing here overwrites a saved project.
- `NewProjectDialog` (modal, `data-dialog="new-project"`): name field (default `untitled-php-app`, or the template default when opened from a starter, always made unique), four template radio cards (Blank PHP + HTML + CSS first, then the three starters), inline duplicate-name validation, Cancel / Create (`data-act="create-project"`). Enter submits, Escape cancels.
- Blank template becomes a genuinely minimal `index.php` + `style.css` pair (heading + hint, no loop/date demo).
- Responsive rules: ≤900px hide the subtitle, ≤860px hide brand words (keep the mark), ≤620px collapse Save & run to its icon and `+ New Project` to its short label, ≤520px shrink the language pill and cap the switcher at ≈92px with ellipsis. All localized widths are fixed so `简 / 繁 / EN` never shift or wrap.

### 15.4 Stale-chunk recovery

- `src/bootGuard.ts`: `isStaleChunkMessage()` recognises Vite/dynamic-import failures (`Failed to fetch dynamically imported module`, `Importing a module script failed`, `error loading dynamically imported module`, `Loading chunk … failed`, `Unable to preload CSS`, `vite:preloadError`), plus stale asset fetches (engine/App 403/404 when an old cached `index.html` points at deleted hashed files). `staleReloadDecision(message, alreadyTried)` is pure and unit-tested. The DOM wrapper `recoverFromStaleChunk()` reloads **once per session** guarded by `sessionStorage['php-flow-studio:stale-chunk-reload']`; if the flag is already set it gives up so a still-broken deploy can never loop.
- `main.tsx` installs a `vite:preloadError` listener before anything else, and its boot catch now separates the engine phase from the App-chunk phase. A stale/network failure calls `recoverFromStaleChunk`; after the guarded reload has been spent, the boot screen shows a localized, accurate message (new deployment / cached files / network) with a Reload button — never the misleading "WebAssembly engine failed" text for a chunk error. Genuine engine failures keep a localized engine message.
- The lazy Studio route in `App.tsx` is wrapped in an error boundary. Its `componentDidCatch` calls the same guard (so a stale `StudioApp-*.js` triggers one reload while keeping `#/studio` in the hash); when the reload is already spent it renders the localized cache/network fallback with a Reload button.

### 15.5 Dark-mode editor caret, selection & active line

- Measured before the fix: Studio's CodeMirror had no `EditorView.theme`, so it used the light base theme — `.cm-cursor` was `1.2px solid black` and `caret-color: black`. The theater caret was already amber 2px, but its selection lost to CodeMirror's base `&dark` rule (computed `rgb(34, 51, 51)`), so the selection was barely visible.
- Both editors now declare a dark CodeMirror theme explicitly (`{ dark: true }`): `.cm-cursor, .cm-dropCursor` → `2px` `#F8FAFC` (bright blue-white), `.cm-content` `caret-color: #F8FAFC`, selection layer background `rgba(56, 189, 248, 0.32)` with a selector specific enough to beat the base theme, active line `rgba(56, 189, 248, 0.08)`, active gutter tinted sky. Studio's CSS overrides are aligned to the same values (no `!important` on a near-invisible color).

### 15.6 Verification plan

1. Unit (vitest): project helpers (names/uniqueness/record cloning), boot guard (message detection + one-shot decision), zip import round-trip (if shipped), templates (minimal blank), i18n keys in 3 languages.
2. Playwright E2E on the production build at `/php-flow-studio/`: existing theater suite + P/Q (updated for dialog-based cloning) + new sections:
   - project top bar at 1440/768/390 across 简/繁/EN: switcher + `+ New Project` visible, single row, zero horizontal overflow, zero control-width shift;
   - create Blank project → `index.php` + `style.css`, empty DB, preview renders, earlier project untouched;
   - two projects keep files/tabs/DB rows isolated across switch + reload; duplicate/rename/delete-with-confirm; starter clone creates a new project and leaves existing ones intact;
   - legacy v1 IndexedDB migration (fresh context seeded with v1 `kv.project` + `kv.cookies` + `dbFiles`) → default project appears with legacy files/cookies/snapshot, legacy keys gone, no duplicate on reload;
   - stale chunk: App chunk blocked once → exactly one guarded reload then boot; blocked persistently → accurate cache/network message and no WebAssembly wording, one reload only; Studio chunk blocked once → reload keeps `#/studio` and boots;
   - caret: computed `.cm-cursor` border color/width, selection background alpha and active-line background in both editors;
   - zero console errors, page errors, failed responses in the main run.
3. Deploy through the existing GitHub Actions workflow (C++23 wasm build → vitest → Vite build → Pages) and smoke-test the live URL.

### 15.7 Decision log (v3)

- **IndexedDB v2 (`projects`, `projectDb`, `kv.activeProjectId`, `kv["cookies:" + id]`).** Every persistence call runs through one promise queue (reads too), so a debounced autosave, a project switch and a DB snapshot write can never reorder. Legacy v2 data (`kv.project`, `kv.cookies`, `dbFiles`) is drained once into the first saved project and then deleted; a second boot finds `listProjects().length === 1` and never duplicates. The legacy `blank` template migrates as `untitled-php-app` (the default name for that template in the New Project dialog), other templates use `<template>-app`.
- **First-run and reset semantics.** With no legacy data the Guestbook starter becomes `guestbook-app` (same first impression as v2). `resetVirtualDatabase()` reads `activeProjectId` from `kv` and clears only that project's `projectDb` entry (plus live VFS files through the existing listener), so resetting Project B never touches Project A and still works from the theater settings gear without loading PHP-Wasm. If no active project exists yet (pre-migration), the legacy `dbFiles` store is cleared instead.
- **Runtime project scoping.** `ensureLoaded()` no longer restores any snapshot; `activateProject(id, snapshot)` clears live `/persist/dbs/*` and `/persist/sessions.json`, writes the project's snapshot into the VFS and sets `this.projectId`. Requests capture the project id at start and `persistDb(projectAtStart)` writes there, so switching projects while a request is in flight can neither write rows into the new project nor let the old response overwrite the new project's preview (`navigate` drops responses whose project id changed). Sessions live in the snapshot's `sessions.json` and cookies in per-project `kv` keys, so logins/cookies never bleed across projects.
- **Store & dialog.** `loadTemplate` (overwrite in place) is gone; every starter entry point calls `openNewProjectDialog(templateId)` and the dialog's Create button is the only way a starter becomes a project. `NewProjectDialog` is mounted only while open, so its initial name is derived synchronously from the requested template (`templateProjectName` made unique against existing names, case-insensitive, `-2` suffix); once the user edits the name, changing template no longer overrides it. Duplicate switches to the copy (`<name>-copy`, then `-2`…); delete requires an inline confirmation and the trash button is disabled for the last remaining project; deleting the active project activates the most recently updated survivor. The top-bar popover sorts the active project first, then by `updatedAt`.
- **Top-bar stacking + zero-shift widths.** Adding the project controls exposed a real stacking bug: `.studio-topbar` has `backdrop-filter`, which creates a stacking context, so the absolutely positioned project menu (z-index 80) was painted *under* the CodeMirror editor and clicks were intercepted by editor spans. Fixed with `.studio-topbar { position: relative; z-index: 60; }`. The `+ New Project` button has a fixed 104px width (58px below 620px where it shows `+ New`), the switcher is capped (172px → 98px at 390px) and the save button collapses to its icon at ≤620px; measured x/width of switcher, new-project, save, language pill and gear are identical across 简/繁/EN at 1440/1024/768/390, with `scrollWidth === clientWidth` and one row.
- **Stale-chunk guard.** `src/bootGuard.ts` exposes the pure `isStaleChunkMessage` / `staleReloadDecision` (unit-tested) and the DOM wrapper `recoverFromStaleChunk`, which sets `sessionStorage['php-flow-studio:stale-chunk-reload']='1'` before `location.reload()` and refuses to reload again once the flag exists. The flag is deliberately **not** cleared after a successful boot: clearing it would turn a persistent `StudioApp-*.js` failure into a reload loop (App imports fine, clears the flag, Studio lazy import fails again). `main.tsx` installs the `vite:preloadError` listener before calling `boot()`, separates the engine phase from the App-chunk phase, and renders a localized boot-failure screen (stale/cache message vs. engine message) with a Reload button. The lazy Studio route sits in an error boundary whose `componentDidCatch` calls the same guard and whose fallback reuses the stale/cache copy. One browser quirk surfaced while testing: Vite's preload helper may fetch a dynamic chunk twice (module-preload link, then the import), so blocking only the first request self-heals without a reload; the E2E therefore keeps the chunk missing for the whole first document (a realistic stale deploy), which reliably triggers exactly one guarded reload (2 navigations, flag = 1) and then boots.
- **Caret/selection root cause.** Theme-less Studio CodeMirror used the light base theme (measured `.cm-cursor` = 1px solid rgb(0,0,0), selection overridden by CSS). Theater had an amber 2px caret, but CodeMirror's base `&dark` selection rule beat the shorter theme selector (measured selection background `rgb(34, 51, 51)`). Both editors now pass `{ dark: true }` and style `.cm-cursor, .cm-dropCursor` as 2px `#F8FAFC`, selection as `rgba(56, 189, 248, 0.32)` using the full `&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground` selector (which out-ranks the base rule), active line `rgba(56, 189, 248, 0.08)`; measured identically in both editors. With `drawSelection()` active the native caret is intentionally transparent, so the visible caret is `.cm-cursor`; `caret-color` is set to the same bright colour for the non-drawSelection path.
- **Import (.zip) shipped.** `readZip()` parses the EOCD + central directory and supports STORE and DEFLATE (`DecompressionStream('deflate-raw')`), with a unit test building a method-8 archive in Node. `importedProjectFiles()` accepts text extensions only, rejects NUL bytes, traversal and >512 KB files, caps at 200 files, and strips a single wrapping folder when it hides `/index.php`. An import always creates a new project (name from the zip filename, made unique) with a fresh empty database; the button lives in Templates & Export next to the export actions. Export `.zip` is now named after the active project (`safeZipFileName`).
- **Observed numbers (this environment):** vitest **80/80** (39 engine + 14 glossary + 12 studio + 15 v3 project/zip/boot-guard checks); Playwright E2E **249/249** on the production build at `/php-flow-studio/` (the v2 200 + 3 new Q checks + R1–R22 + S1–S8 + T1–T4); production build ≈ 50 MB (wasm unchanged), main entry ≈ 245 KB, Studio chunk ≈ 560 KB; Studio boots locally in ~2–4 s with zero console errors.

### 15.8 Follow-up — Explorer sidebar cleanup (post-v3)

- **Removed the duplicate starter-example cards from the Explorer sidebar.** The v3 workspace work had left the four `STARTER EXAMPLES` clone cards underneath the file tree (a leftover from the v2 Explorer layout), even though starters were already reachable from the project switcher, the `+ New Project` dialog and the Templates & Export tab. `ExplorerPanel.tsx` is now a pure file tree (header with New file / New folder, inline create/rename inputs, tree only): the bottom `side-sep` + `startersTitle` + `.starters` block, its `templates` / `biText` imports and the `templateId` / `openNewProjectDialog` selectors are gone, and the Explorer-only `.starter` / `.starter-copy` / `.starter-name` / `.starter-desc` CSS and the now-unused `startersTitle` i18n key were deleted. `.starter-btn`, `.starter-badge` and `.starter-side` stay because Templates & Export still uses them.
- **Tests:** E2E Q8 now asserts the Explorer panel contains no `[data-template]` cards, no `.starter` rows and no `.side-section-title`, while still holding the file tree; the starter-clone coverage moved to the `+ New Project` dialog path (Q8a presets the login template + `login-app`, Q8b creates the project) alongside the existing Templates & Export checks (Q15, Q21) and switcher clones (R17–R18). At this step E2E became **241/241**; vitest stayed **80/80**. No behavior changed outside the Explorer sidebar.

### 15.9 Follow-up — Templates panel: pinned Export section + scrollable starter list

- **Layout.** `TemplatesPanel.tsx` drops the generic `.panel-scroll` wrapper for a purpose-built flex column: `.templates-panel` (`flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden`) → pinned header (`.templates-head`) → `.tpl-list` (`flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain`, thin scrollbar) → `.tpl-export` (`flex: 0 0 auto`, `border-top`, `data-section="export-project"`) holding EXPORT PROJECT, the two hints, the three buttons (Export project (.zip), Export schema.sql, Import project (.zip)) and the hidden file input. The list is the only scrolling region; `.tpl-list > * { flex: 0 0 auto }` stops cards from shrinking.
- **Short screens.** `@media (max-height: 560px)`: the explanatory hints inside the footer are hidden and padding/gaps/button height shrink (30 → 28 px), so the footer is ≈ 134 px and the pinned buttons plus a usable part of the starter list stay visible (1440×520 keeps 272 px of list; 1280×380 keeps 132 px). `@media (max-height: 300px)`: the pinned footer alone would no longer fit, so `.templates-panel` switches to `overflow-y: auto` and the list stops scrolling independently — the whole panel scrolls as a fallback and the buttons stay reachable instead of being clipped.
- **Verified measurements (1440×900):** sidebar 828 px; export footer bottom == sidebar bottom (874), 271.5 px tall; list 514.5 px client / 623 px content → scrolls; scrolling the list to the bottom (Δ 351 px at 520 height) leaves the footer top unchanged and panel scrollTop 0. At 1440×520: list 272 px, footer 134 px, hints `display:none`. At 1280×380: list 132 px, all three buttons within the sidebar (250–342 of 46–354) and `schema.sql` download fires from the pinned button. At 1280×290: fallback scroll, panel scrollTop 577 after scrolling; buttons land at 161–253 inside the 46–264 body.
- **Tests:** new E2E section U — U1 (footer pinned at bottom with 3 visible buttons at 1440×900; panel not scrollable; list overflow-y auto & min-height 0), U2 (only list scrolls; footer top unchanged; last card reaches view), U3/U4 (520 px compact mode + scroll stability), U5/U6 (380 px buttons inside sidebar + export-schema download), U7 (290 px ultra-short fallback scroll with reachable buttons), U8 (no console/page errors). README screenshots add `studio-templates.png`. Totals after this change: vitest **80/80**, Playwright E2E **249/249** (was 241).
