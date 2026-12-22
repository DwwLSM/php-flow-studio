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

