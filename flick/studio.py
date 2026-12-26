"""`python -m flick`: talk to the studio.

Works like a coding agent, for films: it looks at the frames, changes, looks again and mends, and you see every step.
Type an idea and a film is made while you watch it happen. Then keep talking:
"make her sadder in the second shot", "why did you cut there?", "shorter".
You can type while it works; what you type waits its turn, and Ctrl-C stops
the turn without losing the film.
"""

from __future__ import annotations

import json
import queue
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

from flick import formats, harness, llm, settings
from flick.llm import ROOT, Agent, AgentError, Event, Interrupted
from flick.progress import bar, clock_text

DIM, BOLD, GOLD, GREEN, RED, OFF = "\x1b[2m", "\x1b[1m", "\x1b[38;5;221m", "\x1b[32m", "\x1b[31m", "\x1b[0m"
COMMANDS = {
    "new": "start another film: /new <idea>", "open": "work on a film: /open <name>", "films": "your films", "model": "choose the agent, model and effort",
    "effort": "how hard the model thinks: /effort low|medium|high|xhigh|max", "format": "kind of film: /format explainer", "seconds": "length: /seconds 30", "aspect": "/aspect 9:16|16:9|1:1",
    "look": "/look toy3d|storybook3d|cel2d", "pace": "/pace fast|balanced|best", "connect": "let the writer use your MCP connectors", "watch": "open the film in your player",
    "sheet": "open the contact sheet", "render": "render the film in full quality", "draft": "render a quick half-size version", "resume": "carry on with a film that was stopped, or improve a finished one", "undo": "take back the last change",
    "plan": "hear what it would do before it does it: /plan <request>", "rewind": "go back to an earlier version", "memory": "what you want in every film; a line that starts with # adds to it", "clear": "forget this conversation and start a new one",
    "status": "settings, plan use, and how accurate the clock has been", "help": "this list", "quit": "leave",
}


