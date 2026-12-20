import time, re
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:4173"; fails=[]
def check(n,ok,d=""):
    print(("PASS " if ok else "FAIL ")+n+(f" - {d}" if d and not ok else ""))
    if not ok: fails.append(n)
import json, urllib.request
def signup(pg):
    em=f"nav{int(time.time()*1000)}@example.com"
    r=urllib.request.Request("http://localhost:8080/api/v1/auth/register",method="POST",data=json.dumps({"email":em,"password":"correct-horse-battery","displayName":"Nav","timezone":"Asia/Kolkata"}).encode(),headers={"Content-Type":"application/json"}); urllib.request.urlopen(r)
    pg.goto(BASE); pg.get_by_label("Email").fill(em); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Sign in|Log in")).first.click(); pg.wait_for_selector("text=Good",timeout=15000)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for (w,h) in [(1366,650),(1280,600)]:
        pg=b.new_context(viewport={"width":w,"height":h}).new_page(); signup(pg)
        groups=pg.get_by_role("button",name=re.compile("group$"))
        check(f"6 groups shown at {w}x{h}", groups.count()==6)
        nav=pg.locator("[aria-label='Main navigation']").first
        check("collapsed list needs no scrolling", nav.evaluate("e=>{const v=e.querySelector('[data-scrollarea-viewport]')||e;return v.scrollHeight<=v.clientHeight+2}"))
        check("items hidden until a group is opened", pg.get_by_role("link",name="Learner profile").count()==0 or not pg.get_by_role("link",name="Learner profile").is_visible())
        pg.get_by_role("button",name="Learn group").click(); pg.wait_for_timeout(400)
        link=pg.get_by_role("link",name="Learner profile"); link.scroll_into_view_if_needed(); link.click(); pg.wait_for_url("**/settings/learning-profile"); check(f"item inside a group reachable at {w}x{h}", "learning-profile" in pg.url)
        check("group containing the current page is open after reload", (pg.reload(), pg.wait_for_selector("text=Learner", timeout=10000), pg.get_by_role("link",name="Learner profile").is_visible())[2])
        pg.get_by_role("button",name="Learn group").click(); pg.reload(); pg.wait_for_timeout(1500)
    pg=b.new_context(viewport={"width":390,"height":700}).new_page(); signup(pg)
    pg.get_by_label("Toggle navigation").click(); pg.wait_for_timeout(500); pg.get_by_role("button",name="Learn group").click(); pg.wait_for_timeout(300); l=pg.get_by_role("link",name="Learner profile"); l.scroll_into_view_if_needed(); l.click(); pg.wait_for_url("**/settings/learning-profile"); check("drawer: item reachable on a phone-width screen","learning-profile" in pg.url)
    ax=open("/tmp/e2e/node_modules/axe-core/axe.min.js").read(); pg.evaluate(ax); r=pg.evaluate("axe.run(document.body,{runOnly:['wcag2a','wcag2aa']})"); bad=[v['id']+':'+v['nodes'][0]['html'][:90] for v in r['violations']]; check("axe clean with groups", not bad, str(bad))
    b.close()
print("FAILS:",fails)
