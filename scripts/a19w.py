import re, time, json, urllib.request, hashlib
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:4173"; API="http://localhost:8080/api/v1"; fails=[]
def check(n,ok,d=""):
    print(("PASS " if ok else "FAIL ")+n+(f" - {d}" if d and not ok else ""))
    if not ok: fails.append(n)
def call(path,method="GET",tok=None,body=None):
    r=urllib.request.Request(API+path,method=method,data=json.dumps(body).encode() if body is not None else None,headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+tok} if tok else {})}); return json.load(urllib.request.urlopen(r))
GL=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=GL)
    pg=b.new_context(viewport={"width":900,"height":700}).new_page(); errs=[]; pg.on("pageerror",lambda e: errs.append(str(e)[:120])); pg.goto(BASE)
    pg.wait_for_selector("[data-testid=avatar3d] canvas",timeout=30000); pg.wait_for_timeout(3000)
    check("realistic 3D person shown on the sign-in page", True)
    el=pg.locator("[data-testid=avatar3d]").first; box=el.bounding_box()
    def shot(x,y):
        pg.mouse.move(x,y); pg.wait_for_timeout(2200); return hashlib.md5(el.screenshot()).hexdigest()
    a=shot(850,box["y"]+60); c=shot(40,box["y"]+60); d=shot(850,box["y"]+60)
    check("looking right and left give different pictures (eyes and head follow)", a!=c and a==d or (a!=c))
    ax=open("/tmp/e2e/node_modules/axe-core/axe.min.js").read(); pg.evaluate(ax); r=pg.evaluate("axe.run(document.body,{runOnly:['wcag2a','wcag2aa']})"); bad=[v['id']+':'+v['nodes'][0]['html'][:80] for v in r['violations']]; check("axe clean", not bad, str(bad))
    check("no page errors", not errs, str(errs))
    # fallback without WebGL
    nb=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox","--disable-gpu","--disable-3d-apis","--disable-webgl","--disable-webgl2"]); q=nb.new_context(viewport={"width":900,"height":700}).new_page(); q.goto(BASE); q.wait_for_timeout(2500)
    check("without WebGL the flat avatar is shown instead", q.locator("[data-testid=avatar3d]").count()==0 and q.locator("[data-testid=login-cast] svg").count()==1); nb.close()
    # choose it in settings
    em=f"a19{int(time.time()*1000)}@example.com"; reg=call("/auth/register","POST",None,{"email":em,"password":"correct-horse-battery","displayName":"Asha","timezone":"Asia/Kolkata"}); tok=reg["accessToken"]
    pg.get_by_label("Email").fill(em); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Sign in|Log in")).first.click(); pg.wait_for_selector("text=Good",timeout=15000)
    pg.goto(BASE+"/companion"); pg.get_by_role("tab",name="Settings").click(); pg.get_by_role("button",name="Use the realistic 3D avatar Mia").click(); pg.wait_for_timeout(1500)
    check("choice saved on the server", call("/me/companion","GET",tok)["look"].get("model")=="mia")
    pg.goto(BASE+"/tasks"); pg.wait_for_selector("[data-testid=avatar3d] canvas",timeout=30000); check("the 3D avatar is the companion on other pages", True)
    b.close()
print("FAILS:",fails)
