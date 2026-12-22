"""PHP Flow Studio — end-to-end smoke test (headless Chromium via Playwright).

Usage:
    STUDIO_URL=http://127.0.0.1:4173/php-flow-studio/ python3 tests/e2e_smoke.py
Optional:
    E2E_SHOTS=.tmp/e2e   (directory for screenshots)
    CHROMIUM_PATH=/usr/local/bin/chromium
"""
import os
import sys
import time

from playwright.sync_api import sync_playwright

URL = os.environ.get("STUDIO_URL", "http://127.0.0.1:4173/php-flow-studio/")
SHOTS = os.environ.get("E2E_SHOTS", "")
CHROMIUM = os.environ.get("CHROMIUM_PATH", "/usr/local/bin/chromium")

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    line = ("PASS  " if cond else "FAIL  ") + name
    if detail and not cond:
        line += "  :: " + str(detail)[:400]
    print(line, flush=True)
    return bool(cond)


def shot(page, name):
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        page.screenshot(path=os.path.join(SHOTS, name + ".png"))


def wait_state(page, prefix, timeout=20000):
    page.wait_for_function(
        "(p) => (document.querySelector('.stage-state')?.innerText || '').startsWith(p)",
        arg=prefix,
        timeout=timeout,
    )


def node_ids(page):
    return page.eval_on_selector_all(".react-flow__node", "els => els.map(e => e.getAttribute('data-id')).sort()")


def step_text(page):
    return page.locator(".step-count").inner_text()


def click_preset(page, preset_id):
    page.locator(".preset-btn").click()
    page.wait_for_timeout(150)
    page.locator('.preset-item[data-preset="' + preset_id + '"]').click()
    page.wait_for_timeout(850)


def open_drawer(page):
    btn = page.locator('[data-act="inputs"]')
    if btn.get_attribute("aria-expanded") != "true":
        btn.click()
        page.wait_for_timeout(250)


def close_drawer(page):
    if page.locator(".inputs-drawer").count() > 0:
        page.locator(".drawer-head .icon-btn").click()
        page.wait_for_timeout(200)


def run_to_end(page, timeout=25000):
    page.locator('[data-act="run"]').click()
    page.wait_for_function(
        "() => { const t = document.querySelector('.stage-state')?.innerText || ''; return t.startsWith('complete') || t.startsWith('halted'); }",
        timeout=timeout,
    )
    page.wait_for_timeout(150)


def reset_playback(page):
    btn = page.locator('[data-act="reset"]')
    if btn.is_enabled():
        btn.click()
        page.wait_for_timeout(200)


def toggle_flag(page, flag):
    open_drawer(page)
    page.locator('.edge-toggle[data-flag="' + flag + '"]').click()
    page.wait_for_timeout(350)
    close_drawer(page)


def pick_lang(page, lang):
    page.locator('.lang-switch button[data-lang="' + lang + '"]').click()
    page.wait_for_timeout(260)


def geom(page):
    return page.evaluate(
        """() => {
          const r = (el) => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; };
          const pick = (sel) => { const el = document.querySelector(sel); return el ? r(el) : null; };
          const nodes = {};
          document.querySelectorAll('.react-flow__node').forEach(n => { nodes[n.getAttribute('data-id')] = r(n); });
          return { topbar: pick('.topbar'), brand: pick('.brand'), preset: pick('.preset-picker'), inputs: pick('.btn--inputs'),
                   layout: pick('.btn--layout'), lang: pick('.lang-switch'), editor: pick('.editor-pane'), stage: pick('.stage-pane'),
                   dock: pick('.dock'), explainer: pick('.explainer'), nodes };
        }"""
    )


