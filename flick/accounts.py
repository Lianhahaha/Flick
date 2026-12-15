"""Who pays for the thinking: the user's own plan, or an API key.

Each coding agent keeps its own sign-in, and Flick uses that. Two things are added. A sign-in can be started from
Flick, because `claude auth login` and `codex login` expect a terminal. And a key can be pasted: Codex and
OpenCode store theirs themselves; Claude Code only reads one from its environment, so Flick keeps that one in
.flick/keys.json, readable by the user alone. A key is never printed, logged, or sent back to the browser.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.request

from flick import settings

CLAUDE_KEYS = ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN")
INSTALL = {"claude": "npm install -g @anthropic-ai/claude-code", "codex": "npm install -g @openai/codex", "opencode": "npm install -g opencode-ai"}
POPULAR = ("opencode", "openrouter", "anthropic", "openai", "google", "github-copilot", "groq", "deepseek", "xai", "mistral", "moonshotai", "zai")


class AccountError(RuntimeError):
    pass


# ---------------------------------------------------------------- what a child process is given

def held() -> str | None:
    return settings.read("keys.json", {}).get("claude")


def use() -> str | None:
    """'account', 'key', or None when the user has not said: then the environment stays as it is."""
    return settings.load().get("auth", {}).get("claude")


def choose(how: str) -> None:
    if how not in ("account", "key"):
        raise AccountError("choose account or key")
    if how == "key" and not (held() or os.environ.get("ANTHROPIC_API_KEY")):
        raise AccountError("add an API key first")
    settings.save(auth={**settings.load().get("auth", {}), "claude": how})


def env(backend: str) -> dict[str, str]:
    """The environment for this agent's process, with the key the user chose and no other."""
    now = dict(os.environ)
    if backend == "claude" and use():
        for k in CLAUDE_KEYS:
            now.pop(k, None)
        if use() == "key":
            now["FLICK_CLAUDE_KEY"] = held() or os.environ.get("ANTHROPIC_API_KEY", "")
    return now


def flags(backend: str) -> list[str]:
    """Claude Code ignores a key in its environment while somebody is signed in, but always asks a key helper."""
    return ["--settings", '{"apiKeyHelper": "printenv FLICK_CLAUDE_KEY"}'] if backend == "claude" and use() == "key" else []


def run(command: list[str], given: str | None = None, seconds: float = 40, **kw) -> subprocess.CompletedProcess:
    try:
        return subprocess.run(command, input=given, capture_output=True, text=True, timeout=seconds, cwd=settings.HOME if settings.HOME.exists() else None, **kw)
    except subprocess.TimeoutExpired:
        raise AccountError(f"{command[0]} did not answer; try again") from None
    except OSError as e:
        raise AccountError(f"{command[0]} could not be started: {e}") from None


# ---------------------------------------------------------------- what is there now

def status(backend: str) -> dict:
    out = {"backend": backend, "installed": bool(shutil.which(backend)), "install": INSTALL[backend], "signed_in": False, "who": "", "plan": "", "key": "", "use": "", "connections": []}
    if out["installed"]:
        {"claude": claude, "codex": codex, "opencode": opencode}[backend](out)
    return out


def claude(out: dict) -> None:
    bare = {k: v for k, v in os.environ.items() if k not in CLAUDE_KEYS}
    try:
        said = json.loads(run(["claude", "auth", "status"], env=bare).stdout)
    except ValueError:
        said = {}
    out["signed_in"] = bool(said.get("loggedIn"))
    out["who"], out["plan"] = said.get("email") or "", said.get("subscriptionType") or ""
    mine, theirs = held(), os.environ.get("ANTHROPIC_API_KEY")
    out["key"] = f"ends in {mine[-4:]}" if mine else "from your environment" if theirs else ""
    out["key_is_ours"] = bool(mine)
    out["use"] = use() or "account"


def codex(out: dict) -> None:
    done = run(["codex", "login", "status"])
    said = (done.stdout + done.stderr).strip()
    out["signed_in"] = done.returncode == 0
    out["use"] = "key" if "api key" in said.lower() else "account"
    if out["signed_in"]:
        out["plan"] = "API key" if out["use"] == "key" else "ChatGPT"


def opencode(out: dict) -> None:
    for x in integrations():
        for c in x.get("connections") or []:
            out["connections"].append({"provider": x["id"], "name": x.get("name", x["id"]), "id": c.get("id", ""), "label": c.get("label") or c.get("type") or "", "ours": str(c.get("id", "")).startswith("cred_flick")})
    out["signed_in"] = bool(out["connections"])
    out["use"] = "account"


