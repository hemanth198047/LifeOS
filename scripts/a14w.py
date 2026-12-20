import time, re, json, urllib.request
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:4173"; API="http://localhost:8080/api/v1"; AXE=open("/tmp/e2e/node_modules/axe-core/axe.min.js").read(); fails=[]
def call(path,method="GET",tok=None,body=None):
    r=urllib.request.Request(API+path,method=method,data=json.dumps(body).encode() if body is not None else None,headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+tok} if tok else {})}); return json.load(urllib.request.urlopen(r))
em=f"a14{int(time.time())}@example.com"; reg=call("/auth/register","POST",None,{"email":em,"password":"correct-horse-battery","displayName":"Asha","timezone":"Asia/Kolkata"}); tok=reg["accessToken"]
PAGES=["/","/tasks","/companion","/games","/study-plan","/curriculum"]
def axe(pg,name):
    pg.evaluate(AXE); v=pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa']}).then(r=>r.violations.map(v=>v.id+': '+v.nodes.slice(0,3).map(n=>n.html.slice(0,50)+' '+JSON.stringify(n.any[0].data||{}).slice(0,110)).join(' | ')))")
    if v: print("FAIL axe",name,v); fails.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); ctx=b.new_context(viewport={"width":1366,"height":800}); pg=ctx.new_page()
    pg.goto(BASE); pg.get_by_label("Email").fill(em); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Sign in|Log in")).first.click(); pg.wait_for_selector("text=Good",timeout=15000)
    themes=[]
    for th in themes:
        call("/me/experience","PUT",tok,{"theme":th,"experience_mode":"professional"})
        for path in PAGES:
            pg.goto(BASE+path); pg.wait_for_selector("main",timeout=10000); pg.wait_for_timeout(500); axe(pg,f"{th}{path}")
        print("done",th,flush=True)
    for mode,age,th in [("child","under13","sunrise"),("teen","teen","space")]:
        pass
    call("/me/experience","PUT",tok,{"theme":"professional","experience_mode":"professional"})
    pg.goto(BASE); pg.evaluate("localStorage.setItem('mantine-color-scheme-value','dark')"); pg.evaluate("localStorage.removeItem('lifeos.experience')"); 
    for path in PAGES: pg.goto(BASE+path); pg.wait_for_selector("main"); pg.wait_for_timeout(500); axe(pg,"dark"+path)
    pg.evaluate("localStorage.setItem('mantine-color-scheme-value','light')")
    call("/me/experience","PUT",tok,{"motion":"off"}); pg.evaluate("localStorage.removeItem('lifeos.experience')"); pg.goto(BASE+"/games"); pg.wait_for_selector("main"); pg.wait_for_timeout(600)
    pg.locator(".mantine-Card-root").first.hover(); pg.wait_for_timeout(400); tr=pg.evaluate("getComputedStyle(document.querySelector('.mantine-Card-root')).transform"); print("PASS" if tr in ("none","matrix(1, 0, 0, 1, 0, 0)") else "FAIL","no hover lift with motion off:",tr)
    if tr not in ("none","matrix(1, 0, 0, 1, 0, 0)"): fails.append("motion off")
    b.close()
print("FAILS:",fails)
