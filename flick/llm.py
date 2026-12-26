"""Talk to whichever coding agent is installed: Claude Code, Codex or OpenCode.

Using their CLIs means Flick works on the user's own plan, or on a key they
chose to add (see accounts.py). Everything streams: `on_event` hears each word, thought and file edit
as it happens. A Session keeps one conversation open, so the second request
does not have to explain the film again.

No agent gets its hands on this computer. A session has no files, no shell and no
servers of its own: the film goes in as words, and what comes back is words that
Flick checks before anything is written. The one tool there is, searching the web,
is for writers of true stories. This has to hold for every backend, because whoever
can type in the studio can ask the agent for anything.
"""

from __future__ import annotations

import base64
import json
import os
import queue
import re
import shutil
import subprocess
import threading
import time
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from flick import accounts, settings

ROOT = Path(__file__).resolve().parent.parent
BACKENDS = {"claude": "Claude Code", "codex": "Codex", "opencode": "OpenCode"}
QUIET = "You are part of an animation studio's pipeline. Answer with exactly what is asked for, and nothing else."


class AgentError(RuntimeError):
    pass


class Interrupted(AgentError):
    pass


@dataclass(frozen=True)
class Model:
    """One model the user's plan offers, with the effort levels it takes."""
    id: str
    name: str
    about: str = ""
    efforts: tuple[str, ...] = ()
    default: bool = False
    sees: bool = True  # can look at pictures; a director has to


@dataclass(frozen=True)
class Event:
    """kind: text | think | tool | result | tokens | limit"""
    kind: str
    text: str = ""
    data: dict = field(default_factory=dict)


# ---------------------------------------------------------------- what the plan offers

def installed() -> list[str]:
    return [b for b in BACKENDS if shutil.which(b)]


def models(backend: str) -> list[Model]:
    """Ask the CLI itself, so the list is what this account can use today."""
    return {"claude": claude_models, "codex": codex_models, "opencode": opencode_models}[backend]()


def chat(command: list[str], messages: list[dict], done, seconds: float = 30) -> dict:
    """Send JSON lines to a CLI and return the first reply that `done` accepts."""
    p = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8", cwd=ROOT, env=accounts.env(command[0]))
    timer = threading.Timer(seconds, p.kill)
    timer.start()
    try:
        p.stdin.write("".join(json.dumps(m) + "\n" for m in messages))
        p.stdin.flush()
        for line in p.stdout:
            try:
                message = json.loads(line)
            except ValueError:
                continue
            found = done(message)
            if found is not None:
                return found
    except OSError:
        pass
    finally:
        timer.cancel()
        p.kill()
        p.wait()
    raise AgentError(f"{BACKENDS.get(command[0], command[0])} did not list its models; is it signed in? Try running `{command[0]}` once")


def claude_start() -> dict:
    return chat(["claude", "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--strict-mcp-config", *accounts.flags("claude")],
                [{"type": "control_request", "request_id": "models", "request": {"subtype": "initialize"}}],
                lambda m: (m["response"].get("response") or {}) if m.get("type") == "control_response" else None)


def claude_models() -> list[Model]:
    return read_claude(claude_start())


def read_claude(reply: dict) -> list[Model]:
    out = []
    for m in reply.get("models") or []:
        out.append(Model(m["value"], m.get("displayName", m["value"]), m.get("description", ""),
                         tuple(m.get("supportedEffortLevels") or ()), m["value"] == "default"))
    return out


def codex_models() -> list[Model]:
    hello = {"id": 1, "method": "initialize", "params": {"clientInfo": {"name": "flick", "title": "Flick", "version": "1"}}}
    reply = chat(["codex", "app-server"], [hello, {"method": "initialized"}, {"id": 2, "method": "model/list", "params": {"limit": 100}}],
                 lambda m: m.get("result") or {} if m.get("id") == 2 else None)
    return read_codex(reply)


def read_codex(reply: dict) -> list[Model]:
    return [Model(m["model"], m.get("displayName") or m["model"], m.get("description", ""),
                  tuple(e["reasoningEffort"] for e in m.get("supportedReasoningEfforts") or ()), bool(m.get("isDefault")),
                  "image" in (m.get("inputModalities") or ["image"]))
            for m in reply.get("data") or [] if not m.get("hidden")]


