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
        self._send(404, {})
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        if self.path.startswith("/bad/"): return self._send(429, {"error": "slow down"}, {"Retry-After": "60"})
        if self.path.startswith("/auth/"): return self._send(401, {"error": "bad key"})
        sysmsg = " ".join(m["content"] for m in body.get("messages", []) if m["role"] == "system")
        if "JSON array" in sysmsg: text = '[{"title":"Draft outline","estimateMinutes":30,"priority":2},{"title":"Review draft","dueDate":"2027-03-01"}]'
        else: text = "You have records to look at [1]."
        self._send(200, {"choices": [{"message": {"content": text}}], "usage": {"prompt_tokens": 20, "completion_tokens": 8}})

HTTPServer((sys.argv[2] if len(sys.argv) > 2 else "127.0.0.1", int(sys.argv[1])), H).serve_forever()
