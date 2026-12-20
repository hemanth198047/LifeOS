"""Fake voice engines for tests: the self-hosted protocol on one port and an ElevenLabs-shaped API on another. Returns a tiny WAV (a 0.3 s tone). Usage: fake_tts.py 9920"""
import json, struct, sys, math, uuid, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
def wav():
    sr=8000; n=int(sr*0.3); d=b''.join(struct.pack('<h',int(8000*math.sin(i/6))) for i in range(n))
    return b'RIFF'+struct.pack('<I',36+len(d))+b'WAVEfmt '+struct.pack('<IHHIIHH',16,1,1,sr,sr*2,2,16)+b'data'+struct.pack('<I',len(d))+d
STATE={'voices':set(),'speaks':0,'fail_speak':False,'deleted':[]}
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def send(self,code,body=b'',ct='application/json'):
        self.send_response(code); self.send_header('Content-Type',ct); self.send_header('Content-Length',str(len(body))); self.end_headers(); self.wfile.write(body)
    def body(self): return self.rfile.read(int(self.headers.get('Content-Length') or 0))
    def do_GET(self): self.send(200,json.dumps({'voices':sorted(STATE['voices']),'speaks':STATE['speaks'],'deleted':STATE['deleted']}).encode())
    def do_POST(self):
        b=self.body(); p=self.path
        if p=='/control/fail': STATE['fail_speak']=True; return self.send(200,b'{}')
        if p=='/control/ok': STATE['fail_speak']=False; return self.send(200,b'{}')
        if p in ('/v1/voices','/v1/voices/add'):
            if p.endswith('/add') and self.headers.get('xi-api-key')!='good-key-1234': return self.send(401,b'{}')
            v=uuid.uuid4().hex[:12]; STATE['voices'].add(v); return self.send(200,json.dumps({'voice_id':v}).encode())
        if p=='/v1/speak' or p.startswith('/v1/text-to-speech/'):
            if STATE['fail_speak']: return self.send(500,b'{}')
            STATE['speaks']+=1; return self.send(200,wav(),'audio/wav' if p=='/v1/speak' else 'audio/mpeg')
        self.send(404)
    def do_DELETE(self):
        STATE['deleted'].append(self.path.rsplit('/',1)[-1]); STATE['voices'].discard(self.path.rsplit('/',1)[-1]); self.send(200,b'{}')
ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()