def opencode_models() -> list[Model]:
    # `opencode models` wakes the service and refreshes the catalogue; the API adds the variants.
    listed = subprocess.run(["opencode", "models"], capture_output=True, text=True, cwd=ROOT, timeout=60).stdout.split()
    for _ in range(4):
        raw = subprocess.run(["opencode", "api", "get", "/api/model"], capture_output=True, text=True, cwd=ROOT, timeout=30).stdout
        try:
            rich = read_opencode(json.loads(raw))
        except (ValueError, KeyError, TypeError):
            rich = []
        if rich:
            return [m for m in rich if not listed or m.id in listed]
        time.sleep(0.5)
    if not listed:
        raise AgentError("OpenCode listed no models; run `opencode auth login`")
    return [Model(x, x) for x in listed if "/" in x]


def read_opencode(reply: dict) -> list[Model]:
    out = []
    for m in reply.get("data") or []:
        able = m.get("capabilities") or {}
        if not m.get("enabled", True) or not able.get("tools", True):
            continue
        price = (m.get("cost") or [{}])[0].get("output")
        out.append(Model(f"{m['providerID']}/{m['id']}", m.get("name", m["id"]), f"{m['providerID']}{' · free' if price == 0 else ''}",
                         tuple(v["id"] for v in m.get("variants") or ()), False, "image" in (able.get("input") or ["image"])))
    return out


# ---------------------------------------------------------------- agents

class Agent:
    def __init__(self, backend: str | None = None, model: str | None = None, effort: str | None = None, connectors: list[str] | None = None, on_event=None):
        self.backend = backend or os.environ.get("FLICK_AGENT") or settings.load().get("agent") or next(iter(installed()), None)
        if self.backend not in BACKENDS:
            raise AgentError("no agent found; install Claude Code, Codex or OpenCode, or set FLICK_AGENT")
        kept = settings.choice(self.backend)
        self.model = model or os.environ.get("FLICK_MODEL") or kept.get("model")
        # A saved effort belongs to the saved model; another model may not have that level.
        self.effort = effort or os.environ.get("FLICK_EFFORT") or (kept.get("effort") if self.model == kept.get("model") else None)
        self.connectors = list(connectors or [])
        self.on_event = on_event or (lambda event: None)
        self.open: set[Session] = set()
        self.stopped = False

    def stop(self) -> None:
        """Interrupt whatever is being thought about, and everything that checks `halt`."""
        self.stopped = True
        for s in list(self.open):
            s.interrupt()

    def halt(self) -> None:
        """Called between pieces of local work, so a render stops as quickly as a model does."""
        if self.stopped:
            raise Interrupted("stopped")

    @property
    def signature(self) -> str:
        """Names the model and effort, so timings learned on one are not applied to another."""
        return "/".join([self.backend, self.model or "default", self.effort or "default"])

    def ask(self, prompt: str, images=(), minutes: float = 15, web: bool = False) -> str:
        """One question, one answer."""
        with self.session(web=web) as s:
            return s.send(prompt, images, minutes)

    def ask_json(self, prompt: str, images=(), minutes: float = 15, web: bool = False):
        with self.session(web=web) as s:
            reply = s.send(prompt + "\n\nReply with the JSON only, no commentary.", images, minutes)
            try:
                return parse_json(reply)
            except ValueError as e:
                return parse_json(s.send(f"That is not valid JSON ({e}). Send the complete corrected JSON and nothing else.", (), minutes))

    def session(self, system: str | None = None, web: bool = False, resume: str | None = None) -> "Session":
        """A conversation that can think and answer. web: it may search, and use the connectors that were switched on. resume: the id of one to go on with."""
        return {"claude": ClaudeSession, "codex": CodexSession, "opencode": OpenCodeSession}[self.backend](self, system, web, resume)

    def helper(self) -> "Agent":
        """Somebody else to ask at the same time, on the same model. What they say is not shown; stopping this agent stops them too."""
        other = Agent(self.backend, self.model, self.effort, self.connectors)
        other.open = self.open
        return other


class Session:
    def __init__(self, agent: Agent, system: str | None = None, web: bool = False, resume: str | None = None):
        self.agent, self.system, self.web = agent, system or QUIET, web
        self.id: str | None = resume if resume and re.fullmatch(r"[\w-]{6,80}", resume) else None
        self.stopped = False
        agent.halt()
        self.start()
        agent.open.add(self)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()

    def tell(self, kind: str, text: str = "", **data) -> None:
        self.agent.on_event(Event(kind, text, data))

    def start(self) -> None: ...
    def close(self) -> None:
        self.agent.open.discard(self)

    def send(self, prompt: str, images=(), minutes: float = 15) -> str:
        raise NotImplementedError


def kill(p: subprocess.Popen) -> None:
    if p.poll() is None:
        p.terminate()
        try:
            p.wait(5)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()


