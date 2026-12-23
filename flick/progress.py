"""How far along the film is, and when it will be done.

56% means 56% of the total time has passed, not 56% of the steps. The time left
is the longest chain of work still to do, because voices and staging run side by
side. Countable work (lines, frames, stills) is timed as it happens. Work done
by a model cannot be counted, so it is judged by how long the same model has
taken over the same job on this machine, and by how much it has written so far.
Every run is recorded, and every run checks its own predictions.
"""

from __future__ import annotations

import json
import statistics
import sys
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path

from flick import settings

KEEP = 12
EFFORT = {"minimal": 0.6, "low": 0.7, "default": 1.0, "medium": 1.0, "high": 1.5, "xhigh": 2.2, "max": 3.2}
# Seconds per unit before this machine has any history. Measured on a Ryzen 7 4800H with an RTX 3050.
GUESS = {"write": 9.0, "write-facts": 14.0, "edit": 6.0, "voices": 5.5, "mix": 0.4, "block": 11.0, "stills": 0.45, "look": 5.5, "render": 0.16, "draft": 0.06, "line": 30.0, "critic": 4.0}


@dataclass
class Step:
    name: str                 # unique in the plan, such as "look2"
    label: str                # what the user reads
    kind: str                 # what history is filed under, such as "look"
    units: float = 1.0        # lines, frames, or the square root of seconds for thinking
    after: tuple[str, ...] = ()
    who: str = ""             # agent signature, when a model does it
    began: float | None = None
    ended: float | None = None
    done: float = 0.0
    total: float = 0.0
    history: list[float] = field(default_factory=list)

    @property
    def key(self) -> str:
        return f"{self.kind}|{self.who}" if self.who else self.kind


class Progress:
    def __init__(self, steps: list[Step], show=None, clock=time.monotonic, store: bool = True):
        self.clock, self.show, self.store = clock, show, store
        self.lock = threading.RLock()
        self.past = settings.read("timings.json", {})
        self.steps: dict[str, Step] = {}
        for s in steps:
            self.add(s)
        self.zero = clock()
        self.best = 0.0
        self.trail: list[tuple[float, float, float]] = []
        self.over = False
        self.finished_at: float | None = None

    def add(self, step: Step) -> None:
        step.history = [r * step.units for r in self.past.get(step.key, [])]
        self.steps[step.name] = step

    # ---------------------------------------------------------- events

    def start(self, name: str, total: float = 0, units: float | None = None) -> None:
        with self.lock:
            s = self.steps[name]
            if units is not None and units != s.units:
                s.units = units
                s.history = [r * units for r in self.past.get(s.key, [])]
            s.began, s.total = self.clock(), total
        self.refresh()

    def tick(self, name: str, done: float, total: float | None = None) -> None:
        with self.lock:
            s = self.steps[name]
            if s.total and s.done > s.total * 0.5 and done <= s.total * 0.02:  # it is being done all over again: say so, instead of standing at 99%
                s.began, s.done, self.best = self.clock(), 0.0, 0.0
            s.done = max(s.done, done)
            s.total = total or s.total
        self.refresh()

    def finish(self, name: str) -> None:
        with self.lock:
            s = self.steps[name]
            if s.ended is not None:
                return
            s.began = s.began if s.began is not None else self.clock()
            s.ended = self.clock()
            spent = s.ended - s.began
            if self.store and spent > 0.2 and s.units:
                now = settings.read("timings.json", {})
                now[s.key] = [*now.get(s.key, []), round(spent / s.units, 4)][-KEEP:]
                settings.write("timings.json", now)
                self.past = now
                # A later step of the same kind learns from this one straight away.
                for other in self.steps.values():
                    if other.began is None and other.key == s.key:
                        other.history = [r * other.units for r in now[s.key]]
        self.refresh()

    def skip(self, name: str) -> None:
        """This step turned out not to be needed."""
        with self.lock:
            self.steps.pop(name, None)
        self.refresh()

    # ---------------------------------------------------------- prediction

    def expected(self, s: Step) -> float:
        if s.history:
            return statistics.median(s.history[-7:])
        # The same job done by another model is a better guide than no history at all.
        same = [r for k, rates in self.past.items() if s.who and k.startswith(s.kind + "|") and k.split("/")[0] == s.key.split("/")[0] for r in rates]
        if same:
            return statistics.median(same) * s.units * (EFFORT.get(s.who.split("/")[-1], 1) / 0.85)
        return GUESS.get(s.kind, 5.0) * s.units * (EFFORT.get(s.who.split("/")[-1], 1) if s.who else 1)

    def left(self, s: Step) -> float:
        if s.ended is not None:
            return 0.0
        whole = self.expected(s)
        if s.began is None:
            return whole
        spent = self.clock() - s.began
        if s.total and s.done and not s.who:
            share = min(1.0, s.done / s.total)
            measured = spent * (1 - share) / share
            trust = min(1.0, share * 3)  # the first items say little, a third of them say almost everything
            return trust * measured + (1 - trust) * max(0.0, whole - spent)
        # Past runs that were already over by now tell us nothing about this one.
        longer = [h for h in s.history if h > spent]
        guess = statistics.median(longer) - spent if longer else max(whole - spent, spent * 0.15, 2.0)
        if s.total and s.done:
            share = min(0.97, s.done / s.total)
            return 0.5 * guess + 0.5 * spent * (1 - share) / share
        return guess

    def remaining(self) -> float:
        """The longest chain of unfinished work."""
        with self.lock:
            memo: dict[str, float] = {}

            def until_done(name: str) -> float:
                if name not in self.steps:
                    return 0.0
                if name not in memo:
                    s = self.steps[name]
                    memo[name] = 0.0 if s.ended is not None else self.left(s) + (max((until_done(a) for a in s.after), default=0.0) if s.began is None else 0.0)
                return memo[name]

            return max((until_done(n) for n in self.steps), default=0.0)

    def state(self) -> dict:
        with self.lock:
            spent = (self.finished_at or self.clock()) - self.zero
            left = 0.0 if self.over else self.remaining()
            share = 1.0 if self.over else min(0.99, spent / (spent + left) if spent + left > 0 else 0.0)
            # Never run backwards: hold still until reality catches up with an early estimate.
            self.best = max(self.best, share)
            active = [s for s in self.steps.values() if s.began is not None and s.ended is None]
            return {"percent": 100 * self.best, "left": left, "spent": spent, "active": [self.describe(s) for s in active], "over": self.over, "steps": [self.row(s) for s in self.steps.values()]}

    def row(self, s: Step) -> dict:
        now = "done" if s.ended is not None else "next" if s.began is None else "now"
        return {"name": s.name, "label": s.label, "kind": s.kind, "state": now, "done": int(s.done), "total": 0 if s.who else int(s.total), "spent": round((s.ended if s.ended is not None else self.clock()) - s.began, 1) if s.began is not None else 0}

    @staticmethod
    def describe(s: Step) -> str:
        return f"{s.label} {int(s.done)}/{int(s.total)}" if s.total and not s.who else s.label

    def refresh(self) -> None:
        now = self.state()
        with self.lock:
            if not self.trail or now["spent"] - self.trail[-1][0] >= 1:
                self.trail.append((now["spent"], now["left"], now["percent"]))
        if self.show:
            self.show(now)

    # ---------------------------------------------------------- the end

    def complete(self, folder: Path | None = None) -> dict:
        """Close the run and say how good its predictions were."""
        with self.lock:
            self.over, self.finished_at = True, self.clock()
        self.refresh()
        result = self.accuracy()
        if folder:
            (folder / "progress.json").write_text(json.dumps({**result, "steps": {s.name: round((s.ended or 0) - (s.began or 0), 2) for s in self.steps.values() if s.ended}, "trail": [[round(x, 1) for x in p] for p in self.trail]}, indent=1), encoding="utf-8")
        if self.store:
            settings.write("accuracy.json", [*settings.read("accuracy.json", []), {k: result[k] for k in ("total", "percent_error", "time_error")}][-50:])
        return result

    def accuracy(self) -> dict:
        """Average error over the run: percent points, and time left as a share of the whole."""
        total = (self.finished_at or self.clock()) - self.zero
        points = [(at, left, pct) for at, left, pct in self.trail if at < total]
        if not points or total <= 0:
            return {"total": round(total, 1), "percent_error": 0.0, "time_error": 0.0}
        return {"total": round(total, 1),
                "percent_error": round(statistics.mean(abs(pct - 100 * at / total) for at, _, pct in points), 1),
                "time_error": round(100 * statistics.mean(abs(left - (total - at)) for at, left, _ in points) / total, 1)}


