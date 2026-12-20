#!/usr/bin/env python3
"""Fake research sources for testing Livoriyo resource discovery offline. Usage: fake_sources.py PORT"""
import json, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body, ctype="application/json"):
        b = body.encode() if isinstance(body, str) else body; self.send_response(code); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(b))); self.end_headers()
        if self.command != "HEAD": self.wfile.write(b)
    do_HEAD = lambda self: self.do_GET()
    def do_GET(self):
        u = urlparse(self.path); p = u.path; q = parse_qs(u.query)
        if p == "/crossref/works": return self.send(200, json.dumps({"message": {"items": [
            {"DOI": "10.1000/frac1", "title": ["Teaching fractions with area models"], "author": [{"given": "A", "family": "Rao"}, {"given": "B", "family": "Lee"}], "issued": {"date-parts": [[2019]]}, "abstract": "<jats:p>How area models help</jats:p>", "license": [{"URL": "https://creativecommons.org/licenses/by/4.0/"}]},
            {"DOI": "10.1000/frac2", "title": ["Fractions in primary school"], "issued": {"date-parts": [[2012]]}}, {"title": ["No DOI item"]}]}}))
        if p == "/openlibrary/search.json": return self.send(200, json.dumps({"docs": [{"key": "/works/OL1W", "title": "Fractions Made Easy", "author_name": ["C. Roy"], "first_publish_year": 2001, "language": ["eng"], "ebook_access": "public"}, {"key": "/works/OL2W", "title": "Fractions Workbook", "ebook_access": "borrowable"}, {"key": "/works/OL3W", "title": "Fractions Reference", "ebook_access": "no_ebook"}]}))
        if p == "/europepmc/search": return self.send(200, json.dumps({"resultList": {"result": [{"id": "123", "source": "MED", "title": "Fractions and number sense <i>in children</i>", "authorString": "Kim J.", "pubYear": "2020", "isOpenAccess": "Y"}, {"id": "124", "source": "MED", "title": "Fractions cognition", "pubYear": "2015", "isOpenAccess": "N"}]}}))
        if p == "/arxiv/api/query": return self.send(200, '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><id>http://arxiv.org/abs/2001.00001v1</id><title>Fractions in\n number theory</title><summary>A short summary.</summary><published>2020-01-01T00:00:00Z</published><author><name>Z. Lin</name></author></entry></feed>', "application/atom+xml")
        if p == "/openalex/works":
            if q.get("api_key", [""])[0] != "testkey": return self.send(403, "{}")
            return self.send(200, json.dumps({"results": [{"display_name": "Fractions learning review", "doi": "https://doi.org/10.1000/frac1", "publication_year": 2019, "open_access": {"is_oa": True}, "authorships": [{"author": {"display_name": "A Rao"}}]}]}))
        if p == "/slow": import time; time.sleep(30)
        if p == "/ok": return self.send(200, "ok", "text/plain")
        if p == "/gone": return self.send(404, "no", "text/plain")
        if p == "/blocked": return self.send(403, "no", "text/plain")
        self.send(404, "{}")
HTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
