# PHP Flow Studio

**Live demo:** https://dwwlsm.github.io/php-flow-studio/ (GitHub Pages)  ·  mirror: https://q5b9mm7hah976.space.mcode.cn (static deploy)  ·  source: https://github.com/DwwLSM/php-flow-studio

PHP Flow Studio is a beginner-friendly, zero-backend learning platform for PHP + MySQLi with two modes, both 100% static-hostable on GitHub Pages:

1. **Learning Theater (`#/`, default)** — write PHP on the left; on the right, a draggable visual stage spawns actors for everything the code touches (Browser, PHP Server, Validation Gate, Sanitizer Halo, Session Vault, SQL Blueprint, **one MySQL database per connection handle**, HTTP Response) and animates every step. A deterministic interpreter, compiled from **C++23 to WebAssembly**, produces an immutable execution trace, so Run / Pause / Step Back / Step Forward / Reset / scrubbing / 0.25×–2× speed are always perfectly consistent.
2. **Web Studio (`#/studio`)** — a VS Code-inspired browser IDE with a **real PHP 8.3 WebAssembly runtime** (lazy-loaded), **multiple isolated saved projects** (create from Blank or a starter, switch, rename, duplicate, delete, import `.zip`), live preview of multi-page PHP apps (forms, redirects, sessions, cookies, `include`), **per-project virtual MySQLi databases** persisted in IndexedDB, a request/SQL log, a database inspector and one-click `.zip` + `schema.sql` export. No XAMPP / MAMP setup, no server.

## Try it

- **Learning Theater:** pick one of **6 presets** (GET & POST Basics → Session vs Cookie → MySQLi Connect & Insert → Prepared Statement Shield → Full End-to-End Flow → **Dual-Database Sync**). Press **Run** and watch the active line, variable pills, actors, packets, MySQL rows and the explainer stay in sync.
- **Two databases at once:** the Dual-Database preset opens `$conn` (localhost) and `$conn2` (129.23.12.23) as two independently draggable cylinders. Only the active database expands; the other folds into a compact pill (`$conn2 · 129.23.12.23`, status, `Rows: N`) and expands on click. `$stmt->execute()` follows statement ownership, and `$conn->close()` closes only `$conn`.
- **Drag any actor** to build your own mental model; connected pipes re-route live. **Auto-layout** resets the stage.
- **Client inputs** lets you edit the simulated URL query and form body, or flip **Empty username** / **Wrong DB password** to watch the validation gate block the request and `die()` halt the script.
- **Hover any actor header, badge or key term** for a trilingual glossary card (localized name · English term, definition, one-line key distinction). It waits ~400 ms, closes on drag or `Escape`, stays inside the viewport and never shifts layout.
- **Settings gear (top-right):** switch between Learning Theater and Web Studio, reset the virtual database, copy the shareable Studio link, toggle the editor font size. Both `#/` and `#/studio` are deep-linkable on GitHub Pages.
- **Switch 简体 / 繁體 / English** anywhere with the `简 | 繁 | EN` pill — every label, explanation, glossary card and Studio panel follows, using natural Hong Kong Traditional Chinese terminology, with **zero page reload and zero layout shift**.
- **Web Studio — projects:** the top bar shows the active project as a compact switcher (`guestbook-app ▾`) next to **`+ New Project`**. The dialog takes a name (default `untitled-php-app`, kept unique) and a starting point — **Blank PHP + HTML + CSS** (minimal `index.php` + `style.css`) or a clone of *Guestbook*, *Login & Session* or *Dual-Database Sync*. The switcher lists **My Projects** (switch, inline rename, duplicate, delete with confirmation; the last project is protected) and, separately, **Starter Examples** (always cloned into a new project — nothing is overwritten). Every project keeps its own files, tabs, active file, cookie jar and virtual databases (tables + rows); data survives switching and reloads, and Reset database only clears the active project. Existing v2 single-workspace data migrates automatically into the first saved project.
- **Web Studio — build:** edit across tabs (`Ctrl/⌘+S` saves and reloads), submit real forms inside the preview, follow `header('Location')` redirects with an active `$_SESSION`, inspect every SQL statement, browse tables in the Database Inspector, export the active project as a `.zip` named after it (with a MySQL-compatible `schema.sql`), and import a `.zip` (STORE or DEFLATE, text files only, traversal-safe) as a brand-new project.
- **Reliable after deploys:** if a browser still holds an older cached `index.html` after a new GitHub Pages deploy, a missing hashed chunk (`Failed to fetch dynamically imported module` / `vite:preloadError`) triggers **one guarded reload per session** instead of a misleading WebAssembly error screen; if the reload still fails, a localized "new version is available — cached files" screen with a Reload button replaces it. The `#/studio` hash survives the reload, and a persistent Studio-chunk failure falls back to the same accurate message via an error boundary.
- **Editors you can actually see:** both CodeMirror editors declare an explicit dark theme — a 2 px `#F8FAFC` insertion caret, a clearly visible sky-blue selection (`rgba(56, 189, 248, 0.32)`) and active-line highlight in both the Learning Theater and Web Studio.

