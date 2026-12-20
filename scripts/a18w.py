from playwright.sync_api import sync_playwright
import re
BASE="http://127.0.0.1:4173"; fails=[]
def check(n,ok,d=""):
    print(("PASS " if ok else "FAIL ")+n+(f" - {d}" if d and not ok else ""))
    if not ok: fails.append(n)
J="[...document.querySelectorAll('[data-testid=login-cast] svg')].map(s=>[...s.querySelectorAll('circle')].filter(c=>c.getAttribute('fill')&&c.getAttribute('fill').startsWith('url(#pa')&&c.getAttribute('fill').endsWith('i)')).map(c=>+c.getAttribute('cx')).join(','))"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox","--disable-webgl","--disable-webgl2","--disable-3d-apis"])
    pg=b.new_context(viewport={"width":900,"height":760}).new_page(); pg.goto(BASE); pg.wait_for_selector("[data-testid=login-cast]")
    check("flat fallback avatar on the sign-in page", pg.locator("[data-testid=login-cast] svg").count()==1)
    seen=set()
    for _ in range(14): seen.add(str(pg.evaluate(J))); pg.wait_for_timeout(700)
    check("eyes move by themselves (idle looking around)", len(seen)>=3, str(len(seen)))
    box=pg.locator("[data-testid=login-cast] svg").first.bounding_box(); cx=box["x"]+box["width"]/2; cy=box["y"]+box["height"]/2
    pg.mouse.move(880,cy); pg.wait_for_timeout(1500); r=pg.evaluate(J); pg.mouse.move(8,cy); pg.wait_for_timeout(1500); l=pg.evaluate(J)
    check("pupils follow the pointer to the right then the left", float(r[0].split(",")[0])>float(l[0].split(",")[0]), f"{r[0]} vs {l[0]}")
    check("decorative: hidden from screen readers", pg.locator("[data-testid=login-cast]").get_attribute("aria-hidden")=="true")
    # blink: lid transform appears at some moment
    blinked=False
    for _ in range(60):
        if pg.evaluate("[...document.querySelectorAll('[data-testid=login-cast] svg g[transform^=\"translate(0 \"]')].some(g=>{const m=/scale\\(1 ([0-9.]+)\\)/.exec(g.getAttribute('transform'));return m&&+m[1]<0.6})"): blinked=True; break
        pg.wait_for_timeout(150)
    check("avatars blink", blinked)
    ax=open("/tmp/e2e/node_modules/axe-core/axe.min.js").read(); pg.evaluate(ax); r2=pg.evaluate("axe.run(document.body,{runOnly:['wcag2a','wcag2aa']})"); bad=[v['id']+':'+v['nodes'][0]['html'][:80] for v in r2['violations']]; check("axe clean on sign-in", not bad, str(bad))
    pm=b.new_context(viewport={"width":900,"height":760},reduced_motion="reduce").new_page(); pm.goto(BASE); pm.wait_for_selector("[data-testid=login-cast]"); a=pm.evaluate(J); pm.wait_for_timeout(5000); a2=pm.evaluate(J)
    check("motion off: avatars stay still", a==a2, f"{a} {a2}")
    pg.screenshot(path="/tmp/login_final.png")
    b.close()
print("FAILS:",fails)
