#!/usr/bin/env python3
"""Local preview server with visual commenting.

    python3 tools/dev.py            # http://127.0.0.1:4173
    python3 tools/dev.py 8080       # another port

Serves the site from the repo root and, for HTML pages only, injects the
comment overlay (tools/comments/overlay.js). Nothing in index.html changes,
so the overlay never ships. Comments are saved to .comments/comments.json.
"""
import json
import os
import re
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STORE_DIR = os.path.join(ROOT, ".comments")
STORE = os.path.join(STORE_DIR, "comments.json")
OVERLAY = os.path.join(ROOT, "tools", "comments", "overlay.js")
API = "/__comments"
INJECT = b'<script src="/__comments/overlay.js" defer></script>\n'
MAX_BODY = 64 * 1024
LOCK = threading.Lock()
ID_RE = re.compile(r"^[a-z0-9]{6,16}$")
FIELDS = {"text", "status", "page", "selector", "snippet", "context", "fx", "fy",
          "pageX", "pageY", "viewport", "scrollY"}


def load():
    try:
        with open(STORE, encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []


def now():
    return time.strftime("%Y-%m-%dT%H:%M:%S")


def answered(item):
    """True once Claude has replied anywhere in the thread: earlier messages are then frozen."""
    return any(m.get("by") == "claude" for m in item.get("thread", []))


def save(items):
    os.makedirs(STORE_DIR, exist_ok=True)
    tmp = STORE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(items, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, STORE)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):
        if self.path.startswith(API):
            return
        super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send(self, code, body, ctype="application/json; charset=utf-8"):
        data = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _local(self):
        """Only accept writes that come from a page this server served."""
        host = self.headers.get("Host", "")
        origin = self.headers.get("Origin")
        return host.split(":")[0] in ("127.0.0.1", "localhost") and (
            origin is None or origin in ("http://" + host,))

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_BODY:
            return None
        try:
            data = json.loads(self.rfile.read(n))
        except ValueError:
            return None
        return {k: v for k, v in data.items() if k in FIELDS} if isinstance(data, dict) else None

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == API:
            return self._send(200, load())
        if path == API + "/overlay.js":
            with open(OVERLAY, "rb") as f:
                return self._send(200, f.read(), "text/javascript; charset=utf-8")
        if path.startswith("/.") or path.startswith("/tools/"):
            return self._send(404, {"error": "not found"})
        target = path.rstrip("/") + "/index.html" if path.endswith("/") else path
        full = os.path.join(ROOT, target.lstrip("/"))
        if target.endswith(".html") and os.path.isfile(full):
            with open(full, "rb") as f:
                html = f.read()
            i = html.rfind(b"</body>")
            html = html[:i] + INJECT + html[i:] if i >= 0 else html + INJECT
            return self._send(200, html, "text/html; charset=utf-8")
        return super().do_GET()

    def do_POST(self):
        path = self.path.split("?")[0]
        if not path.startswith(API) or not self._local():
            return self._send(403, {"error": "forbidden"})
        data = self._body()
        if data is None:
            return self._send(400, {"error": "bad request"})
        with LOCK:
            items = load()
            if path == API:
                text = str(data.pop("text", "")).strip()
                if not text:
                    return self._send(400, {"error": "empty"})
                data.update(id=os.urandom(4).hex(), created=now(), status="open",
                            thread=[{"by": "user", "text": text, "at": now()}])
                items.append(data)
                save(items)
                return self._send(201, data)
            cid, _, action = path[len(API) + 1:].partition("/")
            if not ID_RE.match(cid):
                return self._send(400, {"error": "bad id"})
            for item in items:
                if item.get("id") != cid:
                    continue
                thread = item.setdefault("thread", [])
                text = str(data.get("text", "")).strip()
                if action == "reply":
                    # a follow-up from the user: new message, thread reopens
                    if not text:
                        return self._send(400, {"error": "empty"})
                    thread.append({"by": "user", "text": text, "at": now()})
                    item["status"] = "open"
                elif action == "":
                    if text:
                        # editing is only possible while the last message is the user's own, unanswered one
                        if not thread or thread[-1].get("by") != "user":
                            return self._send(409, {"error": "frozen"})
                        thread[-1]["text"] = text
                        thread[-1]["edited"] = now()
                    if data.get("status") in ("open", "resolved"):
                        item["status"] = data["status"]
                else:
                    return self._send(404, {"error": "not found"})
                save(items)
                return self._send(200, item)
        return self._send(404, {"error": "not found"})

    def do_DELETE(self):
        path = self.path.split("?")[0]
        cid = path[len(API) + 1:]
        if not path.startswith(API + "/") or not self._local() or not ID_RE.match(cid):
            return self._send(403, {"error": "forbidden"})
        with LOCK:
            items = load()
            if any(i.get("id") == cid and answered(i) for i in items):
                return self._send(409, {"error": "frozen"})
            kept = [i for i in items if i.get("id") != cid]
            save(kept)
        return self._send(200, {"deleted": len(items) - len(kept)})


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Backstamp preview with comments: http://127.0.0.1:{port}/  (press C on the page to comment)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
