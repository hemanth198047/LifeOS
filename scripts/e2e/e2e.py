import time, json, sys
from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:5173"
ROUTES = ["/", "/inbox", "/tasks", "/calendar", "/planner", "/projects", "/goals", "/vision", "/habits", "/routines", "/focus", "/time", "/notes", "/journal", "/wellbeing", "/reviews", "/analytics", "/progress", "/templates", "/family", "/people", "/finance", "/learning", "/career", "/documents", "/travel", "/story", "/assistant", "/settings/ai", "/automations", "/settings/data", "/life-areas"]
fails = []
def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" - {detail}" if detail and not ok else ""))
    if not ok: fails.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pg = b.new_context(viewport={"width": 1366, "height": 850}).new_page(); errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)))
    pg.on("response", lambda r: errs.append(f"HTTP {r.status} {r.url}") if r.status >= 500 else None)
    email = f"e2e{int(time.time())}@example.com"; pw = "correct-horse-battery"
    pg.goto(BASE); pg.get_by_text("Create an account").click()
    pg.get_by_label("Your name").fill("E2E Tester"); pg.get_by_label("Email").fill(email); pg.locator("input[type=password]").fill(pw)
    pg.get_by_role("button", name="Create account").click(); pg.wait_for_selector("text=Good", timeout=15000)
    check("register and land on Today", True)
    tok = pg.evaluate("""async ([e,p]) => (await (await fetch('/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:e,password:p})})).json()).accessToken""", [email, pw])
    H = {"Authorization": "Bearer " + tok, "Content-Type": "application/json"}
    ws = pg.request.get(BASE + "/api/v1/workspaces", headers=H).json()[0]["id"]; W = f"{BASE}/api/v1/workspaces/{ws}"
    goal = pg.request.post(W + "/goals", headers=H, data=json.dumps({"title": "Run a marathon", "horizon": "annual"})).json()["id"]
    contact = pg.request.post(W + "/people/contacts", headers=H, data=json.dumps({"name": "Coach Priya"})).json()["id"]
    place = pg.request.post(W + "/places", headers=H, data=json.dumps({"name": "City Park"})).json()["id"]
    pg.reload(); pg.wait_for_selector("text=Good")
    # quick capture with who / where / why
    pg.keyboard.press("q"); pg.get_by_placeholder("Call the electrician").fill("Long run on Sunday p2"); pg.get_by_role("button", name="Add who, where, why").click()
    for label, option in [("Why (goal)", "Run a marathon"), ("Who (contact)", "Coach Priya"), ("Where (place)", "City Park")]:
        pg.get_by_role("combobox", name=label).click(); pg.get_by_role("option", name=option).click()
    pg.get_by_role("button", name="Add task").click(); pg.wait_for_timeout(1500)
    tasks = pg.request.get(W + "/tasks?view=all", headers=H).json(); t = next((x for x in tasks if x["title"].startswith("Long run")), None)
    check("quick capture created task", t is not None)
    if t:
        st = pg.request.get(f"{W}/story/task/{t['id']}", headers=H).json()["story"]
        check("quick capture linked why", any(x["title"] == "Run a marathon" for x in st["why"]))
        check("quick capture linked who", any(x["title"] == "Coach Priya" for x in st["who"]))
        check("quick capture linked where", any(x["title"] == "City Park" for x in st["where"]))
        # Story panel in the task drawer
        pg.goto(BASE + "/tasks"); pg.get_by_text("Long run").first.click(); pg.wait_for_timeout(800)
        pg.get_by_role("button", name="Story").first.click(); pg.wait_for_timeout(1200)
        body = pg.inner_text("body")
        check("story drawer shows the six questions", all(w in body for w in ["Who", "What", "When", "Where", "Why", "How"]))
        check("story drawer shows linked records", "Run a marathon" in body and "Coach Priya" in body and "City Park" in body)
        pg.screenshot(path="/tmp/e2e/story.png"); pg.keyboard.press("Escape"); pg.keyboard.press("Escape")
    # goal story shows the task as 'what'
    gs = pg.request.get(f"{W}/story/goal/{goal}", headers=H).json()["story"]; check("goal shows the work that serves it", any(x["title"].startswith("Long run") for x in gs["what"]))
    # every page renders without crashing
    for r in ROUTES:
        errs.clear(); pg.goto(BASE + r); pg.wait_for_timeout(900)
        txt = pg.inner_text("body"); crashed = any(s in txt for s in ["Something went wrong", "Unexpected Application Error", "is not defined", "Cannot read"])
        bad = [e for e in errs if "favicon" not in e and "ERR_" not in e]
        check(f"page {r} renders", len(txt.strip()) > 40 and not crashed and not bad, "; ".join(bad)[:200] + (" CRASH" if crashed else ""))
        if r in ("/", "/story", "/assistant", "/settings/ai"): pg.screenshot(path=f"/tmp/e2e/page{r.replace('/','_')}.png")
    # Today shows the why nudge for an unlinked important task
    pg.request.post(W + "/tasks", headers=H, data=json.dumps({"title": "Unlinked important thing", "priority": 3}))
    pg.goto(BASE + "/"); pg.wait_for_timeout(1500); check("Today nudges for a missing why", "Connect the story" in pg.inner_text("body"))
    # AI settings page: toggle on, catalogue visible
    pg.goto(BASE + "/settings/ai"); pg.wait_for_timeout(1200); body = pg.inner_text("body")
    check("AI settings lists free providers", "Groq" in body and "Ollama" in body and "Cerebras" in body)
    # mobile viewport
    pg.set_viewport_size({"width": 390, "height": 800}); pg.goto(BASE + "/tasks"); pg.wait_for_timeout(1000); pg.screenshot(path="/tmp/e2e/mobile_tasks.png")
    check("mobile layout has no horizontal overflow", pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 2"))
    b.close()
print("FAILED:", fails) if fails else print("ALL E2E PASSED"); sys.exit(1 if fails else 0)
