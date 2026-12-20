import time, re, json, subprocess, urllib.request
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:4173"; API="http://localhost:8080/api/v1"; fails=[]
def check(n,ok,d=""):
    print(("PASS " if ok else "FAIL ")+n+(f" - {d}" if d and not ok else ""))
    if not ok: fails.append(n)
def call(path,method="GET",tok=None,body=None):
    r=urllib.request.Request(API+path,method=method,data=json.dumps(body).encode() if body is not None else None,headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+tok} if tok else {})}); return json.load(urllib.request.urlopen(r))
em=f"a13b{int(time.time())}@example.com"; reg=call("/auth/register","POST",None,{"email":em,"password":"correct-horse-battery","displayName":"Asha","timezone":"Asia/Kolkata"}); tok=reg["accessToken"]; uid=reg["user"]["id"]
subprocess.run(["psql","-h","localhost","-p","5433","-U","pgt","lifeos","-qAt","-c",f"insert into ai_providers(user_id,preset,name,protocol,base_url,model,tier) values ('{uid}','ollama','fake','openai','http://127.0.0.1:9911/good/v1','fake-small','local')"],check=True)
call("/me/ai","PUT",tok,{"enabled":True}); call("/me/companion","PUT",tok,{"stt_enabled":True,"tts_enabled":True})
STUB="""window.__spoken=[];window.__listens=0;navigator.mediaDevices.getUserMedia=()=>Promise.resolve({getTracks(){return [{stop(){}}]}});
Object.defineProperty(window,'speechSynthesis',{value:{speaking:false,speak(u){window.__spoken.push(u.text);setTimeout(()=>{u.onstart&&u.onstart();setTimeout(()=>{u.onend&&u.onend()},300)},20)},cancel(){},getVoices(){return []},addEventListener(){},removeEventListener(){}},configurable:true});
window.SpeechSynthesisUtterance=function(t){this.text=t};
window.SpeechRecognition=function(){const s=this;s.start=()=>{window.__listens++;setTimeout(()=>{s.onresult&&s.onresult({resultIndex:0,results:[Object.assign([{transcript:'hello there '+window.__listens}],{isFinal:true})]});setTimeout(()=>s.onend&&s.onend(),30)},200)};s.stop=()=>{};s.abort=()=>{}};"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); ctx=b.new_context(viewport={"width":1366,"height":900}); ctx.add_init_script(STUB); pg=ctx.new_page()
    pg.goto(BASE); pg.get_by_role("button",name=re.compile("Sign in|Log in")).first.click() if pg.get_by_role("button",name=re.compile("Sign in|Log in")).count() and not pg.get_by_label("Email").count() else None
    pg.get_by_label("Email").fill(em); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Sign in|Log in")).first.click(); pg.wait_for_selector("text=Good",timeout=15000)
    pg.goto(BASE+"/curriculum"); pg.get_by_test_id("dock-open").click(); pg.get_by_role("switch",name=re.compile("Hands-free")).click()
    pg.wait_for_timeout(6000); print("listens",pg.evaluate("window.__listens"),"spoken",pg.evaluate("window.__spoken"),pg.get_by_test_id("dock-log").inner_text()[:300]); pg.screenshot(path="/tmp/shots/dock2.png")
    pg.wait_for_function("window.__listens>=2",timeout=15000); check("loop: listened, replied, spoke, listened again", pg.evaluate("window.__listens")>=2 and len(pg.evaluate("window.__spoken"))>=1, str(pg.evaluate("window.__spoken")))
    log=pg.get_by_test_id("dock-log").inner_text(); check("heard words shown as messages", "hello there" in log, log[:200])
    pg.get_by_role("switch",name=re.compile("Hands-free")).click(); n=pg.evaluate("window.__listens"); pg.wait_for_timeout(2500); check("turning it off stops listening", pg.evaluate("window.__listens")<=n+1)
    b.close()
print("FAILS:",fails)
