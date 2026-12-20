import time, re
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:4173"; fails=[]
def check(n,ok,d=""):
    print(("PASS " if ok else "FAIL ")+n+(f" - {d}" if d and not ok else ""))
    if not ok: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for (w,h) in [(1366,650),(1280,600)]:
        pg=b.new_context(viewport={"width":w,"height":h}).new_page()
        pg.goto(BASE); pg.get_by_text("Create an account").click(); pg.get_by_label("Your name").fill("Nav Test"); pg.get_by_label("Email").fill(f"nav{int(time.time()*1000)}@example.com"); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Create")).click(); pg.wait_for_selector("text=Good",timeout=15000)
        link=pg.get_by_role("link",name="Learner profile"); check(f"last item exists {w}x{h}", link.count()==1)
        link.scroll_into_view_if_needed(); link.click(); pg.wait_for_url("**/settings/learning-profile"); check(f"last nav item reachable and clicked at {w}x{h}", "learning-profile" in pg.url)
    pg=b.new_context(viewport={"width":390,"height":700}).new_page(); pg.goto(BASE); pg.get_by_text("Create an account").click(); pg.get_by_label("Your name").fill("Nav Test"); pg.get_by_label("Email").fill(f"nav{int(time.time()*1000)}m@example.com"); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Create")).click(); pg.wait_for_selector("text=Good",timeout=15000)
    pg.get_by_label("Toggle navigation").click(); pg.wait_for_timeout(500); l=pg.get_by_role("link",name="Learner profile"); l.scroll_into_view_if_needed(); l.click(); pg.wait_for_url("**/settings/learning-profile"); check("drawer: last item reachable at 390 wide", True)
    b.close()
print("FAILS:",fails)