def clock_text(seconds: float) -> str:
    """Rounded the way people say it: precise at the end, not before."""
    s = max(0, round(seconds))
    if s >= 60:
        s = 5 * round(s / 5)
        return f"{s // 60}m {s % 60:02d}s"
    return f"{s}s"


def bar(state: dict, width: int = 24) -> str:
    full = round(width * state["percent"] / 100)
    if state["over"]:
        return f"{'█' * width} 100%  done in {clock_text(state['spent'])}"
    return f"{'█' * full}{'░' * (width - full)} {state['percent']:3.0f}%  {clock_text(state['left'])} left  {' + '.join(state['active'])}"


class Line:
    """One live line at the bottom of a terminal; plain lines when output is a file."""

    def __init__(self, out=sys.stderr):
        self.out, self.live = out, out.isatty()
        self.state: dict | None = None
        self.said = -10.0
        self.lock = threading.RLock()

    def __call__(self, state: dict) -> None:
        with self.lock:
            self.state = state
            if self.live:
                import shutil
                self.out.write("\r\x1b[2K" + bar(state)[: shutil.get_terminal_size().columns - 1])
                self.out.flush()
            elif state["percent"] - self.said >= 10 or (state["over"] and self.said < 100):
                self.said = 100 if state["over"] else state["percent"]
                print("  " + bar(state), file=self.out, flush=True)

    def log(self, text: str) -> None:
        """Print above the live line."""
        with self.lock:
            if self.live:
                self.out.write("\r\x1b[2K")
                self.out.flush()
            print(text, flush=True)
            if self.live and self.state:
                self(self.state)

    def close(self) -> None:
        if self.live:
            self.out.write("\n")
            self.out.flush()


class Heartbeat:
    """Keeps the clock moving while a long step says nothing."""

    def __init__(self, progress: Progress, every: float = 1.0):
        self.progress, self.every, self.stop = progress, every, threading.Event()

    def __enter__(self):
        def beat():
            while not self.stop.wait(self.every):
                self.progress.refresh()
        threading.Thread(target=beat, daemon=True).start()
        return self

    def __exit__(self, *_):
        self.stop.set()
