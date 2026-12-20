import time, re, json, subprocess, urllib.request
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:4173"; API="http://localhost:8080/api/v1"; fails=[]
def check(n,ok,d=""):
    print(("PASS " if ok else "FAIL ")+n+(f" - {d}" if d and not ok else ""))
    if not ok: fails.append(n)
def call(path,method="GET",tok=None,body=None):
    r=urllib.request.Request(API+path,method=method,data=json.dumps(body).encode() if body is not None else None,headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+tok} if tok else {})}); return json.load(urllib.request.urlopen(r))
def mk():
    em=f"a16{int(time.time()*1000)}@example.com"; reg=call("/auth/register","POST",None,{"email":em,"password":"correct-horse-battery","displayName":"Asha","timezone":"Asia/Kolkata"}); tok=reg["accessToken"]; uid=reg["user"]["id"]
    subprocess.run(["psql","-h","localhost","-p","5433","-U","pgt","lifeos","-qAt","-c",f"insert into ai_providers(user_id,preset,name,protocol,base_url,model,tier) values ('{uid}','ollama','fake','openai','http://127.0.0.1:9911/good/v1','fake-small','local')"],check=True)
    call("/me/ai","PUT",tok,{"enabled":True}); call("/me/companion","PUT",tok,{"tts_enabled":True}); return em
def stub(local):
    return """window.__u=[];window.__live=0;window.__maxLive=0;window.__speakCalls=0;window.__pauses=0;window.__cancels=0;
const V=[{name:'Microsoft Zira - English (United States)',lang:'en-US',localService:%s,default:true}];
Object.defineProperty(window,'speechSynthesis',{value:{speaking:false,pending:false,paused:false,speak(u){window.__speakCalls++;window.__u.push(u.text);window.__live++;window.__maxLive=Math.max(window.__maxLive,window.__live);const ms=Math.max(200,u.text.length*8);setTimeout(()=>{u.onstart&&u.onstart();setTimeout(()=>{window.__live--;u.onend&&u.onend()},ms)},10)},cancel(){window.__cancels++},pause(){window.__pauses++},resume(){},getVoices(){return V},addEventListener(){},removeEventListener(){}},configurable:true});
window.SpeechSynthesisUtterance=function(t){this.text=t};""" % ("true" if local else "false")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for local in (True,False):
        em=mk(); ctx=b.new_context(); ctx.add_init_script(stub(local)); pg=ctx.new_page(); pg.goto(BASE); pg.get_by_label("Email").fill(em); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Sign in|Log in")).first.click(); pg.wait_for_selector("text=Good",timeout=15000)
        pg.goto(BASE+"/companion"); pg.get_by_role("textbox",name=re.compile("Message")).fill("echo-system please"); pg.get_by_role("button",name="Send").click(); pg.wait_for_function("window.__u.length>=1",timeout=20000); pg.wait_for_timeout(2500)
        u=pg.evaluate("window.__u"); total=len(" ".join(u)); mx=pg.evaluate("window.__maxLive"); pa=pg.evaluate("window.__pauses")
        ends_ok=all(re.search(r"[.!?:]$",x.strip()) for x in u[:-1]) 
        if local: check("offline voice: reply spoken in as few pieces as possible, all cut at sentence ends", len(u)<=max(1,-(-total//800)) +1 and ends_ok, f"{len(u)} pieces, total {total}")
        else: check("online voice: one piece at a time, whole sentences, no pause/resume hitch, no cancel once speaking", mx==1 and ends_ok and all(len(x)<=155 for x in u) and pa==0 and pg.evaluate("window.__cancels")<=2, f"pieces={len(u)} maxLive={mx} lens={[len(x) for x in u][:6]}")
        ctx.close()
    b.close()
print("FAILS:",fails)