def api(method: str, path: str, body: dict | None = None):
    """OpenCode's own service. A body goes in on the command line, so it never carries a key."""
    done = run(["opencode", "api", method, path, *(["-d", json.dumps(body)] if body is not None else [])])
    if done.returncode:
        said = next((x for x in reversed(clean(done.stderr, "\0").splitlines()) if x.startswith("Error:")), "") or clean(done.stderr, "\0")
        raise AccountError(f"OpenCode: {said.removeprefix('Error: ') or 'no answer'}")
    try:
        return json.loads(done.stdout) if done.stdout.strip() else {}
    except ValueError:
        raise AccountError((done.stderr or done.stdout).strip()[-300:] or "OpenCode did not answer") from None


def integrations() -> list[dict]:
    for _ in range(4):
        found = api("get", "/api/integration").get("data") or []
        if found:
            return found
        time.sleep(0.5)  # the service is still waking up
    return []


def providers() -> list[dict]:
    """Where OpenCode can get models from, the well-known ones first."""
    out = [{"id": x["id"], "name": x.get("name", x["id"]), "key": any(m.get("type") == "key" for m in x.get("methods") or []),
            "sign_in": [{"id": m["id"], "label": m.get("label") or "Sign in"} for m in x.get("methods") or [] if m.get("type") == "oauth" and m.get("id") and not (m.get("form") or [])]} for x in integrations()]
    return sorted((x for x in out if x["key"] or x["sign_in"]), key=lambda x: (POPULAR.index(x["id"]) if x["id"] in POPULAR else len(POPULAR), x["name"].lower()))


# ---------------------------------------------------------------- keys

def add_key(backend: str, key: str, provider: str = "") -> None:
    key = key.strip()
    if not re.fullmatch(r"[\x21-\x7e]{8,600}", key):
        raise AccountError("that does not look like an API key; copy the whole key, with no spaces")
    if backend == "claude":
        if not key.startswith("sk-ant-"):
            raise AccountError("a Claude key starts with sk-ant-")
        if refused(key):
            raise AccountError("Anthropic does not know this key; copy it again, or make a new one")
        keep({**settings.read("keys.json", {}), "claude": key})
        choose("key")
    elif backend == "codex":
        done = run(["codex", "login", "--with-api-key"], key)
        if done.returncode:
            raise AccountError(clean(done.stderr or done.stdout, key) or "Codex did not accept the key")
    else:
        if not re.fullmatch(r"[A-Za-z0-9._-]{1,80}", provider):
            raise AccountError("choose which provider the key is for")
        entry = {"id": f"cred_flick{re.sub(r'[^A-Za-z0-9]', '', provider)}", "integrationID": provider, "label": "Flick", "active": True, "value": {"type": "key", "key": key}}
        done = run(["opencode", "auth", "import"], json.dumps([entry]))
        if done.returncode:
            raise AccountError(clean(done.stderr or done.stdout, key) or "OpenCode did not accept the key")


def refused(key: str) -> bool:
    """Ask the company that issued it. A wrong key would otherwise only show in the middle of a film."""
    asked = urllib.request.Request("https://api.anthropic.com/v1/models?limit=1", headers={"x-api-key": key, "anthropic-version": "2023-06-01"})
    try:
        with urllib.request.urlopen(asked, timeout=15):
            return False
    except urllib.error.HTTPError as e:
        return e.code == 401
    except OSError:
        return False  # no network now; the key may still be good


def clean(text: str, key: str) -> str:
    return re.sub(r"\x1b\[[0-9;?]*[A-Za-z]", "", text).replace(key, "…").strip()[-900:]


