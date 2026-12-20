#!/usr/bin/env python3
"""Tiny OpenAI-compatible server used only by scripts/smoke.sh to test provider failover.
/bad/* always answers 429, /auth/* answers 401, /good/* answers normally."""
import json, sys
from http.server import BaseHTTPRequestHandler, HTTPServer

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, obj, headers=None):
        b = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json")
        for k, v in (headers or {}).items(): self.send_header(k, v)
        self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path.startswith("/good/") and self.path.endswith("/models"): return self._send(200, {"data": [{"id": "fake-small"}, {"id": "llama-3.3-70b-instruct"}, {"id": "fake-embed"}]})
        if self.path.startswith("/mix/") and self.path.endswith("/models"): return self._send(200, {"data": [{"id": "openai/gpt-oss-120b"}, {"id": "whisper-large-v3"}, {"id": "llama-3.3-70b-versatile"}, {"id": "llama-3.1-8b-instant"}]})
        self._send(404, {})
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        if self.path.startswith("/bad/"): return self._send(429, {"error": "slow down"}, {"Retry-After": "60"})
        if self.path.startswith("/mix/"):   # per-model behaviour: gpt-oss returns no text, the 70b is rate limited, the 8b works
            m = body.get("model", "")
            if "gpt-oss" in m: return self._send(200, {"choices": [{"message": {"content": "", "reasoning": "thinking..."}, "finish_reason": "length"}]})
            if "70b" in m: return self._send(429, {"error": "slow down"}, {"Retry-After": "60"})
            if "8b" in m: return self._send(200, {"choices": [{"message": {"content": "OK from " + m}}], "usage": {"prompt_tokens": 5, "completion_tokens": 3}})
            return self._send(404, {"error": "model not found"})
        if self.path.startswith("/auth/"): return self._send(401, {"error": "bad key"})
        sysmsg = " ".join(m["content"] for m in body.get("messages", []) if m["role"] == "system")
        if "multiple-choice questions" in sysmsg: text = 'Here you go: [{"prompt":"Which part of a fraction is the denominator?","choices":["Bottom number","Top number","The line","The sum"],"answer":"Bottom number","explanation":"The denominator is the bottom number.","difficulty":1},{"prompt":"bad item","choices":["a","b"],"answer":"c"}]'
        elif "JSON array" in sysmsg: text = '[{"title":"Draft outline","estimateMinutes":30,"priority":2},{"title":"Review draft","dueDate":"2027-03-01"}]'
        elif "Explain the topic" in sysmsg: text = "What it is: parts of a whole. 1/2 + 1/3 = 2/5 so you add. Also 2 + 3 = 5."
        elif "feedback on a learner" in sysmsg: text = "You explained the parts well. What happens if the denominators differ? Next, try an example."
        elif any("echo-system" in m["content"] for m in body.get("messages", []) if m["role"] == "user"): text = "SYSTEM:: " + sysmsg
        else: text = "You have records to look at [1]."
        self._send(200, {"choices": [{"message": {"content": text}}], "usage": {"prompt_tokens": 20, "completion_tokens": 8}})

HTTPServer((sys.argv[2] if len(sys.argv) > 2 else "127.0.0.1", int(sys.argv[1])), H).serve_forever()
