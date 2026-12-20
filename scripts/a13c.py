import time, re
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:4173"; fails=[]; AXE=open("/tmp/e2e/node_modules/axe-core/axe.min.js").read()
def check(n,ok,d=""):
    print(("PASS " if ok else "FAIL ")+n+(f" - {d}" if d and not ok else ""))
    if not ok: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); pg=b.new_context(viewport={"width":1366,"height":1100}).new_page(); errs=[]
    pg.on("pageerror",lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.get_by_text("Create an account").click(); pg.get_by_label("Your name").fill("Asha Rao"); pg.get_by_label("Email").fill(f"a13c{int(time.time())}@example.com"); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Create")).click(); pg.wait_for_selector("text=Good",timeout=15000)
    pg.goto(BASE+"/companion"); pg.get_by_role("tab",name="Settings").click(); pg.wait_for_selector("text=Simple shapes")
    check("17 diverse presets offered", pg.get_by_label(re.compile("^Use the look called")).count()==17)
    pg.get_by_label("Use the look called Sam").click(); pg.wait_for_selector("[data-testid=avatar-editor]",timeout=8000)
    check("editor shows after choosing a person", pg.get_by_test_id("avatar-editor").count()==1)
    pg.get_by_role("button",name="Skin tone 2 of 10",exact=True).click(); pg.wait_for_timeout(600); pg.get_by_role("button",name="Hair colour 7 of 9",exact=True).click(); pg.wait_for_timeout(600)
    pg.get_by_role("combobox",name="Head covering").click(); pg.get_by_role("option",name="Turban").click(); pg.wait_for_timeout(700)
    pg.get_by_role("combobox",name="Pronouns for my companion").click(); pg.get_by_role("option",name="they/them").click(); pg.wait_for_timeout(700)
    pg.screenshot(path="/tmp/shots/picker.png",full_page=True)
    pg.goto(BASE+"/tasks"); pg.wait_for_selector("[data-testid=dock-open]"); lab=pg.get_by_test_id("dock-open").locator("svg").first.get_attribute("aria-label") or ""
    check("choice persisted and shown in the dock on another page", "skin tone 2" in lab and "turban" in lab, lab)
    pg.goto(BASE+"/companion"); pg.get_by_role("tab",name="Settings").click(); pg.wait_for_selector("text=Simple shapes")
    pg.evaluate(AXE); v=pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa']}).then(r=>r.violations.map(v=>v.id+': '+v.nodes.map(n=>n.html.slice(0,80)).join(' | ')))"); check("axe on picker", not v, str(v))
    check("no page errors", not errs, str(errs[:3])); b.close()
print("FAILS:",fails)
