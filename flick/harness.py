"""Flick's hands: what the agent can do between two sentences, and nothing else.

A coding agent reads files, runs commands and looks at the result until the work is right. This is that loop for films:
the agent looks at frames, searches the shelf of models, checks the plan, reads up on a craft, writes its steps down and
remembers what its owner likes. It works the same with every backend, because a call is a block of text in a reply and
its result is the next message. There is no tool here that touches a file, a program or the internet.
"""

from __future__ import annotations

import json
import re
import time
from pathlib import Path

from flick import assets, produce, screenplay, staging
from flick.llm import ROOT, Event, parse_json

HERE = Path(__file__).resolve().parent
MEMORY = ROOT / "FLICK.md"
TURNS = 14   # replies to one request before the agent has to finish
PICTURES = 12  # frames in one look
CALL = re.compile(r"```use\s*\n(.*?)(?:```|\Z)", re.S)
CRAFT = {
    "camera": (HERE / "guides/shots.md", "sizes, angles and moves, and when to cut"), "worlds": (HERE / "guides/worlds.md", "sets, landmarks, crowds, ready-made models"),
    "pictures": (HERE / "guides/pictures.md", "what every picture of a story has to show"), "script": (HERE / "guides/lively.md", "lines that are not bland"),
    "films": (HERE / "guides/better-films.md", "what films that people finish have in common"), "directing": (ROOT / "skills/shot-director/SKILL.md", "shots for a feeling, screen direction, rhythm"),
    "motion": (ROOT / "skills/animation-principles/SKILL.md", "weight, timing, anticipation"), "color": (ROOT / "skills/color-motion/SKILL.md", "colour for a feeling"), "sound": (ROOT / "skills/sound-design/SKILL.md", "what a scene sounds like"),
}
TOOLS = """You have tools. To use one, end your reply with a block like this; its result is the next message, and you can go on from there. Several calls go in one list:

```use
[{"tool": "look", "at": ["s03", "l05", 12.5]}, {"tool": "find", "words": "cosy kitchen"}]
```

- look: see frames of the film as it is now. "at": shot ids, line ids, seconds, or ["all"] for one frame of every shot. Look before you say what is in a picture, and before you change one.
- find: search more than a thousand ready-made models by what they are. "words": a few words.
- check: everything the film's own checks have to say about it.
- learn: read up on a craft before a big change. "about": %s.
- steps: when they want several things, write down what you will do and tick it off as you go; they see the list. "list": [{"do": "...", "done": false}].
- remember: only when they tell you what they always or never want, in any film. "note": one short sentence.

Work like this: look first, change, then look at what came of it, and mend what is not right before you answer. Do not say that something is better unless you have seen it. Do not ask for what you can find out."""


def tools() -> str:
    return TOOLS % ", ".join(f'"{k}" ({about})' for k, (_, about) in CRAFT.items())


def calls(reply: str) -> list[dict]:
    """The tools a reply asks for. A block that cannot be read is a call too, so that the agent hears about it."""
    out = []
    for body in CALL.findall(reply):
        try:
            asked = parse_json(body)
        except ValueError as e:
            asked = {"tool": "", "wrong": f"that block is not valid JSON ({e})"}
        out += [c if isinstance(c, dict) else {"tool": str(c)} for c in (asked if isinstance(asked, list) else [asked])]
    return out[:8]


def moments(film: Path, at) -> tuple[list[float], list[str]]:
    """Seconds of the film for shot ids, line ids and numbers, and the names that mean nothing in it."""
    clock, times, strange = produce.timeline_of(film), [], []
    known = {x["id"]: (x["start"] + x["end"]) / 2 for x in [*clock["shots"], *clock["lines"]]}
    end = max((s["end"] for s in clock["shots"]), default=0)
    for x in at if isinstance(at, list) else [at]:
        if x in ("all", None):
            times += [known[s["id"]] for s in clock["shots"]]
        elif x in known:
            times.append(known[x])
        else:
            try:
                times.append(min(max(float(str(x).removesuffix("s")), 0), max(end - 0.05, 0)))
            except ValueError:
                strange.append(str(x)[:40])
    times = sorted({round(t, 2) for t in times})
    if len(times) > 24:
        times = [times[round(i * (len(times) - 1) / 23)] for i in range(24)]
    return times, strange


def frames(film: Path, times: list[float]) -> tuple[Path, str]:
    """One page of stills, and which frame is which."""
    produce.stills(film, times, "seen")
    shots = produce.timeline_of(film)["shots"]
    names = [next((s["id"] for s in shots if s["start"] <= t < s["end"]), "") for t in times]
    page = produce.sheet(film / "build" / "seen", film / "build" / "seen.jpg", min(4, len(times)), 480 if len(times) <= 6 else 340)
    return page, ", ".join(f"{n} at {t:.1f}s" for n, t in zip(names, times))


def touched(film: Path, change: dict) -> list[str]:
    """The shots in which a change can be seen; none when only words changed."""
    from flick import director
    plan, ids = director.plan_of(film), [s["id"] for s in director.play_of(film)["shots"]]
    if change.get("screenplay") or change.get("code") or change.get("edits") or change.get("accent"):
        return ids if len(ids) <= 6 else [ids[round(i * (len(ids) - 1) / 5)] for i in range(6)]
    seen, current, where = [], None, {}
    for sid in ids:
        shot = (plan.get("shots") or {}).get(sid) or {}
        current = shot.get("set") or current
        where[sid] = {current, *(shot.get("actors") or {})}
    for sid in change.get("shots") or {}:
        if sid in ids:
            seen.append(sid)
    for name in [*(change.get("sets") or {}), *(change.get("cast") or {})]:
        seen += [sid for sid in ids if name in where[sid]][:2]
    return sorted(set(seen), key=ids.index)[:PICTURES]