def reader(p: subprocess.Popen) -> tuple[queue.Queue, list[str]]:
    """Read a process from threads, so waiting on it can time out and be interrupted."""
    lines, errors = queue.Queue(), []

    def out():
        for line in p.stdout:
            lines.put(line)
        lines.put(None)

    threading.Thread(target=out, daemon=True).start()
    threading.Thread(target=lambda: errors.extend(p.stderr), daemon=True).start()
    return lines, errors


class ClaudeSession(Session):
    """One long-lived `claude` process: every turn after the first starts with a warm cache."""

    def command(self) -> list[str]:
        a = self.agent
        cmd = ["claude", "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--include-partial-messages", "--verbose", *accounts.flags("claude")]
        if a.model and a.model != "default":
            cmd += ["--model", a.model]
        if a.effort:
            cmd += ["--effort", a.effort]
        # The user's own hooks, plugins and servers would slow every call and could change the answer.
        # Connectors come from the account, so asking for one has to switch those back on.
        if not (a.connectors and self.web):
            cmd += ["--strict-mcp-config", "--setting-sources", ""]
        cmd += ["--disable-slash-commands", "--system-prompt", self.system]
        if self.id:
            cmd += ["--resume", self.id]
        # Searching settles most facts in seconds; opening pages one by one took longer than the rest of the script.
        cmd += ["--tools", "WebSearch" if self.web else "", "--permission-mode", "default"]
        if self.web:
            cmd += ["--allowedTools", ",".join(["WebSearch", *(f"mcp__{re.sub(r'[^A-Za-z0-9_-]', '_', c)}" for c in a.connectors)])]
        return cmd

    def start(self) -> None:
        self.p = subprocess.Popen(self.command(), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", cwd=quiet_place(), env=accounts.env(self.agent.backend))
        self.lines, self.errors = reader(self.p)

    def close(self) -> None:
        super().close()
        kill(self.p)

    def write(self, message: dict) -> None:
        try:
            self.p.stdin.write(json.dumps(message) + "\n")
            self.p.stdin.flush()
        except OSError as e:
            raise AgentError(f"Claude Code has stopped: {''.join(self.errors)[-600:]}") from e

    def interrupt(self) -> None:
        self.stopped = True
        self.write({"type": "control_request", "request_id": f"stop-{time.time()}", "request": {"subtype": "interrupt"}})

    def send(self, prompt: str, images=(), minutes: float = 15) -> str:
        content = [{"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": base64.b64encode(Path(i).read_bytes()).decode()}} for i in images]
        self.agent.halt()
        self.stopped = False
        self.write({"type": "user", "message": {"role": "user", "content": [*content, {"type": "text", "text": prompt}]}})
        until = time.monotonic() + minutes * 60
        while True:
            try:
                line = self.lines.get(timeout=min(1.0, max(0.01, until - time.monotonic())))
            except queue.Empty:
                if time.monotonic() > until:
                    self.interrupt()
                    raise AgentError(f"Claude did not finish within {minutes:g} minutes")
                continue
            if line is None:
                raise AgentError(f"Claude Code has stopped: {''.join(self.errors)[-800:] or 'no message'}")
            try:
                m = json.loads(line)
            except ValueError:
                continue
            self.id = m.get("session_id") or self.id
            if m.get("type") == "result":
                if self.stopped:
                    raise Interrupted("stopped")
                if m.get("is_error"):
                    raise AgentError(f"Claude: {m.get('result') or m.get('subtype') or 'failed'}")
                return m.get("result") or ""
            for e in read_claude_event(m):
                self.tell(e.kind, e.text, **e.data)


def quiet_place(web: bool = False) -> Path:
    """An empty folder to think in, so no project files or instructions leak into the prompt."""
    quiet = settings.HOME / ("quiet-web" if web else "quiet")  # two, because OpenCode reads its rules from the folder
    quiet.mkdir(parents=True, exist_ok=True)
    return quiet