def keep(keys: dict) -> None:
    settings.HOME.mkdir(parents=True, exist_ok=True)
    part = settings.HOME / "keys.json.part"
    part.unlink(missing_ok=True)
    with os.fdopen(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as f:
        json.dump(keys, f)
    part.replace(settings.HOME / "keys.json")


def remove_key(backend: str, connection: str = "") -> None:
    if backend == "claude":
        keep({k: v for k, v in settings.read("keys.json", {}).items() if k != "claude"})
        settings.save(auth={k: v for k, v in settings.load().get("auth", {}).items() if k != "claude"} | ({"claude": "account"} if use() else {}))
    elif backend == "codex":
        sign_out("codex")
    else:
        if not re.fullmatch(r"cred_flick[A-Za-z0-9]{1,80}", connection):
            raise AccountError("this one was added in OpenCode; remove it there")
        api("delete", f"/api/credential/{connection}")


def sign_out(backend: str) -> None:
    command = {"claude": ["claude", "auth", "logout"], "codex": ["codex", "logout"]}.get(backend)
    if not command:
        raise AccountError("remove the provider instead")
    done = run(command)
    if done.returncode:
        raise AccountError(clean(done.stderr or done.stdout, "\0") or "could not sign out")


# ---------------------------------------------------------------- signing in

class SignIn:
    """One sign-in under way. The browser does the work; this waits for it, and passes on a code if one is needed."""

    def __init__(self, backend: str, provider: str = "", method: str = ""):
        self.backend, self.provider = backend, provider
        self.url, self.says, self.state, self.needs_code = "", "", "starting", False
        self.p = self.master = self.attempt = None
        self.began = time.monotonic()
        if backend == "opencode":
            made = api("post", f"/api/integration/{provider}/connect/oauth", {"methodID": method, "answer": {}, "label": "Flick"}).get("data") or {}
            if not made.get("url"):
                raise AccountError("this provider did not offer a sign-in page; paste a key instead")
            self.attempt, self.url, self.says, self.needs_code, self.state = made["attemptID"], made["url"], made.get("instructions") or "", made.get("mode") == "code", "waiting"
            threading.Thread(target=self.poll, daemon=True).start()
        else:
            self.terminal({"claude": ["claude", "auth", "login", "--claudeai"], "codex": ["codex", "login"]}[backend])

    def terminal(self, command: list[str]) -> None:
        """These commands talk to a person at a terminal, so they get one."""
        try:
            import fcntl
            import pty
            import struct
            import termios
        except ImportError:
            raise AccountError(f"on this system, run `{' '.join(command)}` in a terminal, then come back") from None
        self.master, end = pty.openpty()
        fcntl.ioctl(end, termios.TIOCSWINSZ, struct.pack("HHHH", 50, 4000, 0, 0))  # wide, so the address is not broken over lines
        bare = {k: v for k, v in os.environ.items() if k not in CLAUDE_KEYS}
        self.p = subprocess.Popen(command, stdin=end, stdout=end, stderr=end, env=bare, start_new_session=True, close_fds=True)
        os.close(end)
        threading.Thread(target=self.listen, daemon=True).start()

    def listen(self) -> None:
        text = ""
        while True:
            try:
                piece = os.read(self.master, 4096)
            except OSError:
                break
            if not piece:
                break
            text = (text + piece.decode("utf-8", "replace"))[-20000:]
            plain = re.sub(r"\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;?]*[A-Za-z]", "", text)
            found = re.findall(r"https://[^\s\"'<>\x1b]+", plain)
            if found and self.state == "starting":
                self.url, self.state = found[-1], "waiting"
            if re.search(r"paste code", plain, re.I):
                self.needs_code = True
        code = self.p.wait()
        if self.state != "stopped":
            self.state = "done" if code == 0 else "failed"
            self.says = "" if code == 0 else "The sign-in did not finish. Try again."

    def poll(self) -> None:
        path = f"/api/integration/{self.provider}/connect/oauth/{self.attempt}"
        while self.state == "waiting" and time.monotonic() - self.began < 600:
            time.sleep(2)
            try:
                now = (api("get", path).get("data") or {}).get("status")
            except AccountError:
                continue
            if now == "complete":
                self.state = "done"
            elif now not in ("pending", None):
                self.state, self.says = "failed", "The sign-in did not finish. Try again."

    def code(self, text: str) -> None:
        text = text.strip()
        if not re.fullmatch(r"[\x21-\x7e]{4,2000}", text):
            raise AccountError("paste the code from the sign-in page")
        if self.state != "waiting":
            raise AccountError("this sign-in is over; start it again")
        if self.backend == "opencode":
            api("post", f"/api/integration/{self.provider}/connect/oauth/{self.attempt}/complete", {"code": text})
        else:
            os.write(self.master, text.encode() + b"\r")

    def stop(self) -> None:
        if self.state in ("starting", "waiting"):
            self.state = "stopped"
            if self.attempt:
                try:
                    api("delete", f"/api/integration/{self.provider}/connect/oauth/{self.attempt}")
                except AccountError:
                    pass
            if self.p and self.p.poll() is None:
                self.p.terminate()

    def describe(self) -> dict:
        return {"backend": self.backend, "provider": self.provider, "url": self.url, "says": self.says, "state": self.state, "needs_code": self.needs_code}
