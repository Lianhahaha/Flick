"""The studio as the browser sees it: films, one piece of work at a time, and everything said about it.

The terminal studio prints what happens; this one keeps it as plain data. `live` always holds the whole picture of
the work under way, so a page that opens late, or loses its connection, is right again after one message.
"""

from __future__ import annotations

import base64
import json
import re
import shutil
import subprocess
import threading
import time
from pathlib import Path

from flick import cast, director, formats, harness, llm, produce, screenplay, settings, study, tale, voice
from flick.llm import ROOT, Agent, AgentError, Event, Interrupted
from flick.progress import Heartbeat, Progress, Step

FILMS = ROOT / "films"
LOOKS = {"toy3d": ("Toy world", "toy figures, big cartoon faces"), "storybook3d": ("Soft 3D", "rounded shapes, warm light"), "cel2d": ("Flat cartoon", "bold colour, ink lines")}
PACES = {"fast": ("Quick", "one look, then done"), "balanced": ("Careful", "an editor reads it, two looks"), "best": ("Best", "four looks and every take; much slower")}
ASPECTS = {"9:16": "Phone", "16:9": "Screen", "1:1": "Square"}
PREFS = {"backdrop": "moss", "pip": True, "motion": True, "sound": True, "notify": False, "after_change": "draft"}
CLOSE = ("close", "face", "medium")  # how well a face can be recognised, best first
BACKDROPS = ("moss", "blueberry", "plum", "midnight", "daylight")
WHAT = {"screenplay.json": "the script", "staging.json": "the staging", "scene.js": "the set"}


class Refused(ValueError):
    """Something the user asked for that cannot be done. The message is for them."""


def friendly(e: Event) -> tuple[str, str]:
    """What a tool call means for the film, and the plain fact of it."""
    if e.data.get("name") == "flick":
        return e.text, str(e.data.get("detail") or "")
    given, name = e.data.get("input") or {}, str(e.data.get("name") or "").lower()
    path = Path(str(given.get("file_path") or given.get("filePath") or given.get("path") or ""))
    what = WHAT.get(path.name, "the set" if path.suffix == ".js" else "")
    if name in ("edit", "write", "multiedit", "patch", "apply_patch"):
        return f"Changing {what or 'the film'}", e.text
    if name == "websearch":
        return "Looking up " + (f"“{given['query']}”" if given.get("query") else "the facts"), e.text
    if name == "read":
        return ("Looking at the frames" if path.suffix in (".jpg", ".png") else f"Reading {what}" if what and path.parent.name != "library" else "Reading how the stage works"), e.text
    if name in ("grep", "glob"):
        return "Searching the stage's library", e.text
    if name in ("execute", "bash", "shell"):
        return "Trying something out", e.text
    return e.text[:1].upper() + e.text[1:], ""


def written(text: str) -> dict:
    """The parts of a half-written screenplay that can already be read."""
    def all_of(key: str) -> list[tuple[int, str]]:
        return [(m.start(), json.loads(m[1], strict=False)) for m in re.finditer(r'"%s"\s*:\s*("(?:[^"\\]|\\.)*")' % key, text)]
    names = dict(re.findall(r'"(\w+)"\s*:\s*\{\s*"name"\s*:\s*"([^"\\]+)"', text))
    title, log, who = all_of("title"), all_of("logline"), all_of("speaker")
    said = [{"text": screenplay.spoken(words), "who": names.get(w := next((w for at, w in reversed(who) if at < where), ""), w.title())} for where, words in all_of("text")] if '"shots"' in text else []
    return {"title": title[0][1] if title else "", "logline": log[0][1] if log else "", "lines": said[-60:]}


def plainly(e: Exception, kind: str = "make") -> tuple[str, str, str]:
    """What went wrong for a person, the original words, and which way out to offer: accounts, model, resume, redraw or none."""
    again = {"make": "resume", "render": "redraw"}.get(kind, "")
    raw = str(e).strip()[:900] or type(e).__name__
    if isinstance(e, Refused):
        return raw, "", ""
    if isinstance(e, (produce.RenderError, screenplay.ScreenplayError)):  # written for the director
        if kind == "render":
            return "The video could not be drawn. The film itself is safe.", raw, again
        return "A shot would not play, and the director could not mend it." + (" Carry on to let it try again, perhaps with a stronger model." if kind == "make" else ""), raw, again
    if isinstance(e, AgentError):
        if re.search(r"log ?in\b|api key|unauthori[sz]ed|\b401\b|authenticat|credential|signed? in", raw, re.I):
            return "The agent is not signed in, or its key is not accepted.", raw, "accounts"
        if re.search(r"limit|quota|\b429\b|credit|billing|overloaded|\b529\b", raw, re.I):
            return "The agent has reached a limit, or is too busy. Wait a little, or choose another model.", raw, "model"
        if re.search(r"network|connect|ENOTFOUND|ECONN|timed? ?out|did not finish within", raw, re.I):
            return "The agent could not be reached. Check your connection, then try again.", raw, again
        return "The agent stopped before it was done.", raw, again
    return "Something in Flick went wrong.", raw, again