## Screenshots

| Full flow — live preview | After Run |
|---|---|
| ![Preview of the full preset](docs/screenshots/full-preview.png) | ![Completed run](docs/screenshots/full-end.png) |

| Dual-database preview | Dual-database run complete |
|---|---|
| ![Dual database preview](docs/screenshots/dual-preview.png) | ![Dual database complete](docs/screenshots/dual-complete.png) |

| Web Studio — guestbook + SQL log | Web Studio — login session dashboard |
|---|---|
| ![Web Studio guestbook](docs/screenshots/studio-guestbook.png) | ![Web Studio login](docs/screenshots/studio-login.png) |

| Projects — My Projects + Starter Examples switcher | New Project dialog |
|---|---|
| ![Project switcher](docs/screenshots/studio-projects.png) | ![New Project dialog](docs/screenshots/studio-new-project.png) |

| Templates & Export — pinned Export section, scrollable starter list |
|---|
| ![Templates and Export sidebar](docs/screenshots/studio-templates.png) |

| Wrong DB password edge case | 繁體中文 · connect step |
|---|---|
| ![Wrong DB password](docs/screenshots/wrong-db-password.png) | ![繁體中文教學與舞台](docs/screenshots/zh-hant.png) |

| 简体中文 · full preset preview | Glossary popover · English |
|---|---|
| ![简体中文界面](docs/screenshots/zh-hans.png) | ![Glossary popover in English](docs/screenshots/glossary-en.png) |

| Glossary popover · 繁體中文 (mid-run) |
|---|
| ![繁體術語浮層](docs/screenshots/glossary-zh-hant.png) |

## Web Studio (`#/studio`)

