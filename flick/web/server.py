"""`python -m flick web`: the studio in a browser, on this machine only.

Plain http.server, because one person on one machine needs nothing more. It listens on 127.0.0.1. Two kinds of
stranger can still reach that address: another web page open in the same browser, and a name that points here. So
the Host must be ours, other sites are refused, and anything that changes something needs a token only our page has.
"""

from __future__ import annotations

import hmac
import http.client
import json
import mimetypes
import os
import re
import secrets
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from flick import accounts, harness, llm, settings
from flick.web.room import Refused, Room

APP = Path(__file__).resolve().parent / "app"
POLICY = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"
TYPES = {".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".woff2": "font/woff2", ".webm": "video/webm", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".jpg": "image/jpeg", ".wav": "audio/wav"}


class Hub:
    """Tells every open page what has changed. Pages that fall behind skip straight to the newest."""

    def __init__(self):
        self.changed = threading.Condition()
        self.versions = {"state": 1, "live": 1, "film": 1, "sign_in": 1}

    def tell(self, kind: str) -> None:
        with self.changed:
            self.versions[kind] += 1
            self.changed.notify_all()


class Studio(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != "nt"  # on Windows, reuse lets two programs hold one port at once

    def __init__(self, port: int = 0):
        self.hub = Hub()
        self.room = Room(self.hub.tell)
        self.token = secrets.token_urlsafe(24)
        self.sign_in: accounts.SignIn | None = None
        self.closing = False
        super().__init__(("127.0.0.1", port), Page)
        self.port = self.server_address[1]
        self.worker = threading.Thread(target=self.room.worker, daemon=True)
        self.worker.start()
        threading.Thread(target=self.warm, daemon=True).start()

    def warm(self) -> None:
        """Learn the name of the model in use before anybody asks; the agent takes seconds to answer."""
        try:
            backend = self.room.state()["agent"]["backend"]
            if backend in llm.installed():
                self.room.models(backend)
        except (llm.AgentError, OSError, ValueError):
            pass  # the picker will say what is wrong

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}/"

    def stop(self) -> None:
        self.closing = True
        self.hub.tell("state")
        if self.sign_in:
            self.sign_in.stop()
        self.room.close()

    def handle_error(self, request, client_address) -> None:
        """A browser that walks away in the middle of a video is not an error."""
        import sys
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):
            super().handle_error(request, client_address)


# ---------------------------------------------------------------- what the page can ask for

def word(given: dict, key: str, most: int = 8000) -> str:
    v = given.get(key)
    if not isinstance(v, str) or len(v) > most:
        raise Refused(f"{key} is missing")
    return v


def backend_of(given: dict) -> str:
    b = given.get("backend")
    if b not in llm.BACKENDS:
        raise Refused("no such agent")
    return b


def start_sign_in(s: Studio, given: dict) -> dict:
    if s.sign_in:
        s.sign_in.stop()
    s.sign_in = accounts.SignIn(backend_of(given), word(given, "provider", 80) if given.get("provider") else "", word(given, "method", 80) if given.get("method") else "")
    mine = s.sign_in

    def watch():
        seen = None
        while True:
            now = mine.describe()
            if now != seen:
                seen = now
                if mine.state == "done":
                    s.room.accounts_changed(mine.backend)
                s.hub.tell("sign_in")
            if mine.state not in ("starting", "waiting") or s.closing:
                return
            time.sleep(0.3)
    threading.Thread(target=watch, daemon=True).start()
    return mine.describe()


def cancel_sign_in(s: Studio, _) -> None:
    if s.sign_in:
        s.sign_in.stop()


def send_code(s: Studio, given: dict) -> None:
    if not s.sign_in:
        raise Refused("start the sign-in again")
    s.sign_in.code(word(given, "code", 2000))


def changing(change):
    """An account changed, so the list of models did too."""
    def go(s: Studio, given: dict) -> dict:
        b = backend_of(given)
        change(b, given)
        s.room.accounts_changed(b)
        return accounts.status(b)
    return go