def max_delta(a, b):
    worst = 0.0
    for k in a:
        if k == "nodes":
            if set(a["nodes"]) != set(b["nodes"]):
                return 999.0
            for nid in a["nodes"]:
                worst = max(worst, max(abs(x - y) for x, y in zip(a["nodes"][nid], b["nodes"][nid])))
        elif a[k] or b[k]:
            if (a[k] is None) != (b[k] is None):
                return 999.0
            worst = max(worst, max(abs(x - y) for x, y in zip(a[k], b[k])))
    return worst


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    console_errors = []
    page_errors = []
    bad_responses = []
    page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: page_errors.append(str(e)))
    page.on("response", lambda r: bad_responses.append(str(r.status) + " " + r.url) if r.status >= 400 else None)

    page.goto(URL, wait_until="networkidle")
    page.wait_for_timeout(1100)

    # ---------- A. initial load ----------
    check("A1 title", "PHP Flow Studio" in page.title(), page.title())
    check("A2 first preset preview actors", node_ids(page) == ["browser", "filter", "gate", "response", "server"], node_ids(page))
    badge = page.locator(".engine-badge").inner_text()
    check("A3 wasm engine badge", "C++→Wasm" in badge and "ms" in badge, badge)
    check("A4 editor shows PHP", "$_GET['action']" in page.locator(".cm-content").inner_text())
    check("A5 trilingual switcher visible", page.locator(".lang-switch button").count() == 3 and page.locator(".lang-switch button[data-lang='en']").get_attribute("class") == "is-on")

    # ---------- B. full preset ----------
    click_preset(page, "full-flow")
    ids = node_ids(page)
    check("B1 full preview has 8 actors", ids == ["browser", "filter", "gate", "mysql", "response", "server", "session", "sql"], ids)
    check("B2 preview state", "8 actors ready" in page.locator(".stage-state").inner_text(), page.locator(".stage-state").inner_text())
    shot(page, "01-full-preview")

    page.locator(".speed-btn", has_text="2×").click()
    page.locator('[data-act="run"]').click()
    page.wait_for_timeout(120)
    check("B3 run moves to step 1", "Step 1 / 18" in step_text(page), step_text(page))
    wait_state(page, "complete", timeout=25000)
    check("B4 completed 18 steps", "Step 18 / 18" in step_text(page), step_text(page))
    check("B5 mysql has one row", page.locator(".actor--mysql .db-row:not(.db-row--head)").count() == 1)
    row_text = page.locator(".actor--mysql .db-row:not(.db-row--head)").inner_text()
    check("B6 row contents", "Alice" in row_text and "alice@example.com" in row_text, row_text)
    check("B7 browser jar has 2 cookies", page.locator(".actor--browser .cookie").count() == 2)
    cookies_text = page.locator(".actor--browser .cookie-list").inner_text()
    check("B8 cookie details", "PHPSESSID" in cookies_text and "remember_user" in cookies_text and "1 hour" in cookies_text, cookies_text)
    resp = page.locator(".actor--response .resp-line").all_inner_texts()
    check("B9 response text", resp == ["Welcome, Alice! Your account is ready."], resp)
    check("B10 session slot", "user" in page.locator(".actor--session").inner_text() and "Alice" in page.locator(".actor--session").inner_text())
    check("B11 sql slots filled", page.locator(".actor--sql .sql-slot.is-filled").count() == 2)
    check("B12 gate passed", "passed" in page.locator(".actor--gate .chip").inner_text().lower())
    check("B13 explainer finished", "FINISHED" in page.locator(".explainer-kicker").inner_text(), page.locator(".explainer-kicker").inner_text())
    check("B14 variable pills", page.locator(".cm-pill").count() >= 4, page.locator(".cm-pill").count())
    pill_text = " ".join(page.locator(".cm-pill").all_inner_texts())
    check("B15 pills show user + conn", "$user" in pill_text and "Alice" in pill_text and "$conn" in pill_text, pill_text[:200])
    check("B16 active line follows execution", page.locator(".cm-line.exec-line").count() == 1 and "close" in page.locator(".cm-line.exec-line").inner_text())
    shot(page, "02-full-end")

    for _ in range(3):
        page.locator('[data-act="back"]').click()
        page.wait_for_timeout(80)
    check("B17 step back 3 -> step 15", "Step 15 / 18" in step_text(page), step_text(page))
    check("B18 sql still executed", "executed" in page.locator(".actor--sql .chip").inner_text().lower(), page.locator(".actor--sql .chip").inner_text())
    check("B19 mysql still connected", "connected" in page.locator(".actor--mysql .chip").inner_text().lower())
    check("B20 state paused", page.locator(".stage-state").inner_text().startswith("paused"), page.locator(".stage-state").inner_text())
    for _ in range(5):
        page.locator('[data-act="back"]').click()
        page.wait_for_timeout(60)
    check("B21 step back 8 -> step 10", "Step 10 / 18" in step_text(page), step_text(page))
    check("B22 sql actor removed again", page.locator('.react-flow__node[data-id="sql"]').count() == 0)
    check("B23 response actor removed again", page.locator('.react-flow__node[data-id="response"]').count() == 0)
    check("B24 mysql rows zero before execute", page.locator(".actor--mysql .db-row:not(.db-row--head)").count() == 0)
    check("B25 mysql connected at connect step", "connected" in page.locator(".actor--mysql .chip").inner_text().lower())
    reset_playback(page)
    wait_state(page, "preview")
    check("B26 reset returns to preview", node_ids(page) == ["browser", "filter", "gate", "mysql", "response", "server", "session", "sql"], node_ids(page))
    check("B27 reset explainer idle", "Press Run" in page.locator(".explain-text").inner_text())

    page.locator('[data-act="forward"]').click()
    page.wait_for_timeout(150)
    check("B28 step forward starts at step 1", "Step 1 / 18" in step_text(page), step_text(page))
    check("B29 explainer shows SESSION", "SESSION" in page.locator(".explainer-kicker").inner_text())
    check("B30 execution line highlighted", page.locator(".cm-line.exec-line").count() == 1)
    reset_playback(page)

    # ---------- C. wrong DB password ----------
    toggle_flag(page, "wrongDbPassword")
    page.locator(".speed-btn", has_text="2×").click()
    run_to_end(page, timeout=20000)
    check("C1 halted after 12 steps", page.locator(".stage-state").inner_text() == "halted · 12 steps", page.locator(".stage-state").inner_text())
    check("C2 gate blocked", "blocked" in page.locator(".actor--gate .chip").inner_text().lower(), page.locator(".actor--gate .chip").inner_text())
    check("C3 mysql failed", "failed" in page.locator(".actor--mysql .chip").inner_text().lower())
    err_text = page.locator(".actor--mysql .db-error-body").inner_text()
    check("C4 access denied message", "Access denied" in err_text, err_text)
    check("C5 no rows inserted on failure", page.locator(".actor--mysql .db-row:not(.db-row--head)").count() == 0)
    check("C6 no sql blueprint", page.locator('.react-flow__node[data-id="sql"]').count() == 0)
    check("C7 response halted", page.locator(".actor--response .response-window.is-halted").count() == 1)
    rlines = page.locator(".actor--response .resp-line").all_inner_texts()
    check("C8 halt message in response", bool(rlines) and "Database connection failed: Access denied" in rlines[0], rlines)
    check("C9 explainer is STOP", "STOP" in page.locator(".explainer-kicker").inner_text(), page.locator(".explainer-kicker").inner_text())
    shot(page, "03-wrong-db-password")
    reset_playback(page)
    toggle_flag(page, "wrongDbPassword")

    # ---------- D. empty username ----------
    toggle_flag(page, "emptyUsername")
    run_to_end(page, timeout=20000)
    check("D1 halted after 6 steps", page.locator(".stage-state").inner_text() == "halted · 6 steps", page.locator(".stage-state").inner_text())
    check("D2 gate blocked", "blocked" in page.locator(".actor--gate .chip").inner_text().lower())
    check("D3 no mysql actor spawned", page.locator('.react-flow__node[data-id="mysql"]').count() == 0)
    dlines = page.locator(".actor--response .resp-line").all_inner_texts()
    check("D4 die message", dlines == ["Username is required."], dlines)
    check("D5 only PHPSESSID cookie", page.locator(".actor--browser .cookie").count() == 1 and "PHPSESSID" in page.locator(".actor--browser .cookie-list").inner_text())
    check("D6 session vault empty", page.locator(".actor--session .vault-slot").count() == 0)
    check("D7 explainer says STOP", "STOP" in page.locator(".explainer-kicker").inner_text())
    shot(page, "04-empty-username")
    reset_playback(page)
    toggle_flag(page, "emptyUsername")

    # ---------- E. injection stays data (prepared statement) ----------
    click_preset(page, "prepared-shield")
    open_drawer(page)
    post_group = page.locator(".input-group", has_text="$_POST")
    rows = post_group.locator(".pair-row")
    filled = False
    for i in range(rows.count()):
        key_input = rows.nth(i).locator(".pair-key")
        if key_input.input_value() == "user":
            rows.nth(i).locator(".pair-val").fill("' OR 1=1 --")
            filled = True
            break
    check("E1 edited POST user field", filled)
    page.wait_for_timeout(450)
    close_drawer(page)
    run_to_end(page, timeout=20000)
    check("E2 injection run completes", "complete" in page.locator(".stage-state").inner_text(), page.locator(".stage-state").inner_text())
    check("E3 exactly one row inserted", page.locator(".actor--mysql .db-row:not(.db-row--head)").count() == 1)
    erow = page.locator(".actor--mysql .db-row:not(.db-row--head)").inner_text()
    check("E4 injection text stored literally", "' OR 1=1 --" in erow, erow)
    slot_text = page.locator(".actor--sql .sql-slot.is-filled").first.inner_text()
    check("E5 bound capsule shows raw payload", "OR 1=1" in slot_text, slot_text)
    shot(page, "05-injection-stays-data")

    # ---------- F. live typing resilience ----------
    click_preset(page, "get-post")
    page.locator(".cm-content").click()
    page.keyboard.press("Control+End")
    page.keyboard.type("\n$conn = new mysqli(")
    page.wait_for_timeout(650)
    check("F1 incomplete mysqli spawns mysql actor", page.locator('.react-flow__node[data-id="mysql"]').count() == 1, node_ids(page))
    hint_text = page.locator(".hints").inner_text() if page.locator(".hints").count() > 0 else ""
    check("F2 syntax hints appear while incomplete", page.locator(".hints").count() == 1 and ("Add )" in hint_text or "close this list" in hint_text), hint_text)
    check("F3 still in preview (not running)", page.locator(".stage-state").inner_text().startswith("preview"))
    page.keyboard.type("'localhost', 'root', 'secret', 'demo_app');")
    page.wait_for_timeout(650)
    check("F4 hints clear after completing the call", page.locator(".hints").count() == 0, page.locator(".hints").inner_text() if page.locator(".hints").count() else "")
    check("F5 mysql actor remains", page.locator('.react-flow__node[data-id="mysql"]').count() == 1)
    page.keyboard.press("Control+End")
    page.keyboard.type("\n$broken = ;")
    page.wait_for_timeout(500)
    check("F6 syntax error surfaces a friendly hint", page.locator(".hints").count() == 1 and page.locator(".hints").inner_text().startswith("Line"), page.locator(".hints").inner_text() if page.locator(".hints").count() else "no hints")
    shot(page, "06-syntax-hint")
    click_preset(page, "get-post")

    # ---------- G. bidirectional linking ----------
    click_preset(page, "full-flow")
    line = page.locator(".cm-line", has_text="new mysqli").first
    line.hover()
    page.wait_for_timeout(250)
    check("G1 hovering a line spotlights its actor", page.locator(".actor--mysql.is-spot").count() == 1)
    page.mouse.move(300, 30)
    page.wait_for_timeout(200)
    check("G2 spotlight clears on mouse leave", page.locator(".actor.is-spot").count() == 0)
    page.locator('.react-flow__node[data-id="mysql"] .actor-head').click()
    page.wait_for_timeout(300)
    check("G3 clicking a node highlights source lines", page.locator(".cm-line.linked-line").count() >= 1, page.locator(".cm-line.linked-line").count())
    check("G4 node shows selected state", page.locator(".actor--mysql.is-selected").count() == 1)
    foot = page.locator(".foot-linked").inner_text() if page.locator(".foot-linked").count() else ""
    check("G5 footer describes the link", "linking: mysql" in foot, foot)
    page.locator(".react-flow__pane").click(position={"x": 400, "y": 575})
    page.wait_for_timeout(250)
    check("G6 pane click clears linked lines", page.locator(".cm-line.linked-line").count() == 0)
    shot(page, "07-node-line-linking")

    # ---------- H. drag, persistence, auto-layout ----------
    node = page.locator('.react-flow__node[data-id="mysql"]')
    before_tf = node.evaluate("el => el.style.transform")
    box = page.locator('.react-flow__node[data-id="mysql"] .actor-head').bounding_box()
    cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.mouse.move(cx, cy)
    page.mouse.down()
    page.mouse.move(cx - 90, cy + 50, steps=10)
    page.mouse.up()
    page.wait_for_timeout(300)
    after_tf = node.evaluate("el => el.style.transform")
    check("H1 dragging moves the node", before_tf != after_tf, before_tf + " -> " + after_tf)
    dragged_tf = after_tf
    for _ in range(10):
        page.locator('[data-act="forward"]').click()
        page.wait_for_timeout(40)
    page.wait_for_timeout(200)
    check("H2 dragged position survives stepping", page.locator('.react-flow__node[data-id="mysql"]').evaluate("el => el.style.transform") == dragged_tf)
    reset_playback(page)
    page.wait_for_timeout(300)
    check("H3 dragged position survives reset", page.locator('.react-flow__node[data-id="mysql"]').evaluate("el => el.style.transform") == dragged_tf)
    page.locator('[data-act="layout"]').click()
    page.wait_for_timeout(900)
    laid_tf = page.locator('.react-flow__node[data-id="mysql"]').evaluate("el => el.style.transform")
    check("H4 auto-layout restores default position", laid_tf != dragged_tf and "610px" in laid_tf.replace(" ", ""), laid_tf)
    shot(page, "08-after-autolayout")

    # ---------- J. trilingual switcher & zero layout shift ----------
    click_preset(page, "full-flow")
    page.wait_for_timeout(500)
    pick_lang(page, "en")
    g_en = geom(page)
    code_en = page.locator(".cm-content").inner_text()

    pick_lang(page, "zh-Hans")
    g_hans = geom(page)
    check("J1 简: header copy localizes", "客户端输入" in page.locator('[data-act="inputs"]').inner_text() and "自动排版" in page.locator('[data-act="layout"]').inner_text(), page.locator('[data-act="inputs"]').inner_text())
    check("J2 简: preset + actor labels localized", "完整端到端流程" in page.locator(".preset-title").first.inner_text() and page.locator('.react-flow__node[data-id="browser"] .actor-title').inner_text() == "浏览器")
    check("J3 简: dock + stage localized", "运行" in page.locator('[data-act="run"]').inner_text() and "可视化舞台" in page.locator(".stage-name").inner_text() and "预览" in page.locator(".stage-state").inner_text())
    check("J4 简: PHP code unchanged", page.locator(".cm-content").inner_text() == code_en)

    pick_lang(page, "zh-Hant")
    g_hant = geom(page)
    check("J5 繁: header copy localizes", "用戶端輸入" in page.locator('[data-act="inputs"]').inner_text() and "自動排版" in page.locator('[data-act="layout"]').inner_text())
    check("J6 繁: actor terms use Traditional wording", page.locator('.react-flow__node[data-id="browser"] .actor-title').inner_text() == "瀏覽器" and page.locator('.react-flow__node[data-id="mysql"] .actor-kicker').inner_text() == "資料庫" and page.locator('.react-flow__node[data-id="server"] .actor-title').inner_text() == "PHP 伺服器")
    check("J7 繁: explainer copy localizes", "按「執行」" in page.locator(".explain-text").inner_text() and "指令碼" in page.locator(".explain-text").inner_text(), page.locator(".explain-text").inner_text()[:100])
    for _ in range(10):
        page.locator('[data-act="forward"]').click()
        page.wait_for_timeout(25)
    page.wait_for_timeout(180)
    jt = page.locator(".explain-text").inner_text()
    check("J8 繁: natural tech terms in explanation", "資料庫" in jt and "伺服器" in jt, jt[:120])
    check("J9 繁: TTL text localized", "1 小時" in page.locator(".actor--browser .cookie-list").inner_text(), page.locator(".actor--browser .cookie-list").inner_text())
    shot(page, "09-zh-hant-connect")
    reset_playback(page)
    page.wait_for_timeout(250)

    pick_lang(page, "en")
    check("J10 EN: interface restores", "Client inputs" in page.locator('[data-act="inputs"]').inner_text() and page.locator('.react-flow__node[data-id="browser"] .actor-title').inner_text() == "Browser")
    d1 = max_delta(g_en, g_hans)
    d2 = max_delta(g_en, g_hant)
    check("J11 zero layout shift EN ↔ 简", d1 <= 0.6, round(d1, 2))
    check("J12 zero layout shift EN ↔ 繁", d2 <= 0.6, round(d2, 2))
    row = page.evaluate(
        """() => { const bar = document.querySelector('.topbar'); const kids = [...bar.children].map(c => c.getBoundingClientRect()); const mid = kids.map(k => Math.round((k.y + k.height/2)*10)/10); return {h: Math.round(bar.getBoundingClientRect().height*10)/10, mid, overflow: bar.scrollWidth - bar.clientWidth}; }"""
    )
    check("J13 top bar stays single-row", row["h"] <= 62.5 and len(set(row["mid"])) <= 2 and row["overflow"] <= 1, row)

    pick_lang(page, "zh-Hant")
    page.wait_for_timeout(200)
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(1100)
    check("J14 zh-Hant persists after reload", "is-on" in (page.locator('.lang-switch button[data-lang="zh-Hant"]').get_attribute("class") or "") and page.evaluate("document.documentElement.lang") == "zh-Hant")
    check("J15 persisted language drives UI copy", page.locator('.react-flow__node[data-id="browser"] .actor-title').inner_text() == "瀏覽器")

    page.evaluate(
        """() => { const k = 'php-flow-studio:v1'; const d = JSON.parse(localStorage.getItem(k) || '{}'); d.language = 'zh'; localStorage.setItem(k, JSON.stringify(d)); }"""
    )
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(1100)
    check("J16 legacy 'zh' maps to 简", "is-on" in (page.locator('.lang-switch button[data-lang="zh-Hans"]').get_attribute("class") or "") and page.evaluate("document.documentElement.lang") == "zh-Hans")
    check("J17 legacy mapping shows Simplified copy", page.locator('.react-flow__node[data-id="browser"] .actor-title').inner_text() == "浏览器")
    shot(page, "09b-zh-hans-legacy")
    pick_lang(page, "en")

    # ---------- I. speed scaling (on the full-flow preset) ----------
    click_preset(page, "mysqli-insert")
    page.locator(".speed-btn", has_text="0.25×").click()
    t0 = time.time()
    page.locator('[data-act="run"]').click()
    page.wait_for_function("() => (document.querySelector('.step-count')?.innerText || '').includes('Step 2 /')", timeout=8000)
    dt_slow = time.time() - t0
    check("I1 0.25× slows the first step to ~3.6s", 2.8 <= dt_slow <= 5.2, round(dt_slow, 2))
    page.locator('[data-act="run"]').click()  # pause
    page.wait_for_timeout(150)
    check("I2 pause freezes at step 2", "Step 2 /" in step_text(page), step_text(page))
    page.locator(".speed-btn", has_text="2×").click()
    t1 = time.time()
    page.locator('[data-act="run"]').click()  # resume
    page.wait_for_function("() => (document.querySelector('.step-count')?.innerText || '').includes('Step 3 /')", timeout=4000)
    dt_fast = time.time() - t1
    check("I3 2× resumes quickly (~0.45s)", 0.25 <= dt_fast <= 1.4, round(dt_fast, 2))
    page.locator('[data-act="run"]').click()  # pause
    reset_playback(page)
    page.locator(".speed-btn", has_text="1×").click()

    # ---------- K. live-as-you-type toggle off ----------
    toggle = page.locator(".live-toggle input[type=checkbox]")
    toggle.uncheck(force=True)
    page.wait_for_timeout(300)
    check("K1 live off shows only backbone", node_ids(page) == ["browser", "server"], node_ids(page))
    check("K2 live off hint visible", page.locator(".stage-hint").count() == 1)
    toggle.check(force=True)
    page.wait_for_timeout(500)
    check("K3 live on restores preview", len(node_ids(page)) == 5, node_ids(page))

    # ---------- L. responsive ----------
    page.set_viewport_size({"width": 1024, "height": 768})
    page.wait_for_timeout(600)
    overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    check("L1 no horizontal overflow at 1024", overflow <= 1, overflow)
    check("L2 editor and stage visible at 1024", page.locator(".editor-pane").bounding_box()["width"] > 500 and page.locator(".stage-pane").bounding_box()["width"] > 500)
    shot(page, "10-tablet-1024")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(600)
    overflow2 = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    check("L3 no horizontal overflow at 390", overflow2 <= 1, overflow2)
    check("L4 mobile shows editor + dock", page.locator(".cm-content").is_visible() and page.locator('[data-act="run"]').is_visible())
    shot(page, "11-mobile-390")
    page.set_viewport_size({"width": 1440, "height": 900})
    page.wait_for_timeout(400)

    # ---------- M. global hygiene ----------
    check("M1 no console errors", len(console_errors) == 0, console_errors[:4])
    check("M2 no uncaught page errors", len(page_errors) == 0, page_errors[:4])
    check("M3 no 404/failed responses", len(bad_responses) == 0, bad_responses[:4])

    browser.close()

failed = [r for r in results if not r[1]]
print("\nSUMMARY: " + str(len(results) - len(failed)) + "/" + str(len(results)) + " checks passed")
if failed:
    print("FAILED:")
    for name, _, detail in failed:
        print(" - " + name + (" :: " + str(detail)[:300] if detail else ""))
    sys.exit(1)
