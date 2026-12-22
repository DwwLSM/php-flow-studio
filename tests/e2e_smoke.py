"""PHP Flow Studio — end-to-end smoke test (headless Chromium via Playwright).

Usage:
    STUDIO_URL=http://127.0.0.1:4173/php-flow-studio/ python3 tests/e2e_smoke.py
Optional:
    E2E_SHOTS=.tmp/e2e   (directory for screenshots)
    CHROMIUM_PATH=/usr/local/bin/chromium
"""
import os
import re
import sys
import time
import zipfile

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


def hover_center(page, selector, wait=640):
    box = page.locator(selector).first.bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.wait_for_timeout(wait)


def park_pointer(page):
    page.mouse.move(730, 28)  # empty stretch of the top bar: never a glossary trigger
    page.wait_for_timeout(160)


def card_title(page):
    return page.locator(".glossary-title").inner_text()


def studio_rail(page, tab):
    btn = page.locator('[data-rail="' + tab + '"]')
    if "is-on" not in (btn.get_attribute("class") or ""):
        btn.click()
        page.wait_for_timeout(280)


def card_rect(page):
    return page.evaluate(
        """() => { const c = document.querySelector('.glossary-card'); if (!c) return null;
             const r = c.getBoundingClientRect();
             return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, vw: innerWidth, vh: innerHeight }; }"""
    )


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
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, permissions=["clipboard-read", "clipboard-write"])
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
    check("B1 full preview has 8 actors", ids == ["browser", "filter", "gate", "mysql:$conn", "response", "server", "session", "sql"], ids)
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
    check("B26 reset returns to preview", node_ids(page) == ["browser", "filter", "gate", "mysql:$conn", "response", "server", "session", "sql"], node_ids(page))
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
    check("D3 no mysql actor spawned", page.locator('.react-flow__node[data-id="mysql:$conn"]').count() == 0)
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
    check("F1 incomplete mysqli spawns mysql actor", page.locator('.react-flow__node[data-id="mysql:$conn"]').count() == 1, node_ids(page))
    hint_text = page.locator(".hints").inner_text() if page.locator(".hints").count() > 0 else ""
    check("F2 syntax hints appear while incomplete", page.locator(".hints").count() == 1 and ("Add )" in hint_text or "close this list" in hint_text), hint_text)
    check("F3 still in preview (not running)", page.locator(".stage-state").inner_text().startswith("preview"))
    page.keyboard.type("'localhost', 'root', 'secret', 'demo_app');")
    page.wait_for_timeout(650)
    check("F4 hints clear after completing the call", page.locator(".hints").count() == 0, page.locator(".hints").inner_text() if page.locator(".hints").count() else "")
    check("F5 mysql actor remains", page.locator('.react-flow__node[data-id="mysql:$conn"]').count() == 1)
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
    page.locator('.react-flow__node[data-id="mysql:$conn"] .actor-head').click()
    page.wait_for_timeout(300)
    check("G3 clicking a node highlights source lines", page.locator(".cm-line.linked-line").count() >= 1, page.locator(".cm-line.linked-line").count())
    check("G4 node shows selected state", page.locator(".actor--mysql.is-selected").count() == 1)
    foot = page.locator(".foot-linked").inner_text() if page.locator(".foot-linked").count() else ""
    check("G5 footer describes the link", "linking: $conn" in foot, foot)
    page.locator(".react-flow__pane").click(position={"x": 400, "y": 575})
    page.wait_for_timeout(250)
    check("G6 pane click clears linked lines", page.locator(".cm-line.linked-line").count() == 0)
    shot(page, "07-node-line-linking")

    # ---------- H. drag, persistence, auto-layout ----------
    node = page.locator('.react-flow__node[data-id="mysql:$conn"]')
    before_tf = node.evaluate("el => el.style.transform")
    box = page.locator('.react-flow__node[data-id="mysql:$conn"] .actor-head').bounding_box()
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
    check("H2 dragged position survives stepping", page.locator('.react-flow__node[data-id="mysql:$conn"]').evaluate("el => el.style.transform") == dragged_tf)
    reset_playback(page)
    page.wait_for_timeout(300)
    check("H3 dragged position survives reset", page.locator('.react-flow__node[data-id="mysql:$conn"]').evaluate("el => el.style.transform") == dragged_tf)
    page.locator('[data-act="layout"]').click()
    page.wait_for_timeout(900)
    laid_tf = page.locator('.react-flow__node[data-id="mysql:$conn"]').evaluate("el => el.style.transform")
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
    check("J6 繁: actor terms use Traditional wording", page.locator('.react-flow__node[data-id="browser"] .actor-title').inner_text() == "瀏覽器" and page.locator('.react-flow__node[data-id="mysql:$conn"] .actor-kicker').inner_text() == "資料庫" and page.locator('.react-flow__node[data-id="server"] .actor-title').inner_text() == "PHP 伺服器")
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

    # ---------- N. hover glossary popovers ----------
    click_preset(page, "full-flow")
    pick_lang(page, "en")
    page.wait_for_timeout(420)
    page.evaluate(
        """() => {
          window.__gt = { over: 0, open: 0, maxCards: 0 };
          document.addEventListener('pointerover', (e) => {
            const t = e.target instanceof Element ? e.target.closest('[data-gloss]') : null;
            if (t) window.__gt.over = performance.now();
          }, true);
          const mo = new MutationObserver(() => {
            const n = document.querySelectorAll('.glossary-card').length;
            if (n > window.__gt.maxCards) window.__gt.maxCards = n;
            if (n > 0 && !window.__gt.open) window.__gt.open = performance.now();
          });
          mo.observe(document.body, { childList: true, subtree: true });
        }"""
    )
    page.evaluate("() => { window.__gt.over = 0; window.__gt.open = 0; }")
    box = page.locator('.react-flow__node[data-id="browser"] .actor-title').bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.wait_for_timeout(240)
    check("N1 popover waits for the dwell delay", page.locator(".glossary-card").count() == 0, page.locator(".glossary-card").count())
    page.wait_for_selector(".glossary-card", timeout=2500)
    page.wait_for_timeout(120)
    dwell = page.evaluate("() => Math.round(window.__gt.open - window.__gt.over)")
    check("N2 dwell delay is ~400 ms (350-450)", 340 <= dwell <= 480, dwell)
    check("N3 Browser title pairs name + English term", card_title(page) == "Browser · Client", card_title(page))
    body = page.locator(".glossary-body").inner_text()
    check("N4 Browser definition", "HTTP requests" in body and "credentials" in body, body[:90])
    contrast = page.locator(".glossary-contrast").inner_text()
    check("N5 Browser key distinction", "server checks" in contrast, contrast)
    info = page.evaluate(
        """() => {
          const c = document.querySelector('.glossary-card');
          const r = c.getBoundingClientRect();
          const t = document.querySelector('.react-flow__node[data-id="browser"] .actor-title');
          const tb = t.getBoundingClientRect();
          return { parent: c.parentElement === document.body, position: getComputedStyle(c).position, pe: getComputedStyle(c).pointerEvents,
                   role: c.getAttribute('role'), top: r.top, bottom: r.bottom, left: r.left, right: r.right, vw: innerWidth, vh: innerHeight,
                   triggerBottom: tb.bottom, described: t.getAttribute('aria-describedby'), cardId: c.id };
        }"""
    )
    check("N6 single fixed portal on body with pointer-events none", info["parent"] and info["position"] == "fixed" and info["pe"] == "none", info)
    check("N7 portal opens below the trigger inside the viewport", info["top"] >= info["triggerBottom"] and info["left"] >= 7.5 and info["right"] <= info["vw"] - 7.5 and info["bottom"] <= info["vh"] - 7.5, info)
    check("N8 tooltip role + aria-describedby wired to the trigger", info["role"] == "tooltip" and info["described"] == info["cardId"] == "glossary-card", info)
    shot(page, "12-gloss-en")
    hover_center(page, '.react-flow__node[data-id="server"] .actor-title', 700)
    check("N9 moving to another trigger swaps the single card", page.locator(".glossary-card").count() == 1 and page.locator(".glossary-card").get_attribute("data-gloss-card") == "server" and card_title(page) == "PHP server · Server-side script", card_title(page))
    park_pointer(page)
    check("N10 pointer leave closes the popover", page.locator(".glossary-card").count() == 0)
    for sid in ["gate", "filter", "session"]:
        sb = page.locator('.react-flow__node[data-id="' + sid + '"] .actor-title').bounding_box()
        page.mouse.move(sb["x"] + sb["width"] / 2, sb["y"] + sb["height"] / 2)
        page.wait_for_timeout(110)
    park_pointer(page)
    page.wait_for_timeout(520)
    check("N11 fast sweep across nodes opens nothing", page.locator(".glossary-card").count() == 0)
    hover_center(page, '.react-flow__node[data-id="gate"] .actor-title', 620)
    gate_ok = page.locator(".glossary-card").count() == 1 and page.locator(".glossary-card").get_attribute("data-gloss-card") == "gate"
    check("N12 Validation gate popover opens", gate_ok and card_title(page) == "Validation gate · empty() / die()", card_title(page) if gate_ok else "no card")
    page.keyboard.press("Escape")
    page.wait_for_timeout(120)
    check("N13 Escape dismisses and removes aria-describedby", page.locator(".glossary-card").count() == 0 and page.locator('.react-flow__node[data-id="gate"] .actor-title').get_attribute("aria-describedby") is None)
    triggers = [
        ('.react-flow__node[data-id="browser"] .actor-title', "browser", "Browser · Client"),
        ('.react-flow__node[data-id="browser"] .urlbar-text', "get", "URL query · $_GET"),
        ('.react-flow__node[data-id="browser"] .section-label span[data-gloss="post"]', "post", "Form body · $_POST"),
        ('.react-flow__node[data-id="browser"] .section-label span[data-gloss="cookie"]', "cookie", "Cookie jar · setcookie()"),
        ('.react-flow__node[data-id="server"] .actor-title', "server", "PHP server · Server-side script"),
        ('.react-flow__node[data-id="gate"] .actor-title', "gate", "Validation gate · empty() / die()"),
        ('.react-flow__node[data-id="filter"] .actor-title', "filter", "Sanitizer · trim() / htmlspecialchars()"),
        ('.react-flow__node[data-id="session"] .actor-title', "session", "Session"),
        ('.react-flow__node[data-id="sql"] .actor-title', "sql", "SQL blueprint · Prepared statement"),
        ('.react-flow__node[data-id="mysql:$conn"] .actor-title', "mysql", "MySQL database · Table / Field / Record"),
        ('.react-flow__node[data-id="mysql:$conn"] .actor-chip .chip', "mysql-connect", "MySQLi connection · new mysqli"),
        ('.react-flow__node[data-id="response"] .actor-title', "response", "HTTP response · echo / die"),
    ]
    for sel, gid, title in triggers:
        hover_center(page, sel, 620)
        has = page.locator(".glossary-card").count() == 1
        got_id = page.locator(".glossary-card").get_attribute("data-gloss-card") if has else "none"
        got_title = card_title(page) if has else "no card"
        ok = has and got_id == gid and got_title == title
        if ok:
            ok = len(page.locator(".glossary-body").inner_text()) > 20 and len(page.locator(".glossary-contrast").inner_text()) > 8
        check("N14 stage trigger · " + gid, ok, got_id + " / " + got_title)
        park_pointer(page)
    check("N15 only one popover ever mounted", page.evaluate("() => window.__gt.maxCards") == 1, page.evaluate("() => window.__gt.maxCards"))
    open_drawer(page)
    hover_center(page, '.input-group .inline-code[data-gloss="get"]', 620)
    get_ok = page.locator(".glossary-card").count() == 1 and page.locator(".glossary-card").get_attribute("data-gloss-card") == "get"
    check("N16 drawer $_GET chip explains URL query", get_ok and card_title(page) == "URL query · $_GET" and "?key=value" in page.locator(".glossary-body").inner_text(), card_title(page) if get_ok else "no card")
    hover_center(page, '.input-group .inline-code[data-gloss="post"]', 620)
    post_ok = page.locator(".glossary-card").count() == 1 and page.locator(".glossary-card").get_attribute("data-gloss-card") == "post"
    check("N17 drawer $_POST chip explains form body", post_ok and card_title(page) == "Form body · $_POST" and "not encrypted" in page.locator(".glossary-contrast").inner_text(), card_title(page) if post_ok else "no card")
    park_pointer(page)
    close_drawer(page)
    hover_center(page, '.react-flow__node[data-id="browser"] .actor-title', 620)
    check("N18 popover open before drag", page.locator(".glossary-card").count() == 1)
    mysql_node = page.locator('.react-flow__node[data-id="mysql:$conn"]')
    before_tf = mysql_node.evaluate("el => el.style.transform")
    mb = page.locator('.react-flow__node[data-id="mysql:$conn"] .actor-head').bounding_box()
    mx, my = mb["x"] + mb["width"] / 2, mb["y"] + mb["height"] / 2
    page.mouse.move(mx, my)
    page.wait_for_timeout(50)
    page.mouse.down()
    page.wait_for_timeout(40)
    check("N19 pointerdown dismisses the popover immediately", page.locator(".glossary-card").count() == 0)
    page.mouse.move(mx - 84, my + 46, steps=9)
    page.wait_for_timeout(150)
    check("N20 no popover appears while dragging", page.locator(".glossary-card").count() == 0)
    page.mouse.up()
    page.wait_for_timeout(620)
    after_tf = mysql_node.evaluate("el => el.style.transform")
    check("N21 drag moves the node and the popover stays shut", before_tf != after_tf and page.locator(".glossary-card").count() == 0, before_tf + " -> " + after_tf)
    page.locator('[data-act="layout"]').click()
    page.wait_for_timeout(900)
    park_pointer(page)
    g_before = geom(page)
    scroll_before = page.evaluate("() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]")
    hover_center(page, '.react-flow__node[data-id="session"] .actor-title', 620)
    check("N22 popover open for the shift probe", page.locator(".glossary-card").count() == 1)
    g_open = geom(page)
    scroll_open = page.evaluate("() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]")
    shift = max_delta(g_before, g_open)
    check("N23 zero layout shift while a popover is open", shift == 0 and scroll_before == scroll_open, [shift, scroll_before, scroll_open])
    page.keyboard.press("Escape")
    park_pointer(page)
    page.locator(".react-flow__pane").click(position={"x": 500, "y": 560})
    page.wait_for_timeout(150)
    page.keyboard.press("Shift")  # keyboard modality so :focus-visible matches
    page.evaluate("() => document.querySelector('.react-flow__node[data-id=\"sql\"] .actor-title').focus()")
    page.wait_for_timeout(100)
    check("N24 focus dwell is not instant (closed at 100 ms)", page.locator(".glossary-card").count() == 0)
    page.wait_for_timeout(380)
    check("N25 keyboard focus opens the popover", page.locator(".glossary-card").count() == 1 and page.locator(".glossary-card").get_attribute("data-gloss-card") == "sql", page.locator(".glossary-card").count())
    page.keyboard.press("Escape")
    page.wait_for_timeout(120)
    page.evaluate("() => document.activeElement && document.activeElement.blur()")
    reset_playback(page)
    page.wait_for_timeout(200)
    for _ in range(5):
        page.locator('[data-act="forward"]').click()
        page.wait_for_timeout(40)
    page.wait_for_timeout(180)
    check("N26 playback parked at step 5", "Step 5 / 18" in step_text(page), step_text(page))
    code_before = page.locator(".cm-content").inner_text()
    bb = page.locator('.react-flow__node[data-id="browser"] .actor-head').bounding_box()
    page.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2)
    page.mouse.down()
    page.mouse.move(bb["x"] + bb["width"] / 2 - 34, bb["y"] + bb["height"] / 2 + 22, steps=6)
    page.mouse.up()
    page.wait_for_timeout(220)
    drag_tf = page.locator('.react-flow__node[data-id="browser"]').evaluate("el => el.style.transform")
    hover_center(page, '.react-flow__node[data-id="session"] .actor-title', 620)
    ses_ok = page.locator(".glossary-card").count() == 1 and page.locator(".glossary-card").get_attribute("data-gloss-card") == "session"
    check("N27 EN session popover opens mid-run", ses_ok and card_title(page) == "Session" and "stateless" in page.locator(".glossary-body").inner_text(), card_title(page) if ses_ok else "no card")
    page.evaluate("() => { window.__noReload = 1; document.querySelector('.lang-switch button[data-lang=\"zh-Hant\"]').click(); }")
    page.wait_for_timeout(300)
    hant_ok = page.locator(".glossary-card").count() == 1 and page.locator(".glossary-card").get_attribute("data-gloss-card") == "session"
    hant_body = page.locator(".glossary-body").inner_text() if hant_ok else ""
    hant_contrast = page.locator(".glossary-contrast").inner_text() if hant_ok else ""
    check("N28 switching to 繁 updates the open popover in place", hant_ok and card_title(page) == "伺服器工作階段 · Session", card_title(page) if hant_ok else "no card")
    check("N29 繁 copy uses natural HK terms", "無狀態協定" in hant_body and "工作階段" in hant_body and "伺服器" in hant_body and "工作階段資料留在伺服器" in hant_contrast and "憑證" in hant_contrast, hant_body[:80])
    check("N30 繁 renders PHPSESSID as inline code", page.locator(".glossary-card .inline-code", has_text="PHPSESSID").count() == 1)
    rect = card_rect(page)
    check("N31 card stays clamped after the copy changes", rect is not None and rect["left"] >= 7.5 and rect["right"] <= rect["vw"] - 7.5 and rect["top"] >= 7.5 and rect["bottom"] <= rect["vh"] - 7.5, rect)
    check(
        "N32 no reload, code / cursor / dragged node preserved",
        page.evaluate("() => window.__noReload") == 1
        and page.locator(".cm-content").inner_text() == code_before
        and "第 5 / 18 步" in step_text(page)
        and page.locator('.react-flow__node[data-id="browser"]').evaluate("el => el.style.transform") == drag_tf
        and page.evaluate("() => document.documentElement.lang") == "zh-Hant",
        [page.evaluate("() => window.__noReload"), step_text(page), drag_tf],
    )
    shot(page, "13-gloss-zh-hant")
    page.evaluate("() => document.querySelector('.lang-switch button[data-lang=\"zh-Hans\"]').click()")
    page.wait_for_timeout(300)
    hans_ok = page.locator(".glossary-card").count() == 1
    hans_body = page.locator(".glossary-body").inner_text() if hans_ok else ""
    check("N33 switching to 简 updates the same card", hans_ok and card_title(page) == "服务器会话 · Session" and "无状态协议" in hans_body and "会话编号" in hans_body, (card_title(page) if hans_ok else "no card") + " / " + hans_body[:40])
    page.evaluate("() => document.querySelector('.lang-switch button[data-lang=\"en\"]').click()")
    page.wait_for_timeout(300)
    en_ok = page.locator(".glossary-card").count() == 1
    check("N34 switching back to EN restores English copy", en_ok and card_title(page) == "Session" and "stateless" in page.locator(".glossary-body").inner_text(), card_title(page) if en_ok else "no card")
    page.keyboard.press("Escape")
    page.wait_for_timeout(100)
    body_text = page.evaluate("() => document.body.innerText")
    check("N35 no exam / curriculum labels in the UI", re.search(r"\bDSE\b|Exam Focus|\bexam\b|考試|考试", body_text, re.I) is None)
    reset_playback(page)
    page.wait_for_timeout(300)
    for sel, gid in [
        ('.react-flow__node[data-id="mysql:$conn"] .actor-title', "mysql"),
        ('.react-flow__node[data-id="sql"] .actor-title', "sql"),
        ('.react-flow__node[data-id="response"] .actor-title', "response"),
    ]:
        hover_center(page, sel, 620)
        rect = card_rect(page)
        ok = rect is not None and rect["left"] >= 7.5 and rect["right"] <= rect["vw"] - 7.5 and rect["top"] >= 7.5 and rect["bottom"] <= rect["vh"] - 7.5
        check("N36 viewport clamp near the right edge · " + gid, ok, rect)
        park_pointer(page)
    page.locator('[data-act="layout"]').click()
    page.wait_for_timeout(900)
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(700)
    loc = page.locator('.react-flow__node[data-id="browser"] .actor-title')
    loc.scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    lb = loc.bounding_box()
    page.mouse.move(lb["x"] + lb["width"] / 2, lb["y"] + lb["height"] / 2)
    page.wait_for_timeout(700)
    mrect = card_rect(page)
    check(
        "N37 mobile popover stays inside the 390 px viewport",
        page.locator(".glossary-card").count() == 1 and mrect is not None and mrect["left"] >= 7.5 and mrect["right"] <= 390 - 7.5 and mrect["top"] >= 7.5 and mrect["bottom"] <= 844 - 7.5 and mrect["width"] <= 390 - 16,
        mrect,
    )
    shot(page, "14-gloss-mobile")
    page.keyboard.press("Escape")
    page.set_viewport_size({"width": 1440, "height": 900})
    page.wait_for_timeout(500)
    page.evaluate("() => window.scrollTo(0, 0)")
    page.wait_for_timeout(300)

    # ---------- O. multi-database Learning Theater (v2) ----------
    click_preset(page, "dual-db")
    pick_lang(page, "en")
    page.wait_for_timeout(500)
    o_ids = node_ids(page)
    check("O1 dual preset previews two database actors", o_ids == ["browser", "filter", "mysql:$conn", "mysql:$conn2", "response", "server", "sql"], o_ids)
    check("O2 focus-expand: one DB expanded, one compact pill", page.locator(".actor--mysql.is-collapsed").count() == 1 and page.locator(".actor--mysql:not(.is-collapsed)").count() == 1)
    pills = page.locator(".actor--mysql .db-id-pill").all_inner_texts()
    check("O3 identity pills show var · host", "$conn · localhost" in pills and "$conn2 · 129.23.12.23" in pills, pills)
    compact = page.locator(".actor--mysql.is-collapsed .db-compact").inner_text().replace("\n", " ")
    check("O4 compact pill shows host/db + row badge", "demo_app" in compact and "Rows:" in compact, compact)
    b0 = page.locator('.react-flow__node[data-id="mysql:$conn"] .actor').bounding_box()
    b1 = page.locator('.react-flow__node[data-id="mysql:$conn2"] .actor').bounding_box()
    check("O5 adaptive layout stacks DB actors without overlap", b1["y"] > b0["y"] + b0["height"] - 6 and b1["y"] - b0["y"] > 100, [round(b0["y"], 1), round(b1["y"], 1)])
    shot(page, "15-dual-preview")
    page.locator(".speed-btn", has_text="2×").click()
    run_to_end(page, timeout=30000)
    check("O6 dual preset completes (20 steps)", "20 steps" in page.locator(".stage-state").inner_text(), page.locator(".stage-state").inner_text())
    check("O7 response summarises the sync", page.locator(".actor--response .resp-line").all_inner_texts() == ["Synced to both databases: Alice"], page.locator(".actor--response .resp-line").all_inner_texts())
    chips = [t.lower() for t in page.locator(".actor--mysql .chip").all_inner_texts()]
    check("O8 close() closed only $conn, $conn2 stays connected", sorted(chips) == ["closed", "connected"], chips)
    check("O9 expanded DB shows its row; compact shows count", page.locator(".actor--mysql:not(.is-collapsed) .db-row:not(.db-row--head)").count() == 1 and "Rows: 1" in page.locator(".actor--mysql.is-collapsed .db-compact").inner_text(), page.locator(".actor--mysql.is-collapsed .db-compact").inner_text().replace("\n", " "))
    page.locator('.react-flow__node[data-id="mysql:$conn2"] .actor-head').click()
    page.wait_for_timeout(450)
    check("O10 clicking a collapsed DB expands it", page.locator('.react-flow__node[data-id="mysql:$conn2"] .actor--mysql:not(.is-collapsed)').count() == 1 and page.locator('.react-flow__node[data-id="mysql:$conn"] .actor--mysql.is-collapsed').count() == 1)
    row2 = page.locator('.react-flow__node[data-id="mysql:$conn2"] .db-row:not(.db-row--head)').inner_text()
    check("O11 the newly expanded DB shows its own table row", "Alice" in row2, row2.replace("\n", " "))
    shot(page, "16-dual-complete")
    page.locator(".react-flow__pane").click(position={"x": 480, "y": 560})
    page.wait_for_timeout(200)
    reset_playback(page)
    page.locator(".speed-btn", has_text="1×").click()
    click_preset(page, "full-flow")
    page.wait_for_timeout(500)
    check("O12 single database renders exactly like before", page.locator(".actor--mysql").count() == 1 and page.locator(".actor--mysql.is-collapsed").count() == 0 and page.locator('.react-flow__node[data-id="mysql:$conn"] .db-row--head').count() == 1)

    # ---------- P. settings gear, hash routing & lazy Studio loading ----------
    page.goto(URL, wait_until="networkidle")
    page.wait_for_selector('.react-flow__node[data-id="browser"]', timeout=30000)
    page.wait_for_timeout(700)
    res_before = page.evaluate("() => performance.getEntriesByType('resource').map(e => e.name)")
    leaked = [n.split("/")[-1] for n in res_before if "php_8_3" in n or "StudioApp-" in n]
    check("P1 theater loads no PHP-Wasm or Studio chunk", len(leaked) == 0, leaked)
    gear_pos = page.evaluate(
        """() => { const bar = document.querySelector('.topbar'); const kids = [...bar.children].map(c => c.getBoundingClientRect());
             const mids = kids.map(k => Math.round((k.y + k.height/2)*10)/10); const actions = document.querySelector('.topbar-actions');
             const last = actions.lastElementChild; return { h: Math.round(bar.getBoundingClientRect().height*10)/10, mids: new Set(mids).size,
             overflow: bar.scrollWidth - bar.clientWidth, last: last ? last.className : '', lastRight: last ? Math.round(last.getBoundingClientRect().right) : 0, vw: innerWidth }; }"""
    )
    check("P2 top bar stays single-row with the gear at the far right", gear_pos["h"] <= 62.5 and gear_pos["mids"] <= 2 and gear_pos["overflow"] <= 1 and "settings-wrap" in gear_pos["last"] and gear_pos["vw"] - gear_pos["lastRight"] <= 20, gear_pos)
    page.locator('[data-act="settings"]').click()
    page.wait_for_timeout(220)
    items = page.locator(".settings-item").all_inner_texts()
    check("P3 settings menu lists mode + workspace actions", len(items) == 4 and "Open Web Studio" in items[0] and "Reset virtual database" in items[1] and "Copy Studio link" in items[2] and "Editor font size" in items[3], items)
    page.locator('[data-act="copy-studio-link"]').click()
    page.wait_for_timeout(300)
    clip = page.evaluate("async () => { try { return await navigator.clipboard.readText(); } catch (e) { return 'ERR:' + e; } }")
    check("P4 copy Studio link puts the shareable URL on the clipboard", isinstance(clip, str) and clip.endswith("#/studio") and "/php-flow-studio/" in clip, clip)
    page.locator('[data-act="font-size"]').click()
    page.wait_for_timeout(180)
    check("P5 editor font-size toggle persists 15px", page.locator(".settings-value").inner_text() == "15px" and page.evaluate("() => JSON.parse(localStorage.getItem('php-flow-studio:studio-ui') || '{}').fontSize") == 15)
    page.locator('[data-act="font-size"]').click()
    page.wait_for_timeout(140)
    page.locator('[data-act="open-studio"]').click()
    page.wait_for_selector(".studio", timeout=90000)
    page.wait_for_timeout(500)
    check("P6 gear switches to #/studio without a page reload", page.evaluate("() => location.hash") == "#/studio" and "Web Studio" in page.title(), [page.evaluate("() => location.hash"), page.title()])
    res_after = page.evaluate("() => performance.getEntriesByType('resource').map(e => e.name)")
    check("P7 Studio chunk + PHP-Wasm load only after entering Studio", any("php_8_3" in n for n in res_after) and any("StudioApp-" in n for n in res_after), [n.split("/")[-1] for n in res_after if "php_8_3" in n or "StudioApp-" in n][:4])
    page.wait_for_timeout(1400)
    check("P8 status bar reports PHP 8.3 ready", "PHP 8.3 ready" in page.locator(".studio-status").inner_text(), page.locator(".studio-status").inner_text().replace("\n", " | ")[:80])

    # ---------- Q. Web Studio: real PHP-Wasm + virtual MySQLi ----------
    fr = page.frame_locator(".preview-frame")
    fr.locator("h1", has_text="Guestbook").wait_for(timeout=20000)
    check("Q1 Studio boots with the guestbook project rendered by PHP", page.locator(".tab").all_inner_texts() == ["index.php"] and "Guestbook" in fr.locator("h1").inner_text(), page.locator(".tab").all_inner_texts())
    before_tx = page.locator(".req-hop").count()
    page.locator('[data-act="studio-save"]').click()
    page.wait_for_timeout(750)
    check("Q2 Save & run reloads the preview through the router", page.locator(".req-hop").count() > before_tx, [before_tx, page.locator(".req-hop").count()])
    fr.locator('input[name="name"]').fill("Ada")
    fr.locator('textarea[name="message"]').fill("Hello from Studio")
    fr.locator('button[type="submit"]').click()
    fr.locator(".pill", has_text="2 entries").wait_for(timeout=12000)
    first_li = fr.locator("li").first.inner_text()
    check("Q3 form POST inserts a row and redirects back", "Ada" in first_li and fr.locator("li").count() == 2, first_li.replace("\n", " ")[:70])
    q_hops = [h.replace("\n", " ") for h in page.locator(".req-hop").all_inner_texts()[:3]]
    check("Q4 request log shows POST → 302 redirect → GET 200", any(h.startswith("POST /index.php 302") and "Redirect" in h for h in q_hops) and any(h.startswith("GET /index.php 200") for h in q_hops), q_hops)
    page.locator('[data-panel-tab="sql"]').click()
    page.wait_for_timeout(220)
    sql_rows = [s.replace("\n", " ") for s in page.locator(".sql-row").all_inner_texts()]
    check("Q5 SQL log records the prepared INSERT with its parameters", any("INSERT" in s and "Ada" in s and "Hello from Studio" in s for s in sql_rows), len(sql_rows))
    shot(page, "17-studio-guestbook")
    studio_rail(page, "database")
    page.wait_for_timeout(280)
    card_head = page.locator(".db-card-head").inner_text().replace("\n", " ") if page.locator(".db-card").count() else "no db card"
    check("Q6 inspector lists the virtual database and its rows", page.locator(".db-card").count() == 1 and page.locator(".db-grid tbody tr").count() >= 2 and "demo_app" in card_head, card_head)
    page.locator(".quick-input").fill("SELECT COUNT(*) AS n FROM entries")
    page.locator('[data-act="db-run-sql"]').click()
    page.wait_for_timeout(550)
    qr = page.locator(".quick-result").inner_text().replace("\n", " ").strip()
    check("Q7 quick SQL runner returns the live count", "N" in qr and "2" in qr and "Session" not in qr, qr[:60])
    studio_rail(page, "explorer")
    page.wait_for_timeout(140)
    page.locator('[data-template="login"] [data-act="load-template"]').click()
    fr.locator("h1", has_text="Sign in").wait_for(timeout=15000)
    page.wait_for_function("() => document.querySelectorAll('.tree-file').length >= 6", timeout=8000)
    page.wait_for_timeout(200)
    tabs_now = page.locator(".tab").all_inner_texts()
    sign_h1 = fr.locator("h1").inner_text()
    tree_count = page.locator(".tree-file").count()
    q8_ok = tree_count >= 6 and "Sign in" in sign_h1 and tabs_now == ["index.php"]
    check("Q8 loading a starter swaps files, tabs and preview", q8_ok, [tabs_now, tree_count, sign_h1[:30]])
    cm_txt = page.locator(".cm-content").inner_text()
    check("Q9 editor shows the new template source", "session_start" in cm_txt and "Location: dashboard.php" in cm_txt, cm_txt[:70].replace("\n", " "))
    fr.locator('input[name="password"]').fill("secret123")
    fr.locator('button[type="submit"]').click()
    fr.locator("h1", has_text="Welcome back, alice!").wait_for(timeout=15000)
    check("Q10 login posts to login.php, follows header(Location) and guards the dashboard", page.locator('[data-act="pv-url"]').input_value() == "/dashboard.php", page.locator('[data-act="pv-url"]').input_value())
    page.locator('[data-panel-tab="state"]').click()
    page.wait_for_timeout(220)
    state_txt = page.locator(".state-grid").inner_text().replace("\n", " ")
    check("Q11 state snapshot shows $_SESSION and the PHPSESSID cookie", "user" in state_txt and "alice" in state_txt and "PHPSESSID" in state_txt, state_txt[:120])
    shot(page, "18-studio-login")
    page.evaluate("() => { window.__studioProbe = 41; document.querySelector('.studio-topbar [data-lang=\"zh-Hant\"]').click(); }")
    page.wait_for_timeout(450)
    check("Q12 繁 switch updates Studio copy in place (no reload)", page.locator(".side-title").first.inner_text() == "檔案總管" and "儲存並執行" in page.locator('[data-act="studio-save"]').inner_text() and page.evaluate("() => window.__studioProbe") == 41, page.locator(".side-title").first.inner_text())
    check("Q13 preview + session survive the language switch", "Welcome back, alice!" in fr.locator("h1").inner_text() and page.locator('[data-act="pv-url"]').input_value() == "/dashboard.php")
    page.reload(wait_until="domcontentloaded")
    page.wait_for_selector(".studio", timeout=90000)
    page.wait_for_timeout(1600)
    fr = page.frame_locator(".preview-frame")
    fr.locator("h1", has_text="Welcome back, alice!").wait_for(timeout=20000)
    check("Q14 reload restores project, database, cookies and session", page.locator('[data-act="pv-url"]').input_value() == "/dashboard.php" and page.locator(".side-title").first.inner_text() == "檔案總管", [page.locator('[data-act="pv-url"]').input_value(), page.locator(".side-title").first.inner_text()])
    page.evaluate("() => document.querySelector('.studio-topbar [data-lang=\"en\"]').click()")
    page.wait_for_timeout(320)
    studio_rail(page, "templates")
    page.locator('[data-template-card="blank"] [data-act="load-template-panel"]').click()
    fr.locator("h1", has_text="Hello from PHP").wait_for(timeout=15000)
    check("Q15 blank template renders a loop and a date", "Server time:" in fr.locator("body").inner_text())
    page.locator(".cm-content").click()
    page.keyboard.press("Control+a")
    page.keyboard.type("<?php undefined_helper_fn();")
    page.wait_for_timeout(380)
    check("Q16 editing marks the tab dirty", page.locator(".tab-dirty").count() >= 1, page.locator(".tab-dirty").count())
    page.keyboard.press("Control+s")
    page.wait_for_timeout(1000)
    err_rows = [e.replace("\n", " ") for e in page.locator(".err-row").all_inner_texts()]
    check("Q17 runtime errors surface in the PHP errors panel", page.locator(".err-row").count() >= 1 and any("undefined_helper_fn" in e for e in err_rows), err_rows[:1])
    check("Q18 preview status reflects the 500 error", page.locator(".pv-status").inner_text() == "500", page.locator(".pv-status").inner_text())
    check("Q19 editor decorates the failing PHP line", page.locator(".cm-line.cm-studio-error").count() >= 1, page.locator(".cm-line.cm-studio-error").count())
    page.locator(".err-row").first.click()
    page.wait_for_timeout(280)
    check("Q20 clicking an error jumps to the file and keeps it open", page.locator(".editor-host").is_visible() and page.locator(".cm-line.cm-studio-error").count() >= 1)
    shot(page, "19-studio-error")
    studio_rail(page, "templates")
    page.locator('[data-template-card="guestbook"] [data-act="load-template-panel"]').click()
    fr.locator("h1", has_text="Guestbook").wait_for(timeout=15000)
    page.locator('[data-act="pv-mobile"]').click()
    page.wait_for_timeout(280)
    check("Q21 desktop/mobile preview toggle", page.locator(".preview-stage.is-mobile").count() == 1)
    page.locator('[data-act="pv-desktop"]').click()
    page.wait_for_timeout(220)
    w_before = page.locator(".studio-preview-col").bounding_box()["width"]
    sash = page.locator(".studio-work > .sash--v").bounding_box()
    sx, sy = sash["x"] + sash["width"] / 2, sash["y"] + sash["height"] / 2
    page.mouse.move(sx, sy)
    page.mouse.down()
    page.mouse.move(sx - 70, sy, steps=6)
    page.mouse.up()
    page.wait_for_timeout(280)
    w_after = page.locator(".studio-preview-col").bounding_box()["width"]
    check("Q22 dragging the sash resizes the preview pane", w_after - w_before > 30, [round(w_before), round(w_after)])
    studio_rail(page, "templates")
    dl_dir = SHOTS or ".tmp"
    os.makedirs(dl_dir, exist_ok=True)
    zip_path = os.path.join(dl_dir, "export-project.zip")
    with page.expect_download(timeout=15000) as dl:
        page.locator('[data-act="export-zip"]').click()
    dl.value.save_as(zip_path)
    zf = zipfile.ZipFile(zip_path)
    names = zf.namelist()
    check("Q23 export .zip is a valid archive with project files + schema.sql", zf.testzip() is None and "index.php" in names and "db.php" in names and "style.css" in names and "schema.sql" in names and "README.txt" in names, names)
    schema_txt = zf.read("schema.sql").decode("utf-8")
    check("Q24 schema.sql is MySQL-compatible DDL with data", "CREATE DATABASE IF NOT EXISTS" in schema_txt and "AUTO_INCREMENT" in schema_txt and "INSERT INTO" in schema_txt, schema_txt[:70].replace("\n", " "))
    schema_path = os.path.join(dl_dir, "schema.sql")
    with page.expect_download(timeout=15000) as dl2:
        page.locator('[data-act="export-schema"]').click()
    dl2.value.save_as(schema_path)
    check("Q25 one-click schema.sql export", dl2.value.suggested_filename == "schema.sql" and os.path.getsize(schema_path) > 60, os.path.getsize(schema_path))
    page.locator('[data-act="settings"]').click()
    page.wait_for_timeout(240)
    check("Q26 Studio gear exposes Back to Learning Theater", "Back to Learning Theater" in page.locator(".settings-item").first.inner_text(), page.locator(".settings-item").first.inner_text())
    page.locator('[data-act="reset-db"]').click()
    page.wait_for_timeout(700)
    studio_rail(page, "database")
    page.wait_for_timeout(300)
    db_cards = page.locator(".db-card").count()
    empty_hint = page.locator(".db-empty-hint").count()
    studio_rail(page, "explorer")
    page.wait_for_timeout(150)
    check("Q27 reset clears virtual databases but keeps project files", db_cards == 0 and empty_hint == 1 and page.locator(".tree-file").count() >= 3, [db_cards, empty_hint, page.locator(".tree-file").count()])
    page.locator('[data-act="settings"]').click()
    page.wait_for_timeout(240)
    page.locator('[data-act="open-theater"]').click()
    page.wait_for_timeout(800)
    check("Q28 settings gear returns to the Learning Theater", page.locator(".topbar").count() == 1 and page.locator(".workspace").count() == 1 and page.evaluate("() => location.hash") in ("#/", ""), page.evaluate("() => location.hash"))
    page.evaluate("() => window.scrollTo(0, 0)")
    page.wait_for_timeout(300)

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