def read_claude_event(m: dict) -> list[Event]:
    kind = m.get("type")
    if kind == "stream_event":
        e = m["event"]
        delta = e.get("delta") or {}
        if delta.get("type") == "text_delta":
            return [Event("text", delta["text"])]
        if delta.get("type") == "thinking_delta":
            return [Event("think", delta.get("thinking", ""))]
        if delta.get("type") == "input_json_delta":
            return [Event("tokens", delta.get("partial_json", ""))]
        return []
    if kind == "assistant":
        return [Event("tool", describe(c["name"], c.get("input") or {}), {"name": c["name"], "input": c.get("input") or {}})
                for c in m["message"]["content"] if c.get("type") == "tool_use"]
    if kind == "user" and isinstance(m["message"].get("content"), list):
        return [Event("result", flatten(c.get("content"))[:400], {"error": bool(c.get("is_error"))}) for c in m["message"]["content"] if c.get("type") == "tool_result"]
    if kind == "rate_limit_event":
        info = m.get("rate_limit_info") or {}
        return [Event("limit", "", {k: w for k, w in (info.get("unifiedWindows") or {}).items()})]
    return []


def flatten(content) -> str:
    if isinstance(content, str):
        return content
    return " ".join(c.get("text", "") for c in content or [] if isinstance(c, dict))


def describe(tool: str, given: dict) -> str:
    """One readable line for a tool call."""
    path = given.get("file_path") or given.get("filePath") or given.get("path") or ""
    short = "/".join(Path(path).parts[-2:]) if path else ""
    verb = {"write": "Write", "edit": "Edit", "multiedit": "Edit", "patch": "Edit", "apply_patch": "Edit", "read": "Read", "grep": "Search", "glob": "Find", "shell": "Run", "bash": "Run", "websearch": "Search the web", "webfetch": "Open"}.get(tool.lower(), tool.replace("mcp__", "").replace("__", " › "))
    return f"{verb} {short or given.get('pattern') or given.get('query') or given.get('url') or given.get('command') or ''}".strip()[:110]