class Room:
    def __init__(self, tell=lambda kind: None):
        self.tell = tell                     # called with "state", "live" or "film" when that has changed
        self.lock = threading.RLock()
        self.ready = threading.Condition(self.lock)
        kept = settings.load()
        self.booth = threading.Lock()
        self.options = {"format": formats.DEFAULT, "aspect": "9:16", "look": "toy3d", "pace": "balanced", "seconds": None, "approve": False, "voice": None, **kept.get("film", {})}
        if self.options["look"] not in LOOKS:  # a look that is gone
            self.options["look"] = "toy3d"
        self.connectors: list[str] = kept.get("connectors", [])
        self.prefs = {**PREFS, **{k: v for k, v in kept.get("web", {}).items() if k in PREFS}}
        self.limits: dict = settings.read("limits.json", {})
        self.catalogue: dict[str, list[llm.Model]] = {}
        self.queue: list[dict] = []
        self.live: dict | None = None
        self.pitched: dict | None = None     # the stories waiting for a choice
        self.studied: dict | None = kept.get("study")  # the video whose pace new films take
        self.last: dict | None = None        # how the previous piece of work ended
        self.count = int(time.time() * 1000)
        self.agent: Agent | None = None      # the one at work
        self.session: llm.Session | None = None
        self.session_film = ""
        self.renew = False                   # the model was changed; start a new conversation next time
        self.heard = ""
        self.owed: set[str] = set()          # films changed since their last video
        self.over = False

    # ---------------------------------------------------------- films

    def names(self) -> list[str]:
        return [p.parent.name for p in FILMS.glob("*/screenplay.json")]

    def folder(self, name) -> Path:
        if not isinstance(name, str) or name not in self.names():
            raise Refused("that film is not here any more")
        return FILMS / name

    def video(self, film: Path) -> Path | None:
        found = sorted((p for p in (film / "build").glob("*.mp4") if not p.name.startswith(".")), key=lambda p: p.stat().st_mtime)
        return found[-1] if found else next(iter(film.glob("*.mp4")), None)

    def unfilmed(self, film: Path) -> bool:
        """There is a script, and nothing else yet."""
        return not (film / "scene.js").exists() and not self.video(film)

    def stale(self, film: Path, video: Path | None) -> bool:
        """The film was changed after this video was made."""
        if not video or video.parent == film:
            return False
        return max(p.stat().st_mtime for p in [film / "screenplay.json", *film.glob("staging.json"), *film.glob("*.js")]) > video.stat().st_mtime + 1

    def brief_of(self, film: Path) -> dict:
        try:
            return json.loads((film / "build" / "idea.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}

    def card(self, name: str) -> dict | None:
        film = FILMS / name
        try:
            play = json.loads((film / "screenplay.json").read_text(encoding="utf-8"))
            video = self.video(film)
            clock = film / "build" / "timeline.json"
            seconds = json.loads(clock.read_text(encoding="utf-8"))["duration"] if clock.exists() else None
            kind = play.get("format") or self.brief_of(film).get("options", {}).get("format") or formats.DEFAULT
            made = (video or film / "screenplay.json").stat().st_mtime
            return {"name": name, "title": play.get("title", name), "logline": play.get("logline", ""), "aspect": play.get("aspect", "9:16"), "seconds": seconds, "video": self.stamp(video), "pictured": bool(video or next((film / "build" / "look").glob("*.jpg"), None)), "made": made,
                    "touched": max(made, (film / "screenplay.json").stat().st_mtime), "format": formats.FORMATS[kind].label if kind in formats.FORMATS else kind, "draft": bool(video and video.name == "draft.mp4")}
        except (OSError, ValueError, KeyError):
            return None

    @staticmethod
    def stamp(path: Path | None) -> int:
        return path.stat().st_mtime_ns // 1_000_000 if path else 0

    def films(self) -> list[dict]:
        return sorted((c for c in map(self.card, self.names()) if c), key=lambda c: -c["touched"])

    def cast(self) -> list[dict]:
        """Everybody who has had a close-up in a finished film, newest film first: they can come back in another one."""
        out, seen = [], set()
        for card in self.films():
            if not card["video"]:
                continue
            film = FILMS / card["name"]
            try:
                play, plan, clock = (json.loads((film / p).read_text(encoding="utf-8")) for p in ("screenplay.json", "staging.json", "build/timeline.json"))
                at = {s["id"]: s for s in clock["shots"]}
                shots = plan["shots"].items() if isinstance(plan["shots"], dict) else zip([s["id"] for s in play["shots"]], plan["shots"])
                close: dict[str, tuple] = {}
                for id_, shot in shots:
                    camera = shot.get("camera") if isinstance(shot, dict) else None
                    camera = camera[0] if isinstance(camera, list) and camera else camera
                    if id_ in at and isinstance(camera, dict) and isinstance(camera.get("on"), str) and camera.get("size") in CLOSE and not camera.get("behind") and abs(camera.get("angle") or 0) <= 50:
                        found = (CLOSE.index(camera["size"]) + abs(camera.get("angle") or 0) / 40, at[id_]["start"] + 0.4 * (at[id_]["end"] - at[id_]["start"]))
                        close[camera["on"]] = min(found, close.get(camera["on"], found))
                for id_, c in play["characters"].items():
                    name = c.get("name") or id_
                    if id_ in close and name.lower() not in seen:
                        seen.add(name.lower())
                        out.append({"name": name, "role": " ".join(str(c.get("role") or "").split()), "film": card["name"], "title": card["title"], "video": card["video"], "at": round(close[id_][1], 2), "teller": bool(c.get("narrator"))})
            except (OSError, ValueError, KeyError, TypeError, AttributeError):
                continue
        return out[:24]

    def captions(self, name: str) -> str:
        """The words as an .srt file, a few at a time, for the places that take one."""
        def stamp(t: float) -> str:
            ms = round(t * 1000)
            return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
        rows = []
        for line in produce.timeline_of(self.folder(name))["lines"]:
            words = line.get("words") or [{"w": line.get("text", ""), "start": 0, "end": line["end"] - line["start"]}]
            for i in range(0, len(words), 7):
                part = words[i:i + 7]
                rows.append((line["start"] + part[0]["start"], line["start"] + part[-1]["end"], " ".join(w["w"] for w in part)))
        return "".join(f"{n}\n{stamp(a)} --> {stamp(max(b, a + .2))}\n{text}\n\n" for n, (a, b, text) in enumerate(rows, 1))

    def cover(self, name: str, at: float) -> Path:
        """One frame at full size, to put on the front."""
        video = self.video(self.folder(name))
        if not video:
            raise Refused("there is no video to take a cover from yet")
        out = settings.HOME / "thumbs" / name / f"{video.stem}-{self.stamp(video)}-cover.jpg"
        out.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{at:.2f}", "-i", str(video), "-frames:v", "1", "-q:v", "2", str(out)], capture_output=True, timeout=30, check=False)
        if not out.exists():
            raise Refused("there is no picture at that moment")
        return out

    def film(self, name: str) -> dict:
        film = self.folder(name)
        play = json.loads((film / "screenplay.json").read_text(encoding="utf-8"))
        video, clock = self.video(film), produce.timeline_of(film)
        times, at = {x["id"]: x for x in clock["lines"]}, {s["id"]: s for s in clock["shots"]}
        shots = [{"id": s["id"], "start": at[s["id"]]["start"], "end": at[s["id"]]["end"], "action": s.get("action", ""), "mood": s.get("mood", ""),
                  "lines": [{"id": b["line"]["id"], "who": play["characters"].get(b["line"]["speaker"], {}).get("name") or b["line"]["speaker"], "text": screenplay.spoken(b["line"]["text"]), "emotion": b["line"].get("emotion", "neutral"),
                             "start": times[b["line"]["id"]]["start"], "end": times[b["line"]["id"]]["end"]} for b in s["beats"] if "line" in b and b["line"]["id"] in times]} for s in play["shots"] if s["id"] in at]
        try:
            review = json.loads((film / "build" / "review.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            review = {}
        stills = film / "build" / "look"
        return {**(self.card(name) or {}), "stale": self.stale(film, video), "duration": clock["duration"], "shots": shots, "chat": self.chat(name), "sources": play.get("sources") or [], "post": tale.posting(play.get("post")),
                "brief": self.brief_of(film).get("brief", ""), "scores": review.get("scores") or {}, "fixes": [self.for_viewers(x, shots) for x in review.get("fixes") or []], "undo": len(kept := harness.versions(film)), "versions": kept[:30],
                "size": video.stat().st_size if video else 0, "folder": str(film), "complete": (film / "scene.js").exists(), "stills": [p.stem for p in sorted(stills.glob("*.jpg"))] if stills.exists() else []}

    @staticmethod
    def for_viewers(note: str, shots: list[dict]) -> str:
        """The director writes with ids and camera angles; the page shows neither."""
        note = re.sub(r"\s*\((?:angle|height|size)[^)]*\)|,? (?:at|from) (?:angle )?-?\d+\s?°|,? at angle -?\d+(?: degrees)?", "", str(note))
        for i, s in enumerate(shots, 1):
            note = re.sub(rf"\b{re.escape(s['id'])}\b", f"shot {i}", note)
            for x in s["lines"]:
                note = re.sub(rf"\b{re.escape(x['id'])}\b(?:\.(?:start|end))?", "“" + " ".join(x["text"].split()[:5]).rstrip(".,!?") + "”", note)
        return note

    def picture(self, name: str, at: float | None) -> Path | None:
        """A small frame of the film at this second, kept so it is cut only once."""
        film = self.folder(name)
        video = self.video(film)
        if not video:
            stills = sorted((film / "build" / "look").glob("*.jpg"), key=lambda p: abs(float(p.stem) - (at or 1)))
            return stills[0] if stills else None
        out = settings.HOME / "thumbs" / name / f"{video.stem}-{self.stamp(video)}-{'poster' if at is None else f'{at:.2f}'}.jpg"
        if not out.exists():
            out.parent.mkdir(parents=True, exist_ok=True)
            for old in out.parent.glob("*.jpg"):
                if f"-{self.stamp(video)}-" not in old.name:
                    old.unlink(missing_ok=True)
            part = out.with_suffix(f".{threading.get_ident()}.part.jpg")
            for seek in (["-ss", f"{1.2 if at is None else at:.2f}"], ["-sseof", "-0.3"]):  # a changed film can be longer than its video
                subprocess.run(["ffmpeg", "-v", "error", "-y", *seek, "-i", str(video), "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "4", str(part)], capture_output=True, timeout=30)
                if part.exists():
                    break
            else:
                return None
            part.replace(out)
        return out

    def delete(self, name: str) -> dict:
        film = self.folder(name)
        with self.lock:
            if any(j.get("film") == name for j in [self.live or {}, *self.queue]):
                raise Refused("this film is being worked on; stop that first")
            if self.session_film == name:
                self.drop_session()
            bin_ = settings.HOME / "trash"
            bin_.mkdir(parents=True, exist_ok=True)
            key = f"{name}~{int(time.time())}"
            shutil.move(str(film), str(bin_ / key))
        self.tell("state")
        return {"trash": key}

    def put_back(self, key) -> dict:
        if not isinstance(key, str) or not re.fullmatch(r"[\w.-]+~\d+", key) or not (settings.HOME / "trash" / key).is_dir():
            raise Refused("that film is not in the trash")
        name = key.split("~")[0]
        if (FILMS / name).exists():
            raise Refused("there is a film with that name again")
        shutil.move(str(settings.HOME / "trash" / key), str(FILMS / name))
        self.tell("state")
        return {"film": name}

    # ---------------------------------------------------------- conversation

    def chat(self, name: str) -> list[dict]:
        return settings.read(f"chats/{name}.json", [])

    def said(self, name: str | None, who: str, text: str, **more) -> None:
        """who: you | flick | note | problem"""
        if not name or not text.strip():
            return
        with self.lock:
            (settings.HOME / "chats").mkdir(parents=True, exist_ok=True)
            settings.write(f"chats/{name}.json", [*self.chat(name), {"who": who, "text": text.strip(), "at": time.time(), **more}][-200:])
        self.tell("film")

    # ---------------------------------------------------------- everything, for the page

    def state(self) -> dict:
        with self.lock:
            backend = settings.load().get("agent") or next(iter(llm.installed()), None)
            kept = settings.choice(backend) if backend else {}
            past = settings.read("accuracy.json", [])[-5:]
            found = next((m for m in self.catalogue.get(backend, []) if m.id == (kept.get("model") or "default")), None)
            now = time.time()
            return {"films": self.films(), "options": {**self.options, "seconds": self.options.get("seconds")}, "prefs": self.prefs, "connectors": self.connectors,
                    "agent": {"backend": backend, "label": llm.BACKENDS.get(backend, ""), "model": kept.get("model"), "model_name": self.called(found) if found else kept.get("model") or "Default model", "effort": kept.get("effort"), "installed": llm.installed()},
                    "limits": [{"name": label, "used": round(100 * w["utilization"]), "resets": w.get("resetsAt")} for key, label in (("five_hour", "5-hour limit"), ("seven_day", "Weekly limit"))
                               if backend == "claude" and (w := self.limits.get(key)) and w.get("utilization") is not None and (w.get("resetsAt") or 0) > now],
                    "study": self.studied, "queue": [{**{k: j.get(k) for k in ("id", "kind", "film", "text")}, "pitch": ((j.get("options") or {}).get("idea") or {}).get("rule")} for j in self.queue], "last": self.last,
                    "pitches": self.pitched and {"brief": self.pitched["brief"], "at": self.pitched["at"], "ideas": [{k: str(x.get(k) or "") for k in ("rule", "change", "retell", "thing")} | {"teller": x["teller"] if isinstance(x.get("teller"), str) else ""} for x in self.pitched["ideas"]]},
                    "clock": {"runs": len(past), "percent": round(sum(x["percent_error"] for x in past) / len(past)), "time": round(sum(x["time_error"] for x in past) / len(past))} if past else None}

    @staticmethod
    def called(m: llm.Model) -> str:
        """'Default (recommended)' says little; its description starts with the model it stands for."""
        found = m.default and (re.search(r"currently ([^)]+)\)", m.about) or re.match(r"(.+?) · ", m.about))
        return found[1] if found else m.name

    @staticmethod
    def choices() -> dict:
        return {"formats": [{"id": f.name, "label": f.label, "about": f.about, "seconds": f.seconds, "facts": f.facts} for f in formats.FORMATS.values()], "aspects": [{"id": k, "label": v} for k, v in ASPECTS.items()],
                "looks": [{"id": k, "label": a, "about": b} for k, (a, b) in LOOKS.items()], "paces": [{"id": k, "label": a, "about": b} for k, (a, b) in PACES.items()],
                "voices": [{"id": k, "label": cast.name(k), "about": v} for k, v in cast.VOICES.items()], "emotions": sorted(screenplay.EMOTIONS), "backends": llm.BACKENDS, "backdrops": list(BACKDROPS),
                "commands": [{"id": "plan", "about": "Hear what it would do before it does it"}, *({"id": k, "about": a} for k, (a, _) in harness.commands().items())]}

    def sample(self, ref: str) -> Path:
        if ref not in cast.VOICES:
            raise Refused("there is no such voice")
        with self.booth:
            try:
                return voice.sample(ref)
            except voice.VoiceError as e:
                raise Refused(str(e)) from None

    # ---------------------------------------------------------- settings

    def clean_options(self, given: dict) -> dict:
        fits = {"format": formats.FORMATS, "aspect": ASPECTS, "look": LOOKS, "pace": PACES}
        out = {}
        for k, v in given.items():
            if k in fits:
                if v not in fits[k]:
                    raise Refused(f"there is no {k} called {v}")
            elif k == "seconds":
                if v is not None and (isinstance(v, bool) or not isinstance(v, int) or not 5 <= v <= 300):
                    raise Refused("a film can be 5 to 300 seconds long")
            elif k == "voice":
                if v is not None and v not in cast.VOICES:
                    raise Refused("there is no such voice")
            elif k == "after":  # the next part of a film that is there
                if not isinstance(v, str) or not (self.folder(v) / "screenplay.json").exists():
                    raise Refused("there is no such film to go on from")
            elif k == "approve":
                if not isinstance(v, bool):
                    raise Refused("approve is yes or no")
            else:
                raise Refused(f"unknown option {k}")
            out[k] = v
        return out

    def set_options(self, given: dict) -> None:
        self.options.update({k: v for k, v in self.clean_options(given).items() if k != "after"})  # that is about one film, not about all of them
        settings.save(film=self.options)
        self.tell("state")

    def set_prefs(self, given: dict) -> None:
        for k, v in given.items():
            if k not in PREFS or (type(v) is not type(PREFS[k])) or (k == "backdrop" and v not in BACKDROPS) or (k == "after_change" and v not in ("off", "draft", "full")):
                raise Refused(f"unknown setting {k}")
        self.prefs.update(given)
        settings.save(web=self.prefs)
        self.tell("state")

    def models(self, backend: str, fresh: bool = False) -> list[dict]:
        if backend not in llm.BACKENDS:
            raise Refused("no such agent")
        if fresh or backend not in self.catalogue:
            self.catalogue[backend] = llm.models(backend)
            self.tell("state")
        return [{"id": m.id, "name": m.name, "about": m.about, "efforts": m.efforts, "default": m.default} for m in self.catalogue[backend] if m.sees]

    def use(self, backend: str, model: str | None, effort: str | None) -> None:
        if backend not in llm.installed():
            raise Refused(f"{llm.BACKENDS.get(backend, backend)} is not installed")
        found = next((m for m in self.models(backend) if m["id"] == (model or "default")), None)
        if model and not found:
            raise Refused("that model is not offered to this account")
        if effort and effort not in (found["efforts"] if found else ()):
            raise Refused("that model does not have this effort level")
        settings.choose(backend, model, effort)
        self.renew = True
        self.tell("state")

    def accounts_changed(self, backend: str) -> None:
        self.catalogue.pop(backend, None)
        self.renew = True
        if backend == "claude":  # the limits on file belong to whoever was signed in before
            self.limits = {}
            settings.write("limits.json", {})
        self.tell("state")

    def set_connectors(self, names: list[str]) -> None:
        if not all(isinstance(n, str) and len(n) < 200 for n in names):
            raise Refused("unknown connector")
        self.connectors = sorted(set(names))
        settings.save(connectors=self.connectors)
        self.renew = True
        self.tell("state")

    # ---------------------------------------------------------- work

    def add(self, kind: str, film: str | None = None, text: str = "", **more) -> int:
        with self.ready:
            if len(self.queue) >= 20:
                raise Refused("twenty things are waiting already; let some of them finish first")
            self.count += 1
            self.queue.append({"id": self.count, "kind": kind, "film": film, "text": text, **more})
            self.ready.notify()
        self.tell("state")
        return self.count

    def make(self, brief: str, options: dict, pitch=None) -> int:
        if pitch is not None:  # the page says which one; what it says is ours
            told = self.pitched or {}
            if isinstance(pitch, bool) or not isinstance(pitch, int) or not 0 <= pitch < len(told.get("ideas", [])):
                raise Refused("that story is gone; ask for new ones")
            return self.add("make", None, told["brief"], options={**self.options, **self.clean_options(options), "format": tale.NAME, "idea": told["ideas"][pitch]})
        brief = brief.strip()
        if not 3 <= len(brief) <= 6000:
            raise Refused("say in a sentence what the film is about")
        if not llm.installed():
            raise Refused("no agent is installed yet; see Accounts in the settings")
        return self.add("make", None, brief, options={**self.options, **self.clean_options(options)})

    def pitch(self, brief: str) -> int:
        brief = brief.strip() or "Anything. Surprise me."
        if len(brief) > 6000:
            raise Refused("that is too long to pitch from")
        if not llm.installed():
            raise Refused("no agent is installed yet; see Accounts in the settings")
        with self.lock:
            if any(j["kind"] == "pitch" for j in [self.live or {"kind": ""}, *self.queue]):
                raise Refused("the last pitches are still being thought up")
        return self.add("pitch", None, brief)

    def study(self, link: str) -> int:
        """Only a public web address: a page in a browser does not get to name files or machines at home."""
        import urllib.parse
        link = link.strip()
        try:
            at = urllib.parse.urlsplit(link)
            host = at.hostname or ""
        except ValueError:
            host = ""
        if not host or at.scheme not in ("http", "https") or at.username or at.port or not re.fullmatch(r"(?:[a-z0-9-]+\.)+[a-z]{2,}", host) or re.search(r"\.(?:local|internal|localhost|lan|home|arpa)$", host) or len(link) > 500:
            raise Refused("paste the link of one video, such as a YouTube Short")
        with self.lock:
            if any(j["kind"] == "study" for j in [self.live or {"kind": ""}, *self.queue]):
                raise Refused("the last video is still being studied")
        return self.add("study", None, link)

    def unstudy(self) -> None:
        self.studied = None
        settings.save(study=None)
        self.tell("state")

    def unpitch(self) -> None:
        self.pitched = None
        self.tell("state")

    def given(self, film: Path, files) -> tuple[list[str], str]:
        """What was dropped into the chat: pictures, drawn again, and text. Names are only names here."""
        pictures, words = [], ""
        if not isinstance(files, list) or len(files) > 4:
            raise Refused("four files at a time")
        for n, x in enumerate(files):
            name = re.sub(r"[^\w .-]", "", str(x.get("name") if isinstance(x, dict) else ""))[:60] or "file"
            try:
                if isinstance(x, dict) and isinstance(x.get("image"), str):
                    pictures.append(str(harness.picture(base64.b64decode(x["image"], validate=True), film / "build" / "given" / f"{int(time.time() * 1000)}-{n}.jpg")))
                elif isinstance(x, dict) and isinstance(x.get("text"), str):
                    words += f"\n\n# {name}\n{x['text'][:20000]}"
                else:
                    raise ValueError("send a picture or a text file")
            except ValueError as e:
                raise Refused(f"{name}: {e}") from None
        return pictures, words

    def talk(self, film: str, text: str, files=()) -> int:
        if self.unfilmed(self.folder(film)):
            raise Refused("it has not been filmed yet; click a line in the script to change it")
        self.folder(film)
        if not 1 <= len(text.strip()) <= 6000:
            raise Refused("write what should change")
        if text.strip().startswith("#"):
            try:
                self.said(film, "note", f"For every film from now on: {harness.remember(text.strip().lstrip('# '))}")
            except ValueError as e:
                raise Refused(str(e)) from None
            return 0
        try:
            harness.spoken(text.strip())
        except ValueError as e:
            raise Refused(str(e)) from None
        pictures, words = self.given(self.folder(film), list(files or []) if isinstance(files, (list, tuple)) else files)
        self.said(film, "you", text, given=[str(x.get("name"))[:60] for x in files] if files else None)
        return self.add("talk", film, text.strip(), pictures=pictures, words=words)

    def render(self, film: str, draft: bool) -> int:
        self.folder(film)
        with self.lock:
            if any(j["kind"] == "render" and j["film"] == film and j["draft"] == draft for j in self.queue):
                raise Refused("that is already waiting its turn")
        return self.add("render", film, draft=draft)

    def resume(self, film: str) -> int:
        self.folder(film)
        return self.add("make", film, self.brief_of(FILMS / film).get("brief", ""), options=dict(self.options), resume=True)

    def undo(self, film: str) -> int:
        self.folder(film)
        return self.add("undo", film)

    def rewind(self, film: str, version: str) -> int:
        if version not in {v["id"] for v in harness.versions(self.folder(film))}:
            raise Refused("there is no such version")
        return self.add("rewind", film, version=version)

    def set_memory(self, text) -> None:
        if not isinstance(text, str) or len(text) > 6000:
            raise Refused("that is too long to read before every film")
        harness.MEMORY.write_text(text.strip() + "\n" if text.strip() else "", encoding="utf-8")

    def line(self, film: str, line: str, text: str, emotion: str) -> int:
        play = json.loads((self.folder(film) / "screenplay.json").read_text(encoding="utf-8"))
        text = " ".join(text.split())
        if not any(x["id"] == line for _, x in screenplay.lines(play)):
            raise Refused("that line is not in the film any more")
        if not 1 <= len(text) <= 400:
            raise Refused("a line needs words, and no more than 400 letters")
        if emotion not in screenplay.EMOTIONS:
            raise Refused("there is no such feeling")
        return self.add("line", film, text, line=line, emotion=emotion)

    def stop(self) -> None:
        with self.lock:
            if self.live:
                self.live["stopping"] = True
                if self.agent:
                    agent = self.agent
                    agent.stopped = True  # at once, for local work; the model is told from another thread
                    produce.stop()
                    threading.Thread(target=self.hush, args=(agent,), daemon=True).start()
        self.tell("live")

    @staticmethod
    def hush(agent: Agent) -> None:
        try:
            agent.stop()
        except AgentError:
            pass

    def forget(self, job: int) -> dict:
        with self.lock:
            found = next((j for j in self.queue if j["id"] == job), None)
            self.queue = [j for j in self.queue if j["id"] != job]
        self.tell("state")
        return {"text": found["text"] if found else "", "found": bool(found)}

    def drop_session(self) -> None:
        if self.session:
            self.session.close()
        self.session, self.session_film = None, ""

    def close(self) -> None:
        with self.ready:
            self.over, self.queue = True, []
            produce.stop()
            self.ready.notify()
        if self.agent:
            self.hush(self.agent)
        self.drop_session()

    def worker(self) -> None:
        while True:
            with self.ready:
                while not self.queue and not self.over:
                    self.ready.wait()
                if self.over:
                    return
                job = self.queue.pop(0)
                self.live = {"id": job["id"], "kind": job["kind"], "film": job["film"], "pitch": ((job.get("options") or {}).get("idea") or {}).get("rule"), "title": "", "text": job["text"], "draft": job.get("draft", False), "began": time.time(), "progress": None, "doing": "", "feed": [], "script": None,
                             "reply": "", "frames": [], "stopping": False}
                self.heard = ""
            self.tell("state")
            self.tell("live")
            status, message, detail, fix = "done", "", "", ""
            try:
                if self.renew or (self.session and self.session_film != job["film"]):
                    self.drop_session()
                    self.renew = False
                if job["kind"] in ("make", "talk", "pitch"):
                    self.agent = self.session.agent if job["kind"] == "talk" and self.session else Agent(connectors=self.connectors, on_event=self.hear)
                    self.agent.stopped = False
                else:
                    self.agent = Halting()
                message = getattr(self, "do_" + job["kind"])(job) or ""
            except Interrupted:
                status = "stopped"
                if job["kind"] == "make":
                    self.drop_session()
            except Exception as e:  # one failed job must not end the studio
                if self.live["stopping"]:  # a renderer that was told to go, not one that broke
                    status, message = "stopped", ""
                    if job["kind"] == "make":
                        self.drop_session()
                else:
                    status, (message, detail, fix) = "failed", plainly(e, job["kind"])
                if isinstance(e, AgentError):
                    self.drop_session()
            film = self.live["film"]
            if status == "stopped":
                self.said(film, "note", "Stopped. Everything made so far is kept.")
            elif status == "failed":
                self.said(film, "problem", message, detail=detail, fix=fix, draft=job.get("draft", False))
            with self.lock:
                took = time.time() - self.live["began"]
                self.last = {"id": job["id"], "kind": job["kind"], "film": film, "text": job["text"], "status": status, "message": message, "detail": detail, "fix": fix, "took": round(took), "draft": job.get("draft", False), "before": self.live["progress"] and [s["label"] for s in self.live["progress"]["steps"] if s["state"] == "now"]}
                self.live, self.agent = None, None
            if film and job["kind"] in ("talk", "line", "undo", "rewind") and status != "stopped":
                self.follow(film)
            self.tell("state")
            self.tell("live")
            self.tell("film")

    # ---------------------------------------------------------- each kind of work

    def do_make(self, job: dict) -> str:
        self.drop_session()
        options = {**job["options"], "seconds": job["options"].get("seconds") or formats.get(job["options"]["format"]).seconds}
        if job["film"]:
            options["film"] = str(self.folder(job["film"]))

        def opened(film: Path) -> None:
            fresh = not job["film"]
            with self.lock:
                self.live["film"], self.live["title"] = film.name, json.loads((film / "screenplay.json").read_text(encoding="utf-8"))["title"]
            if fresh:
                (settings.HOME / "chats" / f"{film.name}.json").unlink(missing_ok=True)  # an older film had this name
                self.said(film.name, "you", job["text"])
            self.tell("state")
        began = time.time()
        out, session = director.make(job["text"], options, self.agent, self.log, self.show, keep_session=True, opened=opened)
        if session is None:  # the script, and nothing else yet
            self.said(out.name, "flick", "The script is ready. Read it, click any line to change it, then film it.", film=True)
            return "The script is ready for you to read."
        session.close()  # the talk about it starts light, and may use the web and the connectors
        self.session, self.session_film = None, ""
        name = out.parent.parent.name
        took = round(time.time() - began)
        message = f"Your film is ready. It took {took // 60} min {took % 60} s." if took >= 60 else "Your film is ready."
        self.said(name, "flick", message, film=True)
        return message

    def do_pitch(self, job: dict) -> str:
        """Five stories to choose from, before anything is written."""
        self.agent.effort = self.agent.effort or ("low" if self.agent.backend != "opencode" else None)
        ideas = tale.pitches(self.agent.ask_json(f"{director.tale_guide()}\n\n{tale.pitch_task(job['text'])}"))
        if not ideas:
            raise AgentError("the model did not send any stories; try again")
        self.pitched = {"brief": job["text"], "ideas": ideas, "at": time.time()}
        return ""

    def do_study(self, job: dict) -> str:
        try:
            found = study.look_at(job["text"])
        except subprocess.TimeoutExpired:
            raise Refused("that video took too long to fetch; try a shorter one") from None
        except ValueError as e:
            raise Refused(str(e)) from None
        learned = {**study.lesson([found]), "opens": found.get("opens", ""), "link": job["text"], "views": found.get("views")}
        settings.save(study=learned)   # written down first: whoever sees it in the studio finds it in the settings too
        self.studied = learned
        return ""

    def do_talk(self, job: dict) -> str:
        film, first = self.folder(job["film"]), not self.session
        if first:
            self.session, self.session_film = director.rejoin(self.agent, film), film.name
        told = self.session_film == film.name and getattr(self.session, "briefed", False)
        text, plan = harness.spoken(job["text"])
        text += job.get("words") or ""
        if not told and not getattr(self.session, "rejoined", False):
            shots = ", ".join(f"{i} = {s['id']}" for i, s in enumerate(director.play_of(film)["shots"], 1))
            chat = [c for c in self.chat(film.name) if c["who"] in ("you", "flick")]
            now = max((i for i, c in enumerate(chat) if c["who"] == "you" and c["text"] == job["text"]), default=len(chat))
            before = chat[max(0, now - 6):now]
            if before:
                text = "(Earlier they said to each other:\n" + "\n".join(f"{'Owner' if c['who'] == 'you' else 'You'}: {c['text'][:400]}" for c in before) + f"\n)\n\n{text}"
            text = f"(They watch the film in an app that only shows shot numbers: {shots}. Say \"shot 2\", never an id or a file name, and do not use technical words.)\n\n{text}"
        try:
            reply, changed = director.revise(self.session, film, text, self.log, first=not told, plan=plan, pictures=job.get("pictures") or ())
        except AgentError as e:
            if isinstance(e, Interrupted) or not getattr(self.session, "rejoined", False) or self.live["reply"]:
                raise
            director.forget_talk(film)  # the agent no longer has that conversation: begin another
            self.drop_session()
            return self.do_talk(job)
        self.session.briefed, self.session.rejoined = True, False
        director.keep_talk(self.session, film)
        ask = getattr(self.session, "asks", None)
        self.said(film.name, "flick", reply or "Done.", options=ask["options"] if ask else None, changed=changed, did=[f["text"] for f in self.live["feed"] if f.get("tool")][-12:])
        if changed:
            self.owed.add(film.name)
        return ""

    def do_line(self, job: dict) -> str:
        film = self.folder(job["film"])
        before, path = director.snapshot(film), film / "screenplay.json"
        play = json.loads(path.read_text(encoding="utf-8"))
        line = next((x for _, x in screenplay.lines(play) if x["id"] == job["line"]), None)
        if not line:
            raise Refused("that line is not in the film any more")
        if line["text"] == job["text"] and line.get("emotion", "neutral") == job["emotion"]:
            return ""
        old = line["text"]
        line["text"], line["emotion"] = job["text"], job["emotion"]
        if self.unfilmed(film):  # nobody has said it yet: a script is only words
            wrong = [str(n) for n in screenplay.validate(play) if n.level == "error"]
            if wrong:
                raise Refused("\n".join(wrong))
            path.write_text(json.dumps(play, indent=2), encoding="utf-8")
            produce.animatic(film)
            return ""
        p = Progress([Step("voices", "Recording the line", "line", 1.0)], self.show)
        try:
            wrong = [str(n) for n in screenplay.validate(play) if n.level == "error"]
            if wrong:
                raise Refused("\n".join(wrong))
            path.write_text(json.dumps(play, indent=2), encoding="utf-8")
            with Heartbeat(p):
                p.start("voices")
                produce.perform(film, log=lambda *_: None, tick=lambda *_: self.agent.halt())
                p.finish("voices")
        except BaseException:
            director.restore(film, before)
            raise
        director.keep_version(film, before, f"the line “{old[:60]}”")
        self.said(film.name, "note", f"New line recorded, {job['emotion']}: “{job['text']}”" if old != job["text"] else f"Recorded again, {job['emotion']}: “{job['text']}”")
        self.owed.add(film.name)
        return ""

    def do_undo(self, job: dict) -> str:
        film = self.folder(job["film"])
        done = director.undo(film)
        self.said(film.name, "note", "Took back the last change." if done else "There is nothing to take back.")
        self.renew = True  # the conversation remembers files that are not there any more
        if done:
            self.owed.add(film.name)
        return ""

    def do_rewind(self, job: dict) -> str:
        film = self.folder(job["film"])
        then = next((v for v in harness.versions(film) if v["id"] == job["version"]), None)
        if not then:
            raise Refused("there is no such version")
        director.rewind(film, job["version"])
        self.said(film.name, "note", f"Back to how it was on {then['when']}" + (f", before “{then['before']}”." if then["before"] else "."))
        self.renew = True
        self.owed.add(film.name)
        return ""

    def do_render(self, job: dict) -> str:
        film = self.folder(job["film"])
        if not (film / "build" / "audio" / "mix.wav").exists():
            produce.perform(film, log=lambda *_: None, tick=lambda *_: self.agent.halt())
        frames = produce.timeline_of(film)["frames"]
        p = Progress([Step("render", "Drawing the quick version" if job["draft"] else "Drawing every frame", "draft" if job["draft"] else "render", frames)], self.show)

        def tick(done, total):
            self.agent.halt()
            p.tick("render", done, total)
        with Heartbeat(p):
            p.start("render")
            produce.render(film, job["draft"], log=lambda *_: None, tick=tick)
            p.finish("render")
        return "The quick version is ready." if job["draft"] else "The finished film is ready."

    def follow(self, film: str) -> None:
        """After a change, show it: one video, when the last waiting change is in."""
        how = self.prefs["after_change"]
        with self.lock:
            if film in self.owed and not any(j["film"] == film and j["kind"] in ("talk", "line", "undo", "rewind", "render") for j in self.queue):
                self.owed.discard(film)
                if how != "off":
                    self.add("render", film, draft=how == "draft")

    # ---------------------------------------------------------- what the work tells us

    def note(self, text: str, detail: str = "", tool: bool = False, bad: bool = False) -> None:
        text = text[:1].upper() + text[1:]
        with self.lock:
            if self.live and text:
                feed = self.live["feed"]
                if feed and feed[-1]["text"] == text:
                    feed[-1]["detail"] = detail
                else:
                    feed.append({"text": text, "detail": detail, "tool": tool, "bad": bad, "at": round(time.time() - self.live["began"])})
                    del feed[:-60]
        self.tell("live")

    def log(self, text) -> None:
        for line in str(text).splitlines():
            self.note(line.strip()[:300])

    def show(self, state: dict) -> None:
        with self.lock:
            if not self.live:
                return
            before = {s["name"] for s in (self.live["progress"] or {}).get("steps", []) if s["state"] == "now"}
            self.live["progress"] = {k: state[k] for k in ("percent", "left", "spent", "active", "over", "steps")}
            if {s["name"] for s in state["steps"] if s["state"] == "now"} != before:
                self.heard, self.live["doing"] = "", ""
            if self.live["film"]:
                self.live["frames"] = self.frames(FILMS / self.live["film"]) if self.live["kind"] == "make" else []
        self.tell("live")

    def frames(self, film: Path) -> list[list]:
        """The stills that are there now, each with the moment it was drawn. The renderer may be replacing them."""
        out = []
        for p in sorted((film / "build" / "look").glob("*.jpg"))[:40]:
            try:
                out.append([p.stem, self.stamp(p)])
            except OSError:
                pass
        return out

    def hear(self, e: Event) -> None:
        with self.lock:
            if not self.live:
                return
            if e.kind == "limit":
                self.limits = e.data
                settings.write("limits.json", e.data)
                return self.tell("state")
            if e.kind == "tool":
                self.heard = ""
                text, detail = friendly(e)
                self.live["doing"] = text
                return self.note(text, detail, tool=True)
            if e.kind == "result" and e.data.get("error"):
                return self.note("That did not work; trying another way", e.text[:200], bad=True)
            if e.kind == "think":
                self.live["doing"] = "Thinking"
            elif e.kind == "text":
                self.heard += e.text
                start = self.heard.lstrip()[:1]
                if self.live["kind"] == "talk":
                    self.live["doing"] = "Making the change" if "```" in self.heard else "Answering"
                    self.live["reply"] = director.without_change(self.heard)[-4000:]
                elif start in ("{", "[", "`"):
                    writing = any(s["name"] == "write" and s["state"] == "now" for s in (self.live["progress"] or {}).get("steps", []))
                    self.live["doing"] = f"{'Writing' if writing else 'Planning'}, {len(self.heard) / 1000:.1f}k letters so far"
                    if writing:
                        self.live["script"] = written(self.heard)
        self.tell("live")


class Halting:
    """Stands in for an agent while no model is needed, so stopping works the same way."""
    stopped = False

    def stop(self) -> None:
        self.stopped = True

    def halt(self) -> None:
        if self.stopped:
            raise Interrupted("stopped")
