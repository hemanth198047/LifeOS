import time, re, json, subprocess, urllib.request
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:4173"; API="http://localhost:8080/api/v1"; fails=[]
def check(n,ok,d=""):
    print(("PASS " if ok else "FAIL ")+n+(f" - {d}" if d and not ok else ""))
    if not ok: fails.append(n)
def call(path,method="GET",tok=None,body=None):
    r=urllib.request.Request(API+path,method=method,data=json.dumps(body).encode() if body is not None else None,headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+tok} if tok else {})}); return json.load(urllib.request.urlopen(r))

def mk():
    em=f"a20{int(time.time()*1000)}@example.com"; reg=call("/auth/register","POST",None,{"email":em,"password":"correct-horse-battery","displayName":"Asha","timezone":"Asia/Kolkata"}); tok=reg["accessToken"]; uid=reg["user"]["id"]
    subprocess.run(["psql","-h","localhost","-p","5433","-U","pgt","lifeos","-qAt","-c",f"insert into ai_providers(user_id,preset,name,protocol,base_url,model,tier) values ('{uid}','ollama','fake','openai','http://127.0.0.1:9911/good/v1','fake-small','local')"],check=True,capture_output=True)
    call("/me/ai","PUT",tok,{"enabled":True}); call("/me/companion","PUT",tok,{"tts_enabled":True}); return em,tok
def stub(local):
    return """window.__u=[];window.__live=0;window.__maxLive=0;window.__speakCalls=0;window.__pauses=0;
const V=[{name:'Microsoft Zira - English (United States)',lang:'en-US',localService:%s,default:true}];
Object.defineProperty(window,'speechSynthesis',{value:{speaking:false,pending:false,paused:false,speak(u){window.__speakCalls++;window.__u.push(u.text);window.__live++;window.__maxLive=Math.max(window.__maxLive,window.__live);const ms=Math.max(200,u.text.length*8);setTimeout(()=>{u.onstart&&u.onstart();setTimeout(()=>{window.__live--;u.onend&&u.onend()},ms)},10)},cancel(){},pause(){window.__pauses++},resume(){},getVoices(){return V},addEventListener(){},removeEventListener(){}},configurable:true});
window.SpeechSynthesisUtterance=function(t){this.text=t};""" % ("true" if local else "false")

MAN={"models":[{"id":"mia","name":"Mia","file":"mia.glb","gender":"feminine"},{"id":"vtest","name":"Vee","type":"video","idle":"vt-idle.webm","talk":"vt-talk.webm","poster":"vt.jpg","gender":"feminine","license":"test fixture"}]}
def serve(f,ct):
    data=open('/tmp/fx/'+f,'rb').read()
    return lambda route: route.fulfill(status=200,content_type=ct,body=data)
def routes(ctx,broken=False):
    ctx.route("**/avatars/manifest.json",lambda r: r.fulfill(status=200,content_type="application/json",body=json.dumps(MAN)))
    for n,f,ct in (("vt-idle.webm","idle.webm","video/webm"),("vt-talk.webm","talk.webm","video/webm"),("vt.jpg","poster.jpg","image/jpeg")):
        if broken: ctx.route("**/avatars/"+n,lambda r: r.fulfill(status=404,body="no"))
        else: ctx.route("**/avatars/"+n,serve(f,ct))
def login(pg,em):
    pg.goto(BASE); pg.get_by_label("Email").fill(em); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Sign in|Log in")).first.click(); pg.wait_for_selector("text=Good",timeout=20000)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"])
    ctx=b.new_context(viewport={"width":900,"height":700}); routes(ctx); errs=[]; pg=ctx.new_page(); pg.on("pageerror",lambda e: errs.append(str(e)[:120])); pg.goto(BASE)
    pg.wait_for_selector("[data-video-avatar=vtest] video[data-layer=idle]",timeout=15000); check("video character shown on the sign-in page (manifest video entry beats 3D)", pg.locator("[data-testid=avatar3d]").count()==0)
    pg.wait_for_timeout(1500); t1=pg.evaluate("document.querySelector('video[data-layer=idle]').currentTime"); pg.wait_for_timeout(800); t2=pg.evaluate("document.querySelector('video[data-layer=idle]').currentTime")
    check("idle clip is playing (time advances)", t2>t1, f"{t1}->{t2}")
    check("clip is muted, looping, inline", pg.evaluate("(()=>{const v=document.querySelector('video[data-layer=idle]');return v.muted&&v.loop&&v.playsInline})()"))
    check("talk layer hidden while not speaking", pg.evaluate("document.querySelector('[data-video-avatar]').dataset.talking")=="false")
    ax=open("/tmp/e2e/node_modules/axe-core/axe.min.js").read(); pg.evaluate(ax); r=pg.evaluate("axe.run(document.body,{runOnly:['wcag2a','wcag2aa']})"); bad=[v['id']+':'+v['nodes'][0]['html'][:80] for v in r['violations']]; check("axe clean on sign-in", not bad, str(bad))
    check("no page errors", not errs, str(errs)); ctx.close()
    # broken clip -> flat fallback
    ctx=b.new_context(viewport={"width":900,"height":700}); routes(ctx,True); pg=ctx.new_page(); pg.goto(BASE); pg.wait_for_selector("[data-testid=login-cast] svg",timeout=15000)
    check("clip 404 -> flat avatar shown instead", pg.locator("[data-video-avatar]").count()==0); ctx.close()
    # reduced motion -> paused
    ctx=b.new_context(viewport={"width":900,"height":700},reduced_motion="reduce"); routes(ctx); pg=ctx.new_page(); pg.goto(BASE); pg.wait_for_selector("video[data-layer=idle]",timeout=15000); pg.wait_for_timeout(1500)
    check("reduced motion: clip stays paused on its poster", pg.evaluate("document.querySelector('video[data-layer=idle]').paused")==True and pg.evaluate("document.querySelector('video[data-layer=idle]').currentTime")<0.2); ctx.close()
    # signed in: picker, save, speaking swaps to the talk clip
    em,tok=mk(); ctx=b.new_context(viewport={"width":900,"height":800}); ctx.add_init_script(stub(True)); routes(ctx); pg=ctx.new_page(); login(pg,em)
    pg.goto(BASE+"/companion"); pg.get_by_role("tab",name="Settings").click(); pg.get_by_role("button",name="Use the animated character Vee").click(); pg.wait_for_timeout(1500)
    check("choice saved on the server", call("/me/companion","GET",tok)["look"].get("model")=="vtest")
    pg.get_by_role("tab",name=re.compile("Chat|Talk|Conversation",re.I)).first.click() if pg.get_by_role("tab",name=re.compile("Chat|Talk|Conversation",re.I)).count() else None
    pg.get_by_role("textbox",name=re.compile("Message")).fill("echo-system please"); pg.get_by_role("button",name="Send").click(); pg.wait_for_function("window.__u.length>=1",timeout=20000)
    pg.wait_for_function("[...document.querySelectorAll('[data-video-avatar]')].some(e=>e.dataset.talking==='true')",timeout=8000); check("while the companion speaks the talk clip is shown", True)
    pg.wait_for_function("[...document.querySelectorAll('[data-video-avatar]')].every(e=>e.dataset.talking==='false')",timeout=30000); check("and the idle clip returns afterwards", True)
    login_ok=True; ctx.close(); b.close()
print("FAILS:",fails)