- **Lazy, static-safe runtime.** Entering `#/studio` dynamically imports the Studio chunk and boots PHP 8.3 compiled to WebAssembly from `@php-wasm/web-8-3@3.1.72` + `@php-wasm/universal@3.1.72` (WordPress Playground v3 runtime). It works **without COOP/COEP headers or SharedArrayBuffer**: JSPI is used when the browser supports it, Asyncify otherwise. The Learning Theater never downloads the Studio chunk or any `.wasm`.
- **Real multi-file PHP.** `include` / `require`, mixed HTML + `<?= ?>` templates, `$_GET` / `$_POST` / `$_COOKIE` / `$_SESSION` / `$_SERVER`, `header('Location: …')`, `http_response_code()`, `setcookie()`, `password_hash()` / `password_verify()`, `foreach`, `while`, functions and PDO SQLite all run in the real interpreter. Each project PHP file is compiled into the runtime VFS inside `namespace StudioApp` (so `new mysqli(...)`, `header()`, `setcookie()`, `session_start()` resolve to the shim); files in IndexedDB, the editor and exports stay untouched.
- **Multi-project workspaces (IndexedDB v2).** `php-flow-studio-studio` now keeps `projects` (per-project files, tabs, active file, `templateId`, timestamps), `projectDb` (that project's `/persist/dbs/*.sqlite`, `_catalog.json` and `sessions.json` snapshot), `kv.activeProjectId` and `kv["cookies:" + id]`. Switching projects flushes the current record, clears the live `/persist` files, restores the target's snapshot and re-syncs `/app`; requests capture the project id they started in, so an in-flight response can never leak into another project. A debounced autosave, project switches and DB snapshots are serialised through one promise queue. On first load after upgrading from v2, the old `kv.project` + `kv.cookies` + `dbFiles` snapshot migrate into one saved project (named after its template: `guestbook-app`, `login-app`, `dual-db-app`, `untitled-php-app`), the legacy keys are cleared, and a reload never duplicates it. **Reset database** (Studio panel or theater settings gear) clears only the active project's virtual database. Export `.zip` is named after the active project; import `.zip` (STORE + DEFLATE via `DecompressionStream`) accepts text source files only, rejects traversal / NUL-byte files / files over 512 KB, caps at 200 files, strips a single wrapping folder, and always creates a fresh project with an empty database.
- **Stale-chunk guard.** `src/bootGuard.ts` recognises Vite / dynamic-import failures and stale asset 404s, and `recoverFromStaleChunk()` reloads **once per session** behind `sessionStorage['php-flow-studio:stale-chunk-reload']` (never cleared, so a broken deploy can't loop). `main.tsx` installs the `vite:preloadError` listener before anything else, separates engine failures from App-chunk failures, and shows a localized boot-failure card (new-version/cached copy vs. genuine engine copy) with a Reload button; the lazy Studio route has an error boundary that follows the same rule and keeps `#/studio`.
- **Virtual MySQLi → SQLite → IndexedDB.** `new mysqli($host, $user, $pass, $db)` opens one SQLite database per `host/db` (`localhost · demo_app`, `129.23.12.23 · demo_app`, …). A hand-written shim implements `mysqli`, `mysqli_stmt` (`prepare`, `bind_param`, `execute`, `get_result`, …) and `mysqli_result` (`fetch_assoc`, `fetch_row`, `fetch_all`, `num_rows`, …), normalises MySQL DDL for SQLite (`AUTO_INCREMENT`, `INT(n)`, `TIMESTAMP`, `ENGINE=…`, `UNIQUE KEY`, …) and logs every statement with its bound parameters. Databases, the session store and cookies are snapshotted into the active project after every request, so data survives page reloads and project switches.
- **Virtual HTTP router.** The preview is a CSP-locked same-origin iframe; links and `<form method="GET|POST">` submissions are intercepted and routed through the PHP runtime (one runner script per request, status + headers + SQL log collected via a shutdown handler). Redirects are followed and shown as one chain in the **Requests** log; PHP warnings/fatals are parsed into clickable errors with file + line (editor line highlight + jump-to-line).
- **VS Code-inspired ergonomics.** Activity bar (Explorer / Database / Templates & export), collapsible sidebar, file create / rename / delete (the Explorer is a **pure file tree** — starter examples live in the project switcher, the `+ New Project` dialog and the Templates & Export tab), multi-tab CodeMirror 6 editor (PHP/HTML, CSS, JS, SQL grammars, explicit dark theme with a 2 px `#F8FAFC` caret, unsaved dots, `Ctrl/⌘+S`), resizable sashes, desktop/mobile preview toggle, virtual address bar with back/forward/reload, collapsible **What just happened** panel (Requests, SQL log, State snapshot, PHP errors), status bar (runtime, language, Ln/Col, database count, back-to-theater link). The top bar carries the project switcher, `+ New Project`, Save & run, the `简 | 繁 | EN` pill and the settings gear — fixed-width controls keep it single-row with zero shift from 1440 px down to 390 px. In the **Templates & Export** sidebar, the Export actions (`.zip`, `schema.sql`, import) stay pinned to the bottom of the panel while only the starter-card list above scrolls; at ≤560 px height the explanatory hints collapse and at ≤300 px the panel falls back to whole-panel scrolling so the buttons are never clipped.
- **Database Inspector & export.** Every virtual database and table with columns / primary key / live rows, a quick SQL runner, **Reset database**, **Export schema.sql** and **Export project (.zip)** (all project files + MySQL-compatible `schema.sql` with DDL + INSERTs + a short README) written by a dependency-free zip writer.

### Trilingual UI (简体 / 繁體 / English)

- Every explanation, tip, parse hint, toast and packet label leaves the C++ core as `{ en, zhHans, zhHant }`; preset titles, header buttons, client-input labels, actor titles/badges, playback copy, the explainer and every Studio label live in `src/i18n.ts` / `src/studio/studioI18n.ts` (plus per-template strings).
- Traditional Chinese uses natural computing terminology (資料庫、伺服器、變數、預處理、驗證、工作階段、跳脫、檔案總管、儲存並執行、重新導向) rather than character-level conversion.
- The selection is persisted in `localStorage`; legacy `'zh'` values are normalised to `'zh-Hans'`. `<html lang>` and the document title follow the selection; switching language never reloads either mode and never resets playback, editor text, Studio files or dragged nodes.
- **Zero layout shift (theater):** the top bar stays single-row with fixed-width controls and the `简 | 繁 | EN` pill; localized node text uses explicit line-heights so CJK fallback metrics cannot change actor heights; the explainer has a fixed 112 px height.

### Hover glossary popovers

Hover (or keyboard-focus) any actor header, badge or key term and a compact glossary card appears after a short dwell — **localized name · canonical English term**, a 1–2 sentence plain-language definition, and a one-line key distinction. Twelve concepts are covered: Browser, PHP Server, HTTP Response, Validation Gate (`empty()` / `die()`), Sanitizer (`trim()` / `htmlspecialchars()`), Session (`session_start()` / `$_SESSION`), Cookie Jar (`setcookie()`), MySQLi Connection (`new mysqli`), SQL Blueprint (`prepare()` + `bind_param()`), MySQL Database (Table / Field / Record / Primary Key), `$_GET` and `$_POST`.

- **Source of truth:** `src/glossary.ts` holds the trilingual copy plus `glossaryTitle()` and `placeGlossary()`. `GlossaryId` extends `NodeId`, so every stage actor is forced to own an entry.
- **Declarative triggers:** `data-gloss="<id>"` (+ `tabIndex=0`) on existing text elements — all 8 actor headers, the Browser URL bar, Form body, Cookie jar, the MySQL status chip, and the Client inputs `$_GET` / `$_POST` chips.
- **One provider, one portal:** `GlossaryProvider` delegates pointer/focus events, opens after 400 ms (180 ms for keyboard focus), closes on leave / blur / `Escape` / `pointerdown` / wheel / scroll / resize, and renders a single fixed portal card clamped 8 px inside the viewport.

## Quick start

Requirements: **Node 22+**.

```bash
npm ci
npm run dev          # http://localhost:5173
npm test             # 80 checks: engine + glossary + studio helpers + projects/zip/boot guard (vitest)
npm run build        # production build -> dist/ (works at any base path)
npm run preview      # serve the production build locally
```

The compiled C++23 engine `src/wasm/php_engine.wasm` is committed, so **Node alone is enough** to build and run the whole app. The Studio's PHP-Wasm binaries are bundled from node_modules at build time and only fetched when `#/studio` is opened.

### Rebuilding the C++23 → Wasm engine

1. Install [wasi-sdk 35](https://github.com/WebAssembly/wasi-sdk/releases) (`x86_64-linux` tarball; clang 23 / libc++ with C++23 `std::expected`).
2. `WASI_SDK_PATH=/path/to/wasi-sdk npm run build:wasm` (runs `scripts/build-wasm.sh`, `-std=c++23 -O2 -fno-exceptions -fno-rtti`).
3. `npm test && npm run build`.

CI does the same on every push (see `.github/workflows/deploy.yml`), so the deployed core is always compiled from `native/php_engine.cpp`.

## Architecture

```
Learning Theater (#/)                         Web Studio (#/studio, lazy chunk)
──────────────────────                         ─────────────────────────────────
UI (React 19) ─ zustand store                  UI (React 19) ─ studioStore (zustand)
      │              ▲                              │               │
      │ debounced    │ immutable trace              │ router.ts     │ IndexedDB v2 (projects, projectDb, cookies:<id>)
      ▼              │                              ▼               ▼
wasm.ts ── JSON ──▶ C++23 core (.wasm)         phpRuntime.ts ──▶ PHP 8.3 WebAssembly (PHP-Wasm)
                    • tolerant lexer/parser        • /internal/runner.php  (one request = one run)
                    • deterministic trace VM       • /internal/shim.php    (mysqli → PDO SQLite, header(),
                    • multi-connection SQL sim       setcookie(), session_start() overrides)
                    • explainer / preview scan     • /internal/admin.php   (inspector, schema export)
                                                   • /persist/dbs/<host>__<db>.sqlite  ◀──▶ browser iframe (srcdoc)
```

| Path | Responsibility |
|---|---|
| `native/php_engine.cpp` | The Learning Theater core in one C++23 file (std lib only, `-fno-exceptions -fno-rtti`): lexer, tolerant recursive-descent parser, trace VM, per-connection in-memory SQL tables (SELECT/INSERT/UPDATE/DELETE + WHERE), `std::expected` SQL planner, sessions/cookies, trilingual explanations, preview scanner + line→node map, `header('Location')`, `password_hash`/`password_verify`, `foreach/for/switch`, low-precedence `and/or`. Export: `engine_analyze(code, inputsJson)`. |
| `src/engine/wasm.ts`, `graph.ts`, `types.ts`, `layout.ts`, `presets.ts` | TS bridge, pure graph fold (`graphAt`), typed contract (`NodeId = ActorKind \| mysql:$<handle>`), adaptive multi-database layout, six presets. |
| `src/state/store.ts` | Theater store: code, inputs, language, live mode, speed, cursor, playback clock, layout overrides, selection. |
| `src/studio/runtime/phpRuntime.ts` + `php/{shim,runner,admin}.php` | PHP-Wasm boot (JSPI/Asyncify), project compile/sync into `/app`, virtual HTTP requests, error parsing, admin actions, IndexedDB DB snapshots. |
| `src/studio/runtime/{compile,url,html,persistence}.ts` | Namespace compilation, URL/cookie helpers, preview HTML inlining + CSP, multi-project IndexedDB v2 + v2→v3 migration (`php-flow-studio-studio`). |
| `src/studio/studioStore.ts`, `projects.ts` | Studio store: projects (create / switch / rename / duplicate / delete / import), files/tabs, router + history, logs, per-project session/cookies, inspector data, layout sizes, export actions; pure naming/zip-import helpers. |
| `src/studio/templates.ts`, `export.ts`, `studioI18n.ts` | Four starter projects (minimal Blank), dependency-free zip writer + reader (STORE / DEFLATE) + MySQL `schema.sql` builder, Studio trilingual copy. |
| `src/bootGuard.ts`, `src/main.tsx`, `src/App.tsx` | Stale-chunk detection + one-per-session guarded reload, locale-aware boot / Studio error screens, engine vs. chunk phase separation. |
| `src/studio/components/` | Top bar + `ProjectSwitcher`, `NewProjectDialog`, activity bar, Explorer / Database / Templates panels, multi-tab CodeMirror editor (explicit dark theme), preview pane, bottom panel, status bar, sashes. |
| `src/glossary.ts`, `src/components/GlossaryProvider.tsx` | Hover glossary entries + clamping math and the delegated portal provider. |
| `src/components/` | CodeMirror 6 theater editor, React Flow canvas with dynamic DB actors, animated packet edge, dock, explainer, client-input drawer, settings menu. |
| `src/index.css` | Hand-written design system for both modes (ink-indigo theater + Studio IDE), GPU-friendly animations. |

### Trace contract (at a glance)

```ts
interface TraceStep {
  line: number;                       // 1-based source line
  kind: StepKind;                     // assign | guard | sanitize | session | connect | prepare | bind | execute | query | header | die | ...
  nodes: NodeId[];                    // actors touched, e.g. 'mysql:$conn2'
  actions: VisualAction[];            // spawn | update | connect | packet | toast
  explain: { en: string; zhHans: string; zhHant: string };
  tip: { en: string; zhHans: string; zhHant: string } | null;
  writes: { name: string; value: string }[];  // variable pills
}
```

`analyze(code, inputs)` returns `{ parseErrors, base, preview, trace, lineMap }`. Preview = static scan of the AST in "standby" state; trace = runtime effects with real data. Editor ↔ stage linking: hovering a source line spotlights its actors; clicking an actor highlights its source lines.

## Verification

- **Unit tests** — `npm test`: **80 passed** (vitest): 39 engine checks on the real wasm module (all six presets, deterministic fold / step-back equivalence, edge cases, tolerant parser, language features, trilingual copy, multi-database handles + statement ownership + independent close, `and/or/|| die` idioms, CRUD + `get_result`/`fetch_assoc` loops, arrays/foreach/for/switch, `header(Location)`, `password_hash`/`password_verify`), 14 glossary checks, 12 Studio helper checks (namespace compilation, URL/cookie helpers, preview HTML inlining + CSP, PHP diagnostics parsing, crc32 + zip structure, MySQL schema SQL, starter templates, Studio copy in three languages) and 15 v3 checks (project naming / uniqueness / cloning, zip import filters + wrapping-folder strip, STORE + DEFLATE zip reading, minimal Blank starter, stale-chunk message detection + one-shot reload decision).
- **End-to-end smoke test** — `tests/e2e_smoke.py` (Playwright + headless Chromium) runs the **production build served from a sub-path** (`/php-flow-studio/`) and checks **249 assertions**:

```bash
npx vite build
mkdir -p .preview/php-flow-studio && cp -r dist/* .preview/php-flow-studio/
python3 -m http.server 4173 --directory .preview &
STUDIO_URL=http://127.0.0.1:4173/php-flow-studio/ E2E_SHOTS=.tmp/e2e python3 tests/e2e_smoke.py
```

It covers: live preview actors, Run to completion at 2× (18 steps), MySQL row insertion, cookie jar, session vault, SQL capsules, variable pills, Step Back / Reset / step-forward, wrong DB password, empty username, prepared-statement injection staying literal data, typing incomplete `new mysqli(`, bidirectional line ↔ node linking, dragging + Auto-layout, the trilingual switcher with zero layout shift, single-row top bar, `zh-Hant` persistence, legacy `zh` → `zh-Hans`, 0.25× vs 2× pacing, live-preview off/on, hover glossary popovers (dwell ≈ 400 ms, 12 concepts, portal, Escape, focus-visible, drag-aware dismissal, viewport clamping, in-place language swap, no exam labels), **multi-database theater** (two DB actors, focus-expand/compact pills, stacked layout, statement ownership + independent close, click-to-expand, single-DB zero regression), **settings gear & routing** (gear is the last top-bar item, mode switch, clipboard copy, font-size toggle, no Studio chunk / PHP-Wasm before entering `#/studio`, deep link boots), **Web Studio** (Explorer is a pure file tree with no starter cards or section headings, guestbook form POST → 302 → GET, request log, SQL log with bound parameters, Database Inspector + quick SQL, starter cloning into a new project from the New Project dialog, login + `header(Location)` + `$_SESSION` guard, state snapshot, in-place 繁 switch, reload restores project/DB/cookies/session, PHP error panel + editor line decoration + jump, desktop/mobile preview, sash resize, `.zip` + `schema.sql` export validated with Python's `zipfile`, reset virtual database, back to theater), **v3 multi-project workspaces** (project switcher + `+ New Project` in the top bar, MY PROJECTS vs STARTER EXAMPLES separation, dialog template defaults + duplicate-name validation, Blank project with its own empty DB, per-project files/tabs/active file restored across switches and reload, starter clones not wiping existing projects, original project's rows unaffected by another project's DB reset, duplicate / inline rename / delete-with-confirm reflected in IndexedDB, starter clone from the switcher, `.zip` import, single-row zero-shift top bar at 1440/1024/768/390 across 简/繁/EN, compact 390 px controls, return to theater), **stale-chunk & migration** (v2 IndexedDB migration keeps files/cookies/DB snapshot without duplicating on reload; missing App chunk → exactly one guarded reload then boot; persistent App chunk → accurate cache/new-version screen, no WebAssembly wording, one reload only; missing Studio chunk → reload keeping `#/studio`; persistent Studio chunk → error-boundary cache message), **caret visibility** (computed `.cm-cursor` 2 px `rgb(248, 250, 252)`, selection `rgba(56, 189, 248, 0.32)`, active line `rgba(56, 189, 248, 0.08)` in both editors), **Templates panel layout** (Export section pinned to the sidebar bottom with Export .zip / Export schema.sql / Import .zip always visible, only the starter-card list scrolls independently — footer stays put while the list scrolls, compact hints at 520 px, all three buttons inside the sidebar at 380 px with a working `schema.sql` download, ultra-short 290 px fallback scroll keeping the buttons reachable and unclipped), responsive 1024/390 layouts, zero console errors / page errors / failed requests.

### Acceptance criteria → where it is verified

| Criterion | Verified by |
|---|---|
| C++23 Wasm build (`-std=c++23`, wasi-sdk 35) with passing engine tests | `scripts/build-wasm.sh`, CI workflow, `npm test` (53 engine checks) |
| Two `new mysqli(...)` connections spawn two distinct draggable DB cylinders with independent tables | E2E O1–O5; engine tests "preview keys each connection by its variable handle", "two connections hold independent tables" |
| `$stmt->execute()` routes to the owning connection; `$conn->close()` leaves `$conn2` connected | Engine test (exec packets `exec-link:conn` / `exec-link:conn2`, single close step); E2E O6–O11 |
| Inactive database cards auto-collapse; clicking a collapsed DB expands it | E2E O2, O4, O9–O11 |
| Zero-regression single-DB & in-place trilingual switching in both modes | E2E O12, J1–J17, Q12–Q14; geometry deltas |
| Settings gear navigates to `#/studio` and back; direct URL loads Studio on GitHub Pages | E2E P2–P6, Q26, Q28; online smoke on the live Pages URL |
| Real multi-file PHP in Studio: edit files, resize panes, submit a form, row persists in the inspector across reloads, follow redirect with `$_SESSION`, inspect SQL, export a valid `.zip` | E2E Q1–Q25 (zip validated with `zipfile`); unit tests for schema SQL/zip |
| `#/` downloads no Studio PHP-Wasm bundle until `#/studio` is opened | E2E P1, P7 (resource timing entries) |
| CI builds the C++23 core + static frontend and deploys to Pages with zero broken asset paths | Workflow run + online verification; E2E M1–M3 |
| Hovering actor headers and key terms opens a glossary card after ~350–450 ms | E2E N1–N17; unit tests for glossary data |
| Fast sweeps never flash popovers; a node drag dismisses instantly | E2E N10–N11, N19–N21 |
| Popovers stay inside the viewport with zero layout shift | E2E N6–N7, N23, N31, N36–N37; `placeGlossary()` tests |
| 简 / 繁 / EN updates glossary + Studio copy in place — no reload, no lost state | E2E N27–N34, Q12–Q14 |
| No exam or curriculum labels anywhere | E2E N35; unit tests scanning glossary, Studio copy and templates |
| `+ New Project` + active-project switcher in the top bar, no wrapping / shift across 简 / 繁 / EN | E2E R1–R3, R20–R21 (metrics at 1440/1024/768/390) |
| Creating a Blank project gives `index.php` + `style.css` and an empty virtual database, leaving existing projects untouched | E2E R5–R7; unit test "ships a minimal blank starter" |
| Switching projects restores each project's files, tabs and isolated DB rows across refreshes | E2E R4, R8, R10–R12, Q21 |
| Starters clone into a new project instead of overwriting; v2 single-workspace data migrates intact | E2E Q8, Q15, R17–R18; E2E S1–S3 |
| Simulated stale chunk / `vite:preloadError` triggers one guarded reload, or an accurate cache message — never a false Wasm error | E2E S4–S8; unit tests for `isStaleChunkMessage` / `staleReloadDecision` |
| Dark-mode caret, selection and active line are clearly visible in both editors | E2E T1–T4 (computed styles) |
| Explorer sidebar is a pure file tree; starter examples are only reachable from `+ New Project`, the project switcher and Templates & Export | E2E Q8 (no starter cards / section headings in Explorer), Q8a–Q8b, Q15, Q21, R17–R18 |
| Templates & Export: Export .zip / Export schema.sql / Import .zip pinned to the panel bottom; only the template card list scrolls; no clipped buttons on short screens | E2E U1–U8 (1440×900, 1440×520, 1280×380, 1280×290) |

## Deploying to GitHub Pages

1. Push this folder to `main` of a GitHub repository.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The workflow (`.github/workflows/deploy.yml`) downloads wasi-sdk 35, rebuilds `php_engine.wasm` with `-std=c++23`, runs `npm test`, builds with Vite and deploys `dist/`.
4. The site appears at `https://<owner>.github.io/<repo>/`; `base: './'` keeps every asset (including the Studio's wasm) working under any sub-path, and hash routes (`#/studio`) need no server rewrites.

## Known limitations

- **Learning Theater (trace VM):** simulates a teaching subset — `if/elseif/else`, `while`/`for`/`foreach` (200-iteration budget), `switch`, `break/continue`, user `function`/`return`, arrays, string interpolation, `??`, ternary, arithmetic/comparison/logic operators, low-precedence `and/or`, `echo`, `die/exit`, `header('Location')`, `trim/ltrim/rtrim`, `htmlspecialchars`, `strip_tags`, `strlen`, `strtolower/strtoupper`, `intval`, `is_numeric`, `count`, `in_array`, `implode`, `is_array`, `password_hash/password_verify`, `session_start`, `setcookie`, and MySQLi `new mysqli` (multiple handles), `prepare`, `bind_param`, `execute`, `get_result`, `fetch_assoc/fetch_row/fetch_all`, `query` (SELECT/INSERT/UPDATE/DELETE with a WHERE subset), `close`. Not simulated: `include/require`, classes/traits, closures, references, `try/catch`, `curl`, transactions, JOINs or more than one table per query; unknown constructs become friendly hints/error steps instead of silent wrong behaviour.
- **Web Studio:** runs real PHP 8.3 (WASM) with the bundled extensions (PDO SQLite, session, openssl, mbstring, …) but without network access; `mysqli` is the virtual SQLite-backed shim (single-statement queries, a practical SQL/DDL subset — no stored procedures, triggers, JOIN-heavy MySQL specifics or `multi_query`). Files are text (no binary uploads); the preview intercepts links/forms and does not execute front-end network requests (CSP-locked). Uploads via `$_FILES` are not supported. Imported `.zip` files bring project source only (text files ≤ 512 KB, up to 200 files) and start with an empty virtual database — run a page such as `db.php` to create its tables; `schema.sql` rows are not replayed on import. The stale-chunk guard reloads once per browser session; if a deploy is still broken after that reload, the fallback screen asks for a manual reload. Project data lives in this browser's IndexedDB (no cloud sync); exported `.zip` files are the portable backup.

## License

MIT — use it in classes, workshops and your own learning notes.