DO = {
    "make": lambda s, g: {"job": s.room.make(g["brief"] if isinstance(g.get("brief"), str) else "", g.get("options") or {}, g.get("pitch"))},
    "pitch": lambda s, g: {"job": s.room.pitch(g["brief"] if isinstance(g.get("brief"), str) else "")},
    "study": lambda s, g: {"job": s.room.study(word(g, "link", 600))},
    "unstudy": lambda s, g: s.room.unstudy(),
    "unpitch": lambda s, g: s.room.unpitch(),
    "talk": lambda s, g: {"job": s.room.talk(g.get("film"), word(g, "text"), g.get("files") or [])},
    "line": lambda s, g: {"job": s.room.line(g.get("film"), word(g, "line", 80), word(g, "text"), word(g, "emotion", 40))},
    "render": lambda s, g: {"job": s.room.render(g.get("film"), bool(g.get("draft")))},
    "resume": lambda s, g: {"job": s.room.resume(g.get("film"))},
    "rewind": lambda s, g: {"job": s.room.rewind(g.get("film"), word(g, "version", 20))},
    "memory": lambda s, g: s.room.set_memory(g.get("text")),
    "undo": lambda s, g: {"job": s.room.undo(g.get("film"))},
    "stop": lambda s, g: s.room.stop(),
    "forget": lambda s, g: s.room.forget(g.get("job")),
    "delete": lambda s, g: s.room.delete(g.get("film")),
    "put_back": lambda s, g: s.room.put_back(g.get("trash")),
    "options": lambda s, g: s.room.set_options(g),
    "prefs": lambda s, g: s.room.set_prefs(g),
    "agent": lambda s, g: s.room.use(backend_of(g), g.get("model"), g.get("effort")),
    "connectors": lambda s, g: s.room.set_connectors(g.get("names") or []),
    "sign_in": start_sign_in,
    "sign_in_code": send_code,
    "sign_in_cancel": cancel_sign_in,
    "sign_out": changing(lambda b, g: accounts.sign_out(b)),
    "add_key": changing(lambda b, g: accounts.add_key(b, word(g, "key", 700), g.get("provider") or "")),
    "remove_key": changing(lambda b, g: accounts.remove_key(b, g.get("connection") or "")),
    "pay_with": changing(lambda b, g: accounts.choose(word(g, "how", 20))),
}

GET = {
    "choices": lambda s, q: s.room.choices(),
    "state": lambda s, q: s.room.state(),
    "film": lambda s, q: s.room.film(q.get("name")),
    "memory": lambda s, q: {"text": harness.memory()},
    "cast": lambda s, q: {"cast": s.room.cast()},
    "models": lambda s, q: {"models": s.room.models(q.get("backend", ""), "fresh" in q)},
    "account": lambda s, q: accounts.status(backend_of(q)),
    "providers": lambda s, q: {"providers": accounts.providers()},
    "connectors": lambda s, q: {"names": llm.connectors(backend_of(q))},
}