def check(film: Path) -> str:
    from flick import director
    play, plan = director.play_of(film), director.plan_of(film)
    notes = [*screenplay.validate(play), *(staging.validate(plan, play) or staging.lint(plan, play) if plan else [])]
    return "\n".join(str(n) for n in notes)[:6000] or "nothing to complain about"


def use(call: dict, film: Path, tell=lambda *_: None) -> tuple[str, list[Path]]:
    """Does one call. Returns what the agent is told, and what it is shown. A call that fails says why; it never ends the turn."""
    name = str(call.get("tool") or "")
    try:
        if name == "look":
            times, strange = moments(film, call.get("at", ["all"]))
            if not times:
                return f"look: no shot, line or second called {', '.join(strange) or 'that'}", []
            tell(f"Look at {len(times)} frame{'s' * (len(times) > 1)}", ", ".join(map(str, call.get("at") or ["all"]))[:80])
            page, legend = frames(film, times)
            return f"look: the picture shows, in reading order, {legend}" + (f". There is no {', '.join(strange)}" if strange else ""), [page]
        if name == "find":
            words = str(call.get("words") or "")[:200]
            found = assets.find(words, 30)
            tell(f"Search the models for {words}", f"{len(found)} found")
            return f"find {words!r} (name, height in metres, parts that move):\n" + (assets.described(found) or "nothing like that; build it from parts"), []
        if name == "check":
            tell("Check the film")
            return "check:\n" + check(film), []
        if name == "learn":
            about = str(call.get("about") or "")
            if about not in CRAFT:
                return f"learn: there is nothing about '{about[:40]}'; there is: {', '.join(CRAFT)}", []
            tell(f"Read up on {about}")
            text = CRAFT[about][0].read_text(encoding="utf-8")
            for key, words in staging.WORDS.items():
                text = text.replace("{%s}" % key, " ".join(words))
            return f"learn {about}:\n{text[:16000]}", []
        if name == "steps":
            rows = [(str(x.get("do", ""))[:120], bool(x.get("done"))) for x in call.get("list") or [] if isinstance(x, dict) and x.get("do")][:12]
            tell("Steps", "\n".join(f"{'☑' if done else '☐'} {do}" for do, done in rows))
            return "steps: they see your list" if rows else "steps: the list is empty", []
        if name == "remember":
            note = remember(str(call.get("note") or ""))
            tell("Remember", note)
            return f"remembered for every film: {note}", []
        return call.get("wrong") or f"there is no tool '{name[:40]}'; there are: look, find, check, learn, steps, remember", []
    except (ValueError, TypeError, KeyError, AttributeError, OSError, produce.RenderError) as e:
        return f"{name}: that did not work: {str(e)[-600:] or type(e).__name__}", []


# ---------------------------------------------------------------- what the owner likes

def memory() -> str:
    """FLICK.md: what the owner wants in every film. They can edit it like any other text."""
    try:
        return MEMORY.read_text(encoding="utf-8").strip()[:6000]
    except OSError:
        return ""


def remember(note: str) -> str:
    note = " ".join(note.split())[:300]
    if not note:
        raise ValueError("there is nothing to remember")
    old = memory()
    if note.lower() not in old.lower():
        MEMORY.write_text((old or "# What I want in every film\n\nFlick reads this before it writes, directs or changes anything. Change it as you like.\n") + f"\n- {note}\n", encoding="utf-8")
    return note


def wishes() -> str:
    """The same, as a part of a prompt."""
    text = memory()
    return f"\n\n# What the owner wants in every film\n{text}\nWhat they ask for now comes before this.\n" if text else ""


# ---------------------------------------------------------------- commands of one's own

def commands() -> dict[str, tuple[str, str]]:
    """Saved requests: `commands/<name>.md`, the owner's before Flick's. The first line says what it is for."""
    out = {}
    for folder in (HERE / "commands", ROOT / "commands"):
        for p in sorted(folder.glob("*.md")):
            if not re.fullmatch(r"[a-z][a-z0-9-]{0,30}", p.stem):
                continue
            head, _, body = p.read_text(encoding="utf-8").partition("\n")
            out[p.stem] = (head.lstrip("# ").strip()[:90], body.strip())
    return out


def spoken(text: str) -> tuple[str, bool]:
    """What somebody typed, as a request: a saved command written out, and whether they only want a plan."""
    if not text.startswith("/"):
        return text, False
    name, _, rest = text[1:].partition(" ")
    if name == "plan":
        return rest.strip() or "What would you do to make this film better?", True
    if name in (saved := commands()):
        body = saved[name][1]
        return (body.replace("$ARGUMENTS", rest.strip()) if "$ARGUMENTS" in body else f"{body}\n\n{rest}".strip()), False
    raise ValueError(f"there is no command /{name}")


# ---------------------------------------------------------------- earlier versions

def versions(film: Path) -> list[dict]:
    """What the film was before each change, newest first."""
    out = []
    for p in sorted((film / "build" / "history").glob("*.json"), reverse=True):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
        except ValueError:
            continue
        at = p.stat().st_mtime
        out.append({"id": p.stem, "at": at, "when": time.strftime("%a %H:%M", time.localtime(at)), "before": str(data.get("request") or "")[:120] if "files" in data else ""})
    return out


def event(s):
    """How a call shows up beside the agent's own events."""
    def tell(text: str, detail: str = "") -> None:
        agent = getattr(s, "agent", None)
        if agent:
            agent.on_event(Event("tool", text, {"name": "flick", "input": {}, "detail": detail}))
    return tell
