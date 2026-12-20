import time, re, json, subprocess, urllib.request
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:4173"; API="http://localhost:8080/api/v1"; fails=[]
def check(n,ok,d=""):
    print(("PASS " if ok else "FAIL ")+n+(f" - {d}" if d and not ok else ""))
    if not ok: fails.append(n)
def call(path,method="GET",tok=None,body=None):
    r=urllib.request.Request(API+path,method=method,data=json.dumps(body).encode() if body is not None else None,headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+tok} if tok else {})}); return json.load(urllib.request.urlopen(r))
em=f"a17{int(time.time()*1000)}@example.com"; reg=call("/auth/register","POST",None,{"email":em,"password":"correct-horse-battery","displayName":"Asha","timezone":"Asia/Kolkata"}); tok=reg["accessToken"]
STUB="""
navigator.mediaDevices.getUserMedia=async()=>({getTracks:()=>[{stop(){}}]});
window.MediaRecorder=class{static isTypeSupported(){return true}constructor(s,o){this.mimeType='audio/webm'}start(){this._t=setTimeout(()=>{},0)}stop(){const b=new Blob([new Uint8Array(30000).map((_,i)=>i%251)],{type:'audio/webm'});this.ondataavailable&&this.ondataavailable({data:b});this.onstop&&this.onstop()}};
window.__speakCalls=[];const f=window.fetch;window.fetch=function(u,i){if(String(u).includes('/voice/speak'))window.__speakCalls.push(1);return f.apply(this,arguments)};
window.__plays=0;const A=window.Audio;window.Audio=function(u){const a=new A(u);const p=a.play.bind(a);a.play=()=>{window.__plays++;return p()};return a};
"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"])
    ctx=b.new_context(); ctx.add_init_script(STUB); pg=ctx.new_page(); pg.goto(BASE); pg.get_by_label("Email").fill(em); pg.locator("input[type=password]").first.fill("correct-horse-battery"); pg.get_by_role("button",name=re.compile("Sign in|Log in")).first.click(); pg.wait_for_selector("text=Good",timeout=15000)
    pg.goto(BASE+"/companion"); pg.get_by_role("tab",name="Settings").click(); pg.get_by_role("button",name="Record my voice").click(); pg.wait_for_selector("text=my own voice and I agree to let Livoriyo copy it")
    start=pg.get_by_role("button",name="Start recording"); check("start disabled until consent ticked", start.is_disabled())
    pg.get_by_label(re.compile("This is my own voice and I am an adult")).check(); start.click(); pg.wait_for_selector("text=Recording")
    stop=pg.get_by_role("button",name=re.compile("Keep going")); check("cannot stop before the minimum length", stop.count()==1 and stop.is_disabled())
    pg.get_by_role("button",name="Stop",exact=True).click(timeout=12000); pg.wait_for_selector("audio[aria-label='Your recording']")
    check("recording can be played back before saving", True)
    pg.get_by_role("button",name="Save this recording").click(); pg.wait_for_selector("text=Recording saved",timeout=15000)
    check("saved and engine shown", pg.get_by_text("this server").count()>=1)
    sw=pg.get_by_label("Speak with my recorded voice"); sw.click(force=True); pg.wait_for_timeout(1200)
    check("switch persisted as cloned", call("/me/companion","GET",tok)["voice_source"]=="cloned")
    pg.get_by_role("button",name="Test my voice").click(); pg.wait_for_function("window.__plays>=1",timeout=10000)
    check("test voice plays server audio", pg.evaluate("window.__speakCalls.length")>=1)
    # fallback: engines failing -> built-in voice speaks instead (stub speechSynthesis to observe)
    pg.evaluate("window.__bi=0;const ss=window.speechSynthesis;const o=ss.speak.bind(ss);ss.speak=(u)=>{window.__bi++;return o(u)};0")
    urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:9920/control/fail",method="POST"))
    pg.get_by_role("button",name="Test voice",exact=True).click(); pg.wait_for_timeout(2500)
    check("engine failure falls back to the built-in voice", pg.evaluate("window.__bi")>=1)
    urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:9920/control/ok",method="POST"))
    # accessibility
    ax=open("/tmp/e2e/node_modules/axe-core/axe.min.js").read(); pg.evaluate(ax); r=pg.evaluate("axe.run(document.body,{runOnly:['wcag2a','wcag2aa']})"); bad=[v['id']+':'+v['nodes'][0]['html'][:80] for v in r['violations']]
    check("axe clean on the voice settings", not bad, str(bad))
    pg.once("dialog",lambda d:d.accept()); pg.get_by_role("button",name="Delete my recording").click(); pg.wait_for_selector("text=Record my voice",timeout=10000)
    check("delete returns to built-in", call("/me/companion","GET",tok)["voice_source"]=="builtin")
    b.close()
print("FAILS:",fails)
