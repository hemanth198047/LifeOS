import time, re, json, urllib.request
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:4173"; API="http://localhost:8080/api/v1"; fails=[]
def check(n,ok,d=""):
    print(("PASS " if ok else "FAIL ")+n+(f" - {d}" if d and not ok else ""))
    if not ok: fails.append(n)
def call(path,method="GET",tok=None,body=None):
    r=urllib.request.Request(API+path,method=method,data=json.dumps(body).encode() if body is not None else None,headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+tok} if tok else {})}); return json.load(urllib.request.urlopen(r))
def mk(look,extra=None):
    em=f"a15{int(time.time()*1000)}@example.com"; reg=call("/auth/register","POST",None,{"email":em,"password":"correct-horse-battery","displayName":"Asha","timezone":"Asia/Kolkata"}); tok=reg["accessToken"]
    call("/me/companion","PUT",tok,{"avatar":"person","look":look,"stt_enabled":True,"tts_enabled":True,**(extra or {})}); return em
VOICES="""[{name:'Microsoft David - English (United States)',lang:'en-US',localService:true},{name:'Microsoft Zira - English (United States)',lang:'en-US',localService:true},{name:'Google UK English Male',lang:'en-GB',localService:false}]"""
STUB="""window.__log=[];const V=%s;
Object.defineProperty(window,'speechSynthesis',{value:{speak(u){window.__log.push({text:u.text,voice:u.voice&&u.voice.name,pitch:u.pitch});setTimeout(()=>{u.onstart&&u.onstart();u.onend&&u.onend()},30)},cancel(){},getVoices(){return V},addEventListener(){},removeEventListener(){}},configurable:true});
window.SpeechSynthesisUtterance=function(t){this.text=t};
window.SpeechRecognition=function(){const s=this;s.start=()=>{window.__recStarted=(window.__recStarted||0)+1};s.stop=()=>{};s.abort=()=>{}};""" % VOICES
def login(pg,em):
    pg.goto(BASE); pg.get_by_label("Email").fill(em); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Sign in|Log in")).first.click(); pg.wait_for_selector("text=Good",timeout=15000)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    # 1 female look -> female voice; male look -> male voice
    for name,look,want in [("female look",{"identity":"woman","pronouns":"she","skin":"5"},"Zira"),("male look",{"identity":"man","pronouns":"he","skin":"5"},"David"),("trans woman look",{"identity":"trans_woman","pronouns":"she"},"Zira"),("trans man look",{"identity":"trans_man","pronouns":"he"},"David")]:
        em=mk(look); ctx=b.new_context(); ctx.add_init_script(STUB); pg=ctx.new_page(); login(pg,em); pg.goto(BASE+"/companion"); pg.get_by_role("tab",name="Settings").click(); pg.get_by_role("button",name="Test voice").click(); pg.wait_for_timeout(500)
        lg=pg.evaluate("window.__log"); check(f"{name}: voice matches ({want})", bool(lg) and want in str(lg[-1]["voice"]), str(lg)); ctx.close()
    # 2 explicit override: neutral -> default (no voice picked)
    em=mk({"identity":"woman","pronouns":"she","voice":"masculine"}); ctx=b.new_context(); ctx.add_init_script(STUB); pg=ctx.new_page(); login(pg,em); pg.goto(BASE+"/companion"); pg.get_by_role("tab",name="Settings").click(); pg.get_by_role("button",name="Test voice").click(); pg.wait_for_timeout(500); lg=pg.evaluate("window.__log"); check("explicit masculine voice choice wins", "David" in str(lg[-1]["voice"]) or "Male" in str(lg[-1]["voice"]), str(lg)); ctx.close()
    # 3 mic: getUserMedia is called first (this is what shows the browser prompt); denial gives site-settings help; allow starts recognition
    for mode in ["deny","allow","insecure_missing"]:
        em=mk({"identity":"woman","pronouns":"she"}); ctx=b.new_context(); 
        gum={"deny":"navigator.mediaDevices.getUserMedia=()=>{window.__gum=(window.__gum||0)+1;const e=new Error('x');e.name='NotAllowedError';return Promise.reject(e)};","allow":"navigator.mediaDevices.getUserMedia=()=>{window.__gum=(window.__gum||0)+1;return Promise.resolve({getTracks(){return [{stop(){}}]}})};","insecure_missing":"Object.defineProperty(navigator,'mediaDevices',{value:undefined,configurable:true});"}[mode]
        ctx.add_init_script(STUB); ctx.add_init_script(gum); pg=ctx.new_page(); login(pg,em); pg.get_by_test_id("dock-open").click(); pg.get_by_label("Speak",exact=True).click(); pg.wait_for_timeout(800)
        txt=pg.get_by_test_id("companion-dock").inner_text(); gumn=pg.evaluate("window.__gum||0"); rec=pg.evaluate("window.__recStarted||0")
        if mode=="deny": check("mic denied: asks the browser first, then shows how to allow it", gumn==1 and "Site settings" in txt and rec==0, txt[-200:])
        if mode=="allow": check("mic allowed: asks the browser, then starts listening", gumn==1 and rec==1, f"gum={gumn} rec={rec}")
        if mode=="insecure_missing": check("no microphone api: clear message", "cannot open the microphone" in txt or "secure pages" in txt, txt[-200:])
        ctx.close()
    b.close()
print("FAILS:",fails)
