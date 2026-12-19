import time, json
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:5173"; AXE=open("node_modules/axe-core/axe.min.js").read()
ROUTES=["/","/tasks","/calendar","/goals","/habits","/notes","/journal","/finance","/people","/story","/assistant","/settings/ai","/automations","/settings/data"]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); pg=b.new_context(viewport={"width":1366,"height":850}).new_page()
    pg.goto(BASE); pg.get_by_text("Create an account").click(); pg.get_by_label("Your name").fill("Axe"); pg.get_by_label("Email").fill(f"axe{int(time.time())}@example.com"); pg.locator("input[type=password]").fill("correct-horse-battery"); pg.get_by_role("button",name="Create account").click(); pg.wait_for_selector("text=Good")
    seen={}
    for r in ROUTES:
        pg.goto(BASE+r); pg.wait_for_timeout(1200); pg.evaluate(AXE)
        res=pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa']}).then(r=>r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,help:v.help,ex:v.nodes[0].html.slice(0,140)})))")
        for v in res:
            if v["impact"] in ("serious","critical"): seen.setdefault(v["id"],[]).append((r,v))
    for k,l in seen.items(): print(k, l[0][1]["impact"], l[0][1]["help"], "| pages:", [x[0] for x in l], "|", l[0][1]["ex"])
    print("A11Y VIOLATION TYPES:", len(seen))
    b.close()