def opener(path: Path) -> None:
    cmd = {"darwin": ["open"], "win32": ["cmd", "/c", "start", ""]}.get(sys.platform, ["xdg-open"])
    subprocess.Popen([*cmd, str(path)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


class Screen:
    """Everything the agent does, as it does it."""

    def __init__(self):
        self.lock = threading.RLock()
        self.line = ""            # text that has not reached a line break yet
        self.json = False
        self.state: dict | None = None
        self.activity = ""
        self.limits: dict = {}
        self.typed = 0

    def say(self, text: str = "") -> None:
        with self.lock:
            self.flush()
            print(text)

    def log(self, text) -> None:
        self.say(f"{DIM}{text}{OFF}")

    def flush(self) -> None:
        if self.line and not self.json:
            print(self.line)
        self.line = ""

    def show(self, state: dict) -> None:
        self.state = state

    def hear(self, e: Event) -> None:
        with self.lock:
            if e.kind == "tool":
                self.flush()
                self.json = False
                self.activity = e.text
                print(f"{GREEN}●{OFF} {e.text}")
                for row in str(e.data.get("detail") or "").splitlines():
                    print(f"  {DIM}⎿ {row[:140]}{OFF}")
            elif e.kind == "result" and e.data.get("error"):
                print(f"  {RED}⎿ {e.text.splitlines()[0][:140] if e.text else 'failed'}{OFF}")
            elif e.kind == "think":
                self.activity = "Thinking"
            elif e.kind == "limit":
                self.limits = e.data
            elif e.kind == "text":
                self.typed += len(e.text)
                self.line += e.text
                # Plans are long JSON; show that they are being written, not all of it.
                if not self.json and self.line.strip() and (self.line.lstrip()[:1] in "{[" or self.line.lstrip().startswith(("```ch", "```us"))):
                    self.json = True
                if self.json:
                    self.activity = f"Writing the plan, {self.typed / 1000:.1f}k characters"
                    self.line = self.line[-1:]
                    return
                self.activity = "Answering"
                while "\n" in self.line:
                    done, self.line = self.line.split("\n", 1)
                    print(done)

    def fresh(self) -> None:
        with self.lock:
            self.line, self.json, self.typed, self.activity = "", False, 0, ""


class Studio:
    def __init__(self):
        self.screen = Screen()
        kept = settings.load()
        self.film_options = {"format": formats.DEFAULT, "aspect": "9:16", "look": "toy3d", "pace": "balanced", **kept.get("film", {})}
        if self.film_options["look"] == "blocks3d":  # a look that is gone
            self.film_options["look"] = "toy3d"
        self.connectors = kept.get("connectors", [])
        self.film: Path | None = None
        self.session: llm.Session | None = None
        self.briefed = False
        self.busy = ""
        self.since = 0.0
        self.jobs: queue.Queue = queue.Queue()
        self.agent = self.new_agent()
        self.catalogue: dict[str, list[llm.Model]] = {}

    # ---------------------------------------------------------- settings

    def new_agent(self) -> Agent:
        return Agent(connectors=self.connectors, on_event=self.screen.hear)

    def keep(self, **changes) -> None:
        self.film_options.update(changes)
        settings.save(film=self.film_options)

    def drop_session(self) -> None:
        if self.session:
            self.session.close()
        self.session, self.briefed = None, False

    def toolbar(self) -> str:
        o, a = self.film_options, self.agent
        who = f"{llm.BACKENDS[a.backend]} · {a.model or 'default'} · {a.effort or 'auto'}"
        use = " · ".join(f"{name} {100 * w['utilization']:.0f}% used" for key, name in (("five_hour", "5h"), ("seven_day", "week")) if (w := self.screen.limits.get(key)) and w.get("utilization") is not None)
        left = f" {self.film.name if self.film else 'no film open'}  |  {who}  |  {o['format']} {self.seconds()}s {o['aspect']} {o['pace']}" + (f"  |  {use}" if use else "")
        if not self.busy:
            return left
        s = self.screen.state
        if s and not s["over"]:
            return f" {bar(s)}" + (f" · {self.screen.activity}" if self.screen.activity else "") + "\n" + left
        return f" {self.busy} {clock_text(time.monotonic() - self.since)} · {self.screen.activity or 'working'} · Ctrl-C to stop\n" + left

    def seconds(self) -> int:
        return self.film_options.get("seconds") or formats.get(self.film_options["format"]).seconds

    # ---------------------------------------------------------- work, on its own thread

    def worker(self) -> None:
        while True:
            job = self.jobs.get()
            if job is None:
                return
            label, go = job
            self.busy, self.since, self.screen.state = label, time.monotonic(), None
            self.agent.stopped = False
            self.screen.fresh()
            try:
                go()
            except Interrupted:
                if label == "making":  # a stopped conversation can go on; a stopped film starts a new one
                    self.drop_session()
                self.screen.say(f"{GOLD}stopped{OFF}" + (f". {self.film.name} is kept; /resume carries on from here" if label == "making" and self.film else ""))
            except Exception as e:  # one failed turn must not end the conversation
                self.screen.say(f"{RED}{type(e).__name__ if not isinstance(e, (AgentError, RuntimeError, SystemExit)) else 'problem'}: {str(e)[:900]}{OFF}")
                if isinstance(e, AgentError):
                    self.drop_session()
            finally:
                self.screen.flush()
                self.busy = ""

    def opened(self, film: Path) -> None:
        self.film = film

    def make(self, brief: str, film: Path | None = None) -> None:
        from flick import director
        self.drop_session()
        if not film:
            self.film = None
        began = time.monotonic()
        options = {**self.film_options, "seconds": self.seconds()}
        if film:
            options["film"] = str(film)
        out, self.session = director.make(brief, options, self.agent, self.screen.log, self.screen.show, keep_session=True, opened=self.opened)
        self.drop_session()  # the talk about it starts light, and may use the web and the connectors
        self.screen.say(f"{BOLD}{out}{OFF}\nfinished in {clock_text(time.monotonic() - began)}. /watch to see it, or tell me what to change.")

    def talk(self, text: str) -> None:
        from flick import director
        if not self.session:
            self.session = director.rejoin(self.agent, self.film)
            self.briefed = getattr(self.session, "briefed", False)
        asked, (text, plan) = text, harness.spoken(text)
        text, pictures = harness.mentioned(text, self.film)
        if picked := getattr(self.session, "asks", None):
            if text.strip().isdigit() and 0 < int(text) <= len(picked["options"]):
                text = picked["options"][int(text) - 1]
        try:
            _, changed = director.revise(self.session, self.film, text, self.screen.log, first=not self.briefed, plan=plan, pictures=pictures)
        except AgentError as e:
            if isinstance(e, Interrupted) or not getattr(self.session, "rejoined", False):
                raise
            director.forget_talk(self.film)
            self.drop_session()
            return self.talk(asked)
        self.briefed, self.session.rejoined = True, False
        director.keep_talk(self.session, self.film)
        if self.session.asks:
            self.screen.say("\n".join(f"  {BOLD}{n}{OFF} {o}" for n, o in enumerate(self.session.asks["options"], 1)))
        if changed:
            self.screen.say(f"{DIM}checked. /sheet shows the frames, /draft is a quick render, /render is the finished film, /undo takes it back{OFF}")

    def render(self, draft: bool) -> None:
        from flick import produce
        from flick.progress import Heartbeat, Progress, Step
        frames = produce.timeline_of(self.film)["frames"]
        p = Progress([Step("render", "Rendering", "draft" if draft else "render", frames)], self.screen.show)
        with Heartbeat(p):
            p.start("render")
            out = produce.render(self.film, draft, log=lambda *_: None, tick=lambda a, b: (self.agent.halt(), p.tick("render", a, b)))
            p.finish("render")
            p.complete()
        self.screen.say(f"{BOLD}{out}{OFF}")

    def stop(self) -> None:
        if self.busy:
            self.jobs.queue.clear()
            self.agent.stop()

    # ---------------------------------------------------------- commands

    def newest(self) -> Path | None:
        found = sorted((self.film / "build").glob("*.mp4"), key=lambda p: p.stat().st_mtime) if self.film else []
        return found[-1] if found else next(iter(self.film.glob("*.mp4")), None) if self.film else None

    def command(self, text: str, ask) -> bool:
        """Returns False to leave. `ask(title, rows)` lets the user pick a row, or returns None."""
        name, _, rest = text[1:].partition(" ")
        rest, say = rest.strip(), self.screen.say
        saved = harness.commands()
        full = [c for c in (*COMMANDS, *saved) if c.startswith(name)]
        name = name if name in COMMANDS or name in saved else full[0] if len(full) == 1 else name
        if name in ("quit", "exit"):
            return False
        if name in saved and name not in COMMANDS or name == "plan":
            if self.film or self.busy == "making":
                self.jobs.put(("working", lambda: self.talk(f"/{name} {rest}".strip())))
            else:
                say("open a film first: /films")
        elif name == "help" or name not in COMMANDS:
            if name != "help":
                say(f"no command /{name}")
            say("\n".join(f"  {GOLD}/{c:13}{OFF} {about}" for c, about in [*COMMANDS.items(), *((c, a) for c, (a, _) in saved.items())]))
        elif name == "memory":
            say(harness.memory() or "nothing yet. Start a line with # to add to it: # no narrator jokes about food")
            say(f"{DIM}{harness.MEMORY}{OFF}")
        elif name == "clear":
            self.drop_session()
            if self.film:
                from flick import director
                director.forget_talk(self.film)
            say("a new conversation; the film is as it was")
        elif name == "new":
            if rest:
                self.jobs.put(("making", lambda: self.make(rest)))
            else:
                self.drop_session()
                self.film = None
                say("what is the next film about?")
        elif name in ("films", "open"):
            films = sorted((p.parent for p in (ROOT / "films").glob("*/screenplay.json")), key=lambda p: -p.stat().st_mtime)
            if not films:
                say("no films yet")
                return True
            found = next((f for f in films if f.name == rest), None) or (next((f for f in films if rest and rest in f.name), None))
            if not found:
                n = ask("Films", [(f.name, json.loads((f / "screenplay.json").read_text(encoding="utf-8")).get("logline", "")) for f in films])
                found = films[n] if n is not None else None
            if found:
                self.drop_session()
                self.film = found
                say(f"opened {BOLD}{found.name}{OFF}. Tell me what to change.")
        elif name == "model":
            self.pick_model(ask)
        elif name == "effort":
            levels = next((m.efforts for m in self.models(self.agent.backend) if m.id == (self.agent.model or "default")), ()) or ("low", "medium", "high")
            if rest not in levels:
                n = ask("Effort", [(x, "") for x in levels])
                rest = levels[n] if n is not None else ""
            if rest:
                self.use(self.agent.backend, self.agent.model, rest)
        elif name in ("format", "aspect", "look", "pace"):
            rows = {"format": [(f.name, f.about) for f in formats.FORMATS.values()], "aspect": [("9:16", "phones"), ("16:9", "screens"), ("1:1", "square")], "look": [("toy3d", "toy figures, printed cartoon faces"), ("storybook3d", "soft 3D"), ("cel2d", "flat colour with ink lines")],
                    "pace": [("fast", "the director looks once"), ("balanced", "an editor reads the script, the director looks twice"), ("best", "four looks, every take recorded; much slower")]}[name]
            if rest not in [r[0] for r in rows]:
                n = ask(name.title(), rows)
                rest = rows[n][0] if n is not None else ""
            if rest:
                self.keep(**{name: rest})
                say(f"{name}: {rest}")
        elif name == "seconds":
            if rest.isdigit() and 5 <= int(rest) <= 300:
                self.keep(seconds=int(rest))
            elif rest == "auto":
                self.keep(seconds=None)
            else:
                say("5 to 300, or auto for the format's own length")
        elif name == "connect":
            have = llm.connectors(self.agent.backend)
            if not have:
                say(f"no connected MCP servers in {llm.BACKENDS[self.agent.backend]}; add one there first")
                return True
            n = ask("Connectors (choose one to switch it on or off)", [(x, "on" if x in self.connectors else "off") for x in have])
            if n is not None:
                self.connectors = sorted(set(self.connectors) ^ {have[n]})
                settings.save(connectors=self.connectors)
                self.drop_session()
                self.agent = self.new_agent()
                say(f"connectors on: {', '.join(self.connectors) or 'none'}")
        elif name == "status":
            self.status()
        elif not self.film:
            say("open a film first: /films")
        elif name in ("watch", "sheet"):
            found = self.newest() if name == "watch" else next(iter(sorted((self.film / "build").glob("look-*.jpg"))), None)
            opener(found) if found else say("nothing to show yet; /draft renders one")
            if found:
                say(str(found))
        elif name in ("render", "draft"):
            self.jobs.put(("rendering", lambda: self.render(name == "draft")))
        elif name == "resume":
            film = self.film
            self.jobs.put(("making", lambda: self.make("", film)))
        elif name == "rewind":
            from flick import director
            kept, film = harness.versions(self.film), self.film
            n = ask("Go back to before", [(f"{v['when']}  {v['before'] or 'an earlier change'}", "") for v in kept]) if kept else None
            if n is not None:
                self.jobs.put(("going back", lambda: (director.rewind(film, kept[n]["id"]), say("back to how it was then; /undo returns to now"))))
            elif not kept:
                say("this is the first version")
        elif name == "undo":
            from flick import director
            self.jobs.put(("undoing", lambda: say("took back the last change" if director.undo(self.film) else "nothing to take back")))
        return True

    def models(self, backend: str) -> list[llm.Model]:
        if backend not in self.catalogue:
            self.catalogue[backend] = llm.models(backend)
        return self.catalogue[backend]

    def use(self, backend: str, model: str | None, effort: str | None) -> None:
        settings.choose(backend, model, effort)
        self.drop_session()
        self.agent = self.new_agent()
        self.screen.say(f"using {llm.BACKENDS[backend]} · {model or 'default'} · {effort or 'auto effort'}")

    def pick_model(self, ask) -> None:
        have = llm.installed()
        n = ask("Agent", [(llm.BACKENDS[b], "in use" if b == self.agent.backend else "") for b in have]) if len(have) > 1 else 0
        if n is None:
            return
        backend = have[n]
        try:
            found = self.models(backend)
        except AgentError as e:
            self.screen.say(f"{RED}{e}{OFF}")
            return
        seeing = [m for m in found if m.sees]
        n = ask(f"{llm.BACKENDS[backend]}: what your account offers" + (f" ({len(found) - len(seeing)} that cannot see pictures are left out)" if len(seeing) < len(found) else ""), [(m.name, f"{m.id}  {m.about}") for m in seeing])
        if n is None:
            return
        model, effort = seeing[n], None
        if model.efforts:
            k = ask(f"{model.name}: effort", [("auto", "follows the pace"), *[(e, "") for e in model.efforts]])
            if k is None:
                return
            effort = model.efforts[k - 1] if k else None
        self.use(backend, model.id, effort)

    def status(self) -> None:
        o, past = self.film_options, settings.read("accuracy.json", [])
        rows = [("film", self.film.name if self.film else "none open"), ("agent", f"{llm.BACKENDS[self.agent.backend]} · {self.agent.model or 'default'} · {self.agent.effort or 'auto effort'}"),
                ("next film", f"{o['format']}, {self.seconds()}s, {o['aspect']}, {o['look']}, {o['pace']}"), ("connectors", ", ".join(self.connectors) or "none")]
        for key, label in (("five_hour", "5-hour limit"), ("seven_day", "weekly limit")):
            w = self.screen.limits.get(key)
            if w and w.get("utilization") is not None:
                rows.append((label, f"{100 * w['utilization']:.0f}% used, resets {time.strftime('%a %H:%M', time.localtime(w['resetsAt']))}"))
        if past:
            last = past[-5:]
            rows.append(("clock", f"last {len(last)} runs: percent off by {sum(x['percent_error'] for x in last) / len(last):.0f} points, time left by {sum(x['time_error'] for x in last) / len(last):.0f}% on average"))
        self.screen.say("\n".join(f"  {DIM}{a:13}{OFF} {b}" for a, b in rows))

    def hear(self, text: str, ask) -> bool:
        """One line from the user. Returns False to leave."""
        text = text.strip()
        if not text:
            return True
        if text.startswith("/"):
            return self.command(text, ask)
        if text.startswith("#"):
            try:
                self.screen.log(f"for every film: {harness.remember(text.lstrip('# '))}")
            except ValueError as e:
                self.screen.log(e)
            return True
        if self.film or any(label == "making" for label, _ in list(self.jobs.queue)) or self.busy == "making":
            self.jobs.put(("working", lambda: self.talk(text)))
        else:
            self.jobs.put(("making", lambda: self.make(text)))
        if self.busy:
            self.screen.log("queued")
        return True


def main() -> int:
    try:
        from prompt_toolkit import PromptSession
        from prompt_toolkit.application import Application
        from prompt_toolkit.completion import Completer, Completion
        from prompt_toolkit.formatted_text import ANSI
        from prompt_toolkit.history import FileHistory
        from prompt_toolkit.key_binding import KeyBindings
        from prompt_toolkit.layout import HSplit, Layout, Window
        from prompt_toolkit.layout.controls import FormattedTextControl
        from prompt_toolkit.patch_stdout import patch_stdout
        from prompt_toolkit.styles import Style
    except ImportError:
        raise SystemExit("the studio needs prompt_toolkit: pip install -r requirements.txt") from None
    try:
        studio = Studio()
    except AgentError as e:
        raise SystemExit(str(e)) from None

    class Commands(Completer):
        def get_completions(self, document, _):
            text = document.text_before_cursor
            if text.startswith("/") and " " not in text:
                for c, about in [*COMMANDS.items(), *((c, a) for c, (a, _) in harness.commands().items())]:
                    if c.startswith(text[1:]):
                        yield Completion("/" + c, start_position=-len(text), display_meta=about)

    def ask(title: str, rows: list[tuple[str, str]]) -> int | None:
        """A list to move through with the arrow keys, or filter by typing."""
        at, typed, keys = [0], [""], KeyBindings()

        def shown():
            # A match in the name comes before a match in the description.
            want = typed[0].lower()
            found = [i for i, (a, b) in enumerate(rows) if want in f"{a} {b}".lower()]
            return sorted(found, key=lambda i: want not in rows[i][0].lower())

        @keys.add("up")
        def _(e): at[0] = max(0, at[0] - 1)

        @keys.add("down")
        def _(e): at[0] = min(max(0, len(shown()) - 1), at[0] + 1)

        @keys.add("enter")
        def _(e):
            found = shown()
            if found:
                e.app.exit(result=found[min(at[0], len(found) - 1)])

        @keys.add("escape", eager=True)
        @keys.add("c-c")
        def _(e): e.app.exit(result=None)

        @keys.add("backspace")
        def _(e): typed[0], at[0] = typed[0][:-1], 0

        @keys.add("<any>")
        def _(e):
            if e.data.isprintable():
                typed[0], at[0] = typed[0] + e.data, 0

        def draw():
            found, room, wide = shown(), max(4, shutil.get_terminal_size().lines - 8), shutil.get_terminal_size().columns
            first = max(0, min(at[0] - room // 2, len(found) - room))
            out = [f"{BOLD}{title}{OFF}  {DIM}{typed[0] or 'type to filter'} · {len(found)} · Enter to choose, Esc to leave{OFF}"]
            for n, i in enumerate(found[first:first + room], first):
                a, b = rows[i]
                out.append(f"{GOLD}❯ {a}{OFF}  {DIM}{b}"[:wide + 20] + OFF if n == at[0] else f"  {a}  {DIM}{b}"[:wide + 8] + OFF)
            return ANSI("\n".join(out))

        return Application(layout=Layout(HSplit([Window(FormattedTextControl(draw, focusable=True, show_cursor=False))])), key_bindings=keys, full_screen=False, erase_when_done=True).run()

    settings.HOME.mkdir(parents=True, exist_ok=True)
    prompt = PromptSession(history=FileHistory(str(settings.HOME / "history")), completer=Commands(), complete_while_typing=True, bottom_toolbar=lambda: studio.toolbar(), refresh_interval=0.5,
                           style=Style.from_dict({"bottom-toolbar": "noreverse #a8a8b3", "prompt": "#ffd66b bold"}))
    threading.Thread(target=studio.worker, daemon=True).start()
    print(f"\n  {GOLD}{BOLD}Flick{OFF}  tell me an idea and I will make the film. /model to choose the brain, /help for the rest.\n")
    with patch_stdout(raw=True):
        while True:
            try:
                if not studio.hear(prompt.prompt([("class:prompt", "❯ ")]), ask):
                    break
            except KeyboardInterrupt:
                if studio.busy:
                    studio.stop()
                else:
                    print(f"{DIM}/quit or Ctrl-D to leave{OFF}")
            except EOFError:
                break
            except (AgentError, OSError, subprocess.SubprocessError) as e:
                studio.screen.say(f"{RED}{e}{OFF}")
    studio.drop_session()
    return 0