class Page(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server: Studio

    def log_message(self, *_) -> None:
        pass

    # ---------------------------------------------------------- who is asking

    def ours(self) -> bool:
        s = self.server
        names = {f"127.0.0.1:{s.port}", f"localhost:{s.port}"}
        origin = self.headers.get("Origin")
        return self.headers.get("Host") in names and self.headers.get("Sec-Fetch-Site", "none") in ("same-origin", "none") and (origin is None or origin in {f"http://{n}" for n in names})

    def do_GET(self) -> None:
        if not self.ours():
            return self.fail(403, "this page is only for the Flick on this machine")
        url = urllib.parse.urlsplit(self.path)
        path, query = urllib.parse.unquote(url.path), dict(urllib.parse.parse_qsl(url.query, keep_blank_values=True))
        try:
            if path == "/":
                page = (APP / "index.html").read_text(encoding="utf-8").replace("%TOKEN%", self.server.token)
                return self.reply(200, page.encode(), "text/html; charset=utf-8")
            if path == "/api/events":
                return self.events()
            if path.startswith("/api/") and path[5:] in GET:
                return self.json(GET[path[5:]](self.server, query))
            if path.startswith("/film/"):
                return self.media(path[6:].split("/"), query)
            if path.startswith("/voice/"):
                return self.file(self.server.room.sample(path[7:]), keep=True)
            if path.startswith("/app/"):
                file = (APP / path[5:]).resolve()
                if file.is_relative_to(APP) and file.is_file() and file.suffix in TYPES and file.suffix != ".html":
                    return self.file(file, keep="fonts" in path or "pip" in path)
            self.fail(404, "not here")
        except (Refused, accounts.AccountError, llm.AgentError) as e:
            self.fail(400, str(e))
        except ConnectionError:
            raise
        except Exception as e:
            self.broke(e)

    do_HEAD = do_GET

    def do_POST(self) -> None:
        self.close_connection = True  # a refused request may leave its body unread
        if not self.ours() or not hmac.compare_digest((self.headers.get("X-Flick") or "").encode(), self.server.token.encode()):
            return self.fail(403, "this page is from before Flick was restarted; reload it")
        if not (self.headers.get("Content-Type") or "").startswith("application/json"):
            return self.fail(415, "JSON only")
        try:
            size = int(self.headers.get("Content-Length") or 0)
            name = self.path.removeprefix("/api/")
            if not 0 <= size <= (12_000_000 if name == "talk" else 100_000):  # pictures come with a message
                return self.fail(413, "that is too long")
            given = json.loads(self.rfile.read(size) or b"{}")
            if name not in DO or not isinstance(given, dict):
                return self.fail(404, "not here")
            self.json(DO[name](self.server, given) or {})
        except (Refused, accounts.AccountError, llm.AgentError) as e:
            self.fail(400, str(e))
        except ValueError:
            self.fail(400, "that could not be read")
        except ConnectionError:
            raise
        except Exception as e:
            self.broke(e)

    # ---------------------------------------------------------- answers

    def broke(self, e: Exception) -> None:
        """The page learns that something failed; the paths and names inside the message stay in the terminal."""
        print(f"  {self.command} {self.path.split('?')[0]}: {type(e).__name__}: {str(e)[:600]}", flush=True)
        self.fail(500, "Something in Flick went wrong. The terminal it runs in says what.")

    def head(self, status: int, kind: str, length: int | None, **more) -> None:
        self.send_response(status)
        self.send_header("Content-Type", kind)
        if length is not None:
            self.send_header("Content-Length", str(length))
        for k, v in {"Cache-Control": "no-store", "Content-Security-Policy": POLICY, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cross-Origin-Resource-Policy": "same-origin", **{k.replace("_", "-"): v for k, v in more.items()}}.items():
            self.send_header(k, v)
        self.end_headers()

    def reply(self, status: int, body: bytes, kind: str) -> None:
        self.head(status, kind, len(body))
        if self.command != "HEAD":
            self.wfile.write(body)

    def json(self, value, status: int = 200) -> None:
        self.reply(status, json.dumps(value).encode(), "application/json")

    def fail(self, status: int, why: str) -> None:
        self.json({"error": why}, status)

    def events(self) -> None:
        """Server-sent events: the whole of whatever changed, at most a few times a second."""
        s = self.server
        self.close_connection = True
        self.head(200, "text/event-stream", None, Connection="close")
        seen, quiet = {}, time.monotonic()
        while not s.closing:
            with s.hub.changed:
                if s.hub.versions == seen:
                    s.hub.changed.wait(10)
                now = dict(s.hub.versions)
            if s.closing:
                return
            for kind in now:
                if now[kind] == seen.get(kind):
                    continue
                body = {"state": s.room.state, "live": lambda: s.room.live, "film": lambda: {}, "sign_in": lambda: s.sign_in.describe() if s.sign_in else None}[kind]
                with s.room.lock:
                    text = json.dumps(body())
                self.wfile.write(f"event: {kind}\ndata: {text}\n\n".encode())
            if now == seen and time.monotonic() - quiet > 9:
                self.wfile.write(b": still here\n\n")
            self.wfile.flush()
            seen, quiet = now, time.monotonic()
            time.sleep(0.2)

    def media(self, parts: list[str], query: dict) -> None:
        room, name = self.server.room, parts[0]
        film, what = room.folder(name), parts[1] if len(parts) > 1 else ""
        if what == "video":
            found = room.video(film)
            save = f'attachment; filename="{name}.mp4"' if "save" in query else None
            return self.file(found, save=save) if found else self.fail(404, "no video yet")
        if what == "picture":
            at = float(query["at"]) if re.fullmatch(r"\d+(\.\d+)?", query.get("at", "")) else None
            found = room.picture(name, at)
            return self.file(found, keep=bool(query.get("v"))) if found else self.fail(404, "no picture yet")
        if what == "captions":
            body = room.captions(name).encode()
            self.head(200, "application/x-subrip; charset=utf-8", len(body), Content_Disposition=f'attachment; filename="{name}.srt"')
            return None if self.command == "HEAD" else self.wfile.write(body)
        if what == "cover":
            at = float(query["at"]) if re.fullmatch(r"\d{1,5}(\.\d+)?", query.get("at", "")) else 1.0
            return self.file(room.cover(name, at), save=f'attachment; filename="{name}-cover.jpg"')
        if what == "frame" and len(parts) == 3 and re.fullmatch(r"\d+(\.\d+)?", parts[2]):
            found = film / "build" / "look" / f"{parts[2]}.jpg"
            if found.is_file():
                return self.file(found, keep=bool(query.get("v")))
        self.fail(404, "not here")

    def file(self, path: Path, keep: bool = False, save: str | None = None) -> None:
        """A file, or the part of it that was asked for: a video player jumps about."""
        with path.open("rb") as f:
            size = f.seek(0, 2)
            start, end, status, more = 0, size - 1, 200, {"Accept_Ranges": "bytes"}
            wanted = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range") or "")
            if wanted and (wanted[1] or wanted[2]):
                start = int(wanted[1]) if wanted[1] else max(0, size - int(wanted[2]))
                end = min(size - 1, int(wanted[2])) if wanted[1] and wanted[2] else size - 1
                if start > end:
                    return self.head(416, "text/plain", 0, Content_Range=f"bytes */{size}")
                status, more["Content_Range"] = 206, f"bytes {start}-{end}/{size}"
            if keep:
                more["Cache_Control"] = "private, max-age=86400"
            if save:
                more["Content_Disposition"] = save
            self.head(status, TYPES.get(path.suffix) or mimetypes.guess_type(path.name)[0] or "application/octet-stream", end - start + 1, **more)
            if self.command == "HEAD":
                return
            f.seek(start)
            left = end - start + 1
            while left > 0 and (piece := f.read(min(left, 1 << 18))):
                self.wfile.write(piece)
                left -= len(piece)


def already(port: int) -> str | None:
    """The address of a Flick that has this port, if that is what has it."""
    url = f"http://127.0.0.1:{port}/"
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url, timeout=3) as r:
            return url if b'<meta name="flick"' in r.read(4000) else None
    except (OSError, http.client.HTTPException):
        return None


def main(port: int = 4747, show: bool = True) -> int:
    settings.HOME.mkdir(parents=True, exist_ok=True)
    try:
        studio = Studio(port)
    except OSError:
        if url := already(port):  # two studios would write over each other
            print(f"\n  Flick is already open at {url}\n")
            if show:
                webbrowser.open(url)
            return 0
        studio = Studio(0)  # something else has that port
    print(f"\n  Flick is open at {studio.url}\n  Only this computer can reach it. Ctrl-C closes it.\n", flush=True)
    if show:
        webbrowser.open(studio.url)
    try:
        studio.serve_forever()
    except KeyboardInterrupt:
        print("\n  closing")
    finally:
        studio.stop()
        studio.server_close()
    return 0