class OneShotSession(Session):
    """Codex and OpenCode run a process per turn and pick the conversation up by its id."""

    p: subprocess.Popen | None = None

    def command(self, images) -> list[str]:
        raise NotImplementedError

    def read(self, m: dict) -> list[Event]:
        raise NotImplementedError

    def close(self) -> None:
        super().close()
        if self.p:
            kill(self.p)

    def interrupt(self) -> None:
        self.stopped = True
        if self.p:
            kill(self.p)

    def send(self, prompt: str, images=(), minutes: float = 15) -> str:
        self.agent.halt()
        first, self.stopped, said, self.failed = self.id is None, False, [], ""
        name = BACKENDS[self.agent.backend]
        self.p = subprocess.Popen(self.command([str(Path(i).resolve()) for i in images]), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", cwd=quiet_place(self.web), env=accounts.env(self.agent.backend))
        lines, errors = reader(self.p)
        self.p.stdin.write((self.system + "\n\n" if first else "") + prompt)
        self.p.stdin.close()
        until = time.monotonic() + minutes * 60
        while True:
            try:
                line = lines.get(timeout=min(1.0, max(0.01, until - time.monotonic())))
            except queue.Empty:
                if time.monotonic() > until:
                    kill(self.p)
                    raise AgentError(f"{name} did not finish within {minutes:g} minutes")
                continue
            if line is None:
                break
            try:
                m = json.loads(line)
            except ValueError:
                continue
            for e in self.read(m):
                if e.kind == "text":
                    said.append(e.text)
                self.tell(e.kind, e.text, **e.data)
        code = self.p.wait()
        if self.stopped:
            raise Interrupted("stopped")
        if code or self.failed:
            raise AgentError(f"{name}: {self.failed or ''.join(errors)[-800:] or f'exited with {code}'}")
        return said[-1] if said else ""


# Codex runs commands even in its read-only sandbox, and that can read the whole disk. These are what let it act.
HANDS = ("shell_tool", "unified_exec", "multi_agent", "goals", "view_image", "image_generation", "apps", "plugins", "browser_use", "computer_use", "sleep_tool")


@lru_cache(maxsize=1)
def codex_hands() -> tuple[str, ...]:
    """The ones this version knows: it refuses to start when told to switch off something it has never heard of."""
    listed = subprocess.run(["codex", "features", "list"], capture_output=True, text=True, cwd=ROOT, timeout=30).stdout
    known = {line.split()[0] for line in listed.splitlines() if line.split()}
    if "shell_tool" not in known:
        raise AgentError("this version of Codex cannot be kept away from your files; update it with `npm install -g @openai/codex`")
    return tuple(h for h in HANDS if h in known)


class CodexSession(OneShotSession):
    """Codex with its hands tied: no shell, no files, no servers."""

    def command(self, images) -> list[str]:
        a = self.agent
        cmd = ["codex", "exec", "--json", "--skip-git-repo-check", "--sandbox", "read-only"]
        for hand in codex_hands():
            cmd += ["-c", f"features.{hand}=false"]
        if not (a.connectors and self.web):
            cmd += ["--ignore-user-config"]  # that is where its MCP servers are
        cmd += ["--model", a.model] if a.model else []
        cmd += ["-c", f'model_reasoning_effort="{a.effort}"'] if a.effort else []
        cmd += ["-c", f'web_search="{"live" if self.web else "disabled"}"']
        if self.id:
            cmd += ["resume", self.id]
        for i in images:
            cmd += ["--image", i]
        return [*cmd, "-"]

    def read(self, m: dict) -> list[Event]:
        kind, item = m.get("type"), m.get("item") or {}
        if kind == "thread.started":
            self.id = m["thread_id"]
        elif kind == "turn.failed":
            self.failed = (m.get("error") or {}).get("message", "failed")
        elif kind == "turn.completed":
            return [Event("tokens", "", m.get("usage") or {})]
        elif kind == "item.started" and item.get("type") == "command_execution":
            return [Event("tool", describe("shell", item), {"name": "shell", "input": {}})]
        elif kind == "item.completed":
            what = item.get("type")
            if what == "agent_message":
                return [Event("text", item["text"])]
            if what == "reasoning":
                return [Event("think", item["text"])]
            if what == "file_change":
                return [Event("tool", describe("edit", {"path": c["path"]}), {"name": "edit", "input": c}) for c in item["changes"]]
            if what == "web_search":
                return [Event("tool", describe("websearch", item), {"name": "websearch", "input": {}})]
            if what == "mcp_tool_call":
                return [Event("tool", f"{item.get('server')} › {item.get('tool')}", {"name": "mcp", "input": {}})]
        return []


class OpenCodeSession(OneShotSession):
    """OpenCode takes its permissions from a file in the folder it starts in. Everything is refused, then the few exceptions."""

    def rules(self) -> dict:
        may = ["websearch", *(re.sub(r"[^A-Za-z0-9_-]", "_", c) + "_*" for c in self.agent.connectors)] if self.web else []
        return {"permission": {"*": "deny", **{x: "allow" for x in may}},  # version 1
                "permissions": [{"action": "*", "resource": "*", "effect": "deny"}, *({"action": x, "resource": "*", "effect": "allow"} for x in may)]}

    def start(self) -> None:
        (quiet_place(self.web) / "opencode.json").write_text(json.dumps(self.rules()), encoding="utf-8")

    def command(self, images) -> list[str]:
        a = self.agent
        cmd = ["opencode", "run", "--format", "json"]
        if a.model:
            cmd += ["--model", a.model + (f"#{a.effort}" if a.effort else "")]
        if self.id:
            cmd += ["--session", self.id]
        for i in images:
            cmd += ["--file", i]
        return cmd

    def read(self, m: dict) -> list[Event]:
        self.id = m.get("sessionID") or self.id
        kind, part = m.get("type"), m.get("part") or {}
        if kind == "text":
            return [Event("text", part.get("text", ""))]
        if kind == "reasoning":
            return [Event("think", part.get("text", ""))]
        if kind == "tool_use":
            state = part.get("state") or {}
            return [Event("tool", describe(part.get("tool", "tool"), state.get("input") or {}), {"name": part.get("tool"), "input": state.get("input") or {}})]
        if kind == "step_finish":
            return [Event("tokens", "", part.get("tokens") or {})]
        if kind == "error":
            e = m.get("error") or {}
            self.failed = (e.get("data") or {}).get("message") or e.get("message") or e.get("name") or "failed"
        return []


def connectors(backend: str) -> list[str]:
    """MCP servers the user has set up in their agent, by name."""
    done = subprocess.run([backend, "mcp", "list"], capture_output=True, text=True, cwd=ROOT, timeout=60, env=accounts.env(backend))
    names = []
    for line in re.sub(r"\x1b\[[0-9;]*m", "", done.stdout).splitlines():
        found = re.match(r"^[^\w]*(\w[\w .@/-]*?)(?::|\s{2,})", line.strip()) if re.search(r"✔|✓|\bconnected\b|\benabled\b", line, re.I) else None
        if found:
            names.append(found[1].strip())
    return names


def parse_json(text: str):
    """The outermost JSON value in a reply, with or without a code fence."""
    fenced = re.search(r"```(?:json)?\s*\n(.*?)```", text, re.S)
    body = fenced.group(1) if fenced else text
    start = min((i for i in (body.find("{"), body.find("[")) if i >= 0), default=-1)
    if start < 0:
        raise ValueError("no JSON in the reply")
    return json.JSONDecoder().raw_decode(body[start:])[0]
