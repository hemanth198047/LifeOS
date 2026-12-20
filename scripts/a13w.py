import time, re
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:4173"; fails=[]; AXE=open("/tmp/e2e/node_modules/axe-core/axe.min.js").read()
def check(n,ok,d=""):
    print(("PASS " if ok else "FAIL ")+n+(f" - {d}" if d and not ok else ""))
    if not ok: fails.append(n)
STUB="""window.__spoken=[];const real=window.speechSynthesis;
Object.defineProperty(window,'speechSynthesis',{value:{speak:u=>{window.__spoken.push(u.text);setTimeout(()=>{u.onstart&&u.onstart();u.onend&&u.onend();},50)},cancel(){},getVoices(){return []},addEventListener(){},removeEventListener(){}},configurable:true});
window.SpeechSynthesisUtterance=function(t){this.text=t};"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); ctx=b.new_context(viewport={"width":1366,"height":900}); ctx.add_init_script(STUB); pg=ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e: errs.append(str(e))); pg.on("console",lambda m: errs.append(m.text) if m.type=="error" else None)
    pg.goto(BASE); pg.get_by_text("Create an account").click(); pg.get_by_label("Your name").fill("Asha Rao"); pg.get_by_label("Email").fill(f"a13w{int(time.time())}@example.com"); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Create")).click(); pg.wait_for_selector("text=Good",timeout=15000)
    for path in ["/","/tasks","/calendar","/study-plan","/games","/curriculum","/habits","/learning"]:
        pg.goto(BASE+path); pg.wait_for_selector("[data-testid=dock-open]",timeout=10000); check("dock on "+path, pg.get_by_test_id("dock-open").count()==1)
    pg.goto(BASE+"/companion"); pg.wait_for_timeout(1500); check("no dock on full companion page", pg.get_by_test_id("companion-dock").count()==0)
    pg.goto(BASE+"/study-plan"); pg.get_by_role("button",name="New plan").click(); pg.get_by_role("button",name="Create plan").click(); pg.wait_for_selector("text=Progress:",timeout=10000)
    pg.get_by_role("checkbox").first.click(); pg.wait_for_selector("[data-testid=dock-caption]",timeout=8000); cap=pg.get_by_test_id("dock-caption").inner_text(); check("finishing a session produces a caption", len(cap)>5, cap)
    pg.get_by_test_id("dock-open").click(); pg.get_by_label("Message to your companion").fill("hello"); pg.get_by_role("button",name="Send").click(); pg.wait_for_timeout(2500)
    log=pg.get_by_test_id("dock-log").inner_text(); check("panel says it is an AI", pg.get_by_text("AI companion").count()>=1); check("reply shown (or AI-off message)", len(log)>20, log)
    pg.screenshot(path="/tmp/shots/dock.png")
    check("text works without mic; mic hidden until enabled", pg.get_by_label("Speak").count()==0 and pg.get_by_text("Turn on the microphone in Companion settings").count()==1)
    pg.evaluate(AXE); v=pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa']}).then(r=>r.violations.map(v=>v.id+': '+v.nodes.map(n=>n.html.slice(0,60)+' '+JSON.stringify(n.any[0].data).slice(0,160)).join(' | ')))"); check("axe with dock open", not v, str(v))
    pg.set_viewport_size({"width":390,"height":800}); pg.wait_for_timeout(300); check("dock fits phone width", pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"))
    errs=[e for e in errs if "409" not in e]; check("no page errors", not errs, str(errs[:3])); b.close()
print("FAILS:",fails)
