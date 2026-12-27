"""python -m flick <command>"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

from flick import settings
from flick.cast import VOICES
from flick.formats import DEFAULT, FORMATS
from flick.looks import LOOKS

ROOT = Path(__file__).resolve().parent.parent


def film_path(name: str) -> Path:
    """Accept a folder, or just the film's name."""
    for path in (Path(name), ROOT / "films" / name):
        if (path / "screenplay.json").exists():
            return path.resolve()
    raise SystemExit(f"no film at '{name}' (looked for a folder with screenplay.json)")


def doctor() -> int:
    from flick import lipsync, voice
    checks = [
        ("ffmpeg", bool(shutil.which("ffmpeg")), "install ffmpeg"),
        ("espeak-ng", bool(shutil.which("espeak-ng")), "install espeak-ng"),
        ("node 22+", node_version() >= 22, "install Node.js 22 or newer"),
        ("voice: Kokoro", voice.Kokoro.available(), "python -m flick setup"),
        ("voice: Chatterbox (emotion)", voice.Chatterbox.available(), "python -m flick setup"),
        ("take checking: Whisper", voice.Ear.available(), "python -m flick setup"),
        ("lip-sync: Rhubarb", bool(lipsync.rhubarb()), "optional; falls back to loudness"),
        ("agent: Claude Code, Codex or OpenCode", any(shutil.which(b) for b in ("claude", "codex", "opencode")), "needed only for `make`"),
    ]
    for name, ok, hint in checks:
        print(f"  {'ok     ' if ok else 'missing'} {name}{'' if ok else '  -> ' + hint}")
    return 0 if all(ok for _, ok, hint in checks if "optional" not in hint and "only for" not in hint) else 1


def node_version() -> int:
    try:
        return int(subprocess.run(["node", "--version"], capture_output=True, text=True).stdout.lstrip("v").split(".")[0])
    except (OSError, ValueError):
        return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m flick", description="Turn a brief into a finished animated short.")
    sub = ap.add_subparsers(dest="command")

    p = sub.add_parser("make", help="the agent: brief in, film out")
    p.add_argument("brief", nargs="?", default="", help="what the film should be about or do")
    p.add_argument("--script", type=Path, metavar="FILE", help="a text file with your own script; every word is kept as it is")
    p.add_argument("--format", choices=tuple(FORMATS), help="; ".join(f"{f.name}: {f.about}" for f in FORMATS.values()))
    p.add_argument("--seconds", type=int, help="length; each format has its own usual length")
    p.add_argument("--aspect", choices=("9:16", "16:9", "1:1"))
    p.add_argument("--look", choices=tuple(LOOKS), help="art style. " + "; ".join(f"{k}: {about}" for k, (_, about, _) in LOOKS.items()))
    p.add_argument("--pace", choices=("fast", "balanced", "best"), help="fast looks once, balanced twice, best four times with more takes")
    p.add_argument("--voice", choices=tuple(VOICES), metavar="VOICE", help="who tells it, such as bm_fable or am_puck; listen to all of them in the studio")
    p.add_argument("--agent", choices=("claude", "codex", "opencode"))
    p.add_argument("--model", help="a model from `flick models`")
    p.add_argument("--effort", help="low, medium, high, xhigh or max, where the model has it")
    p.add_argument("--connect", action="append", default=[], metavar="NAME", help="let the writer use one of your MCP connectors")
    p.add_argument("--after", metavar="FILM", help="the next part of a film: the same people and places, and what was left open")
    p.add_argument("--resume", metavar="FILM", help="continue or improve a film")

    p = sub.add_parser("study", help="measure how videos that work are made: opening, words a minute, cuts, camera")
    p.add_argument("video", nargs="*", help="video files, or links (needs yt-dlp)")
    p.add_argument("--use", action="store_true", help="give new films the pace of these videos")
    p.add_argument("--forget", action="store_true", help="go back to Flick's own pace")
    p = sub.add_parser("models", help="the models your plan offers, and their effort levels")
    p.add_argument("agent", nargs="?", choices=("claude", "codex", "opencode"))
    p = sub.add_parser("lint", help="check a screenplay's structure and story")
    p.add_argument("film")
    p = sub.add_parser("voice", help="record voices, cut the timeline, mix the sound")
    p.add_argument("film")
    p.add_argument("--takes", type=int, default=3)
    p = sub.add_parser("stills", help="render frames and tile them into a contact sheet")
    p.add_argument("film")
    p.add_argument("--at", help="seconds, comma separated; default is three per shot plus every mark")
    p = sub.add_parser("render", help="render the film")
    p.add_argument("film")
    p.add_argument("--draft", action="store_true", help="half size, no motion blur, fast")
    p.add_argument("--out", type=Path)
    p.add_argument("--look", choices=tuple(LOOKS), help="draw a finished film again in another art style, beside the first one")
    p = sub.add_parser("preview", help="serve the film to a browser")
    p.add_argument("film")
    p = sub.add_parser("web", help="the studio in your browser")
    p.add_argument("--port", type=int, default=4747)
    p.add_argument("--no-open", action="store_true", help="print the address, do not open a browser")
    sub.add_parser("setup", help="download the voice models (about 950 MB)")
    sub.add_parser("doctor", help="check what is installed")
    a = ap.parse_args(argv)

    if a.command == "doctor":
        return doctor()
    if a.command == "setup":
        from flick.models import setup
        return setup()
    if a.command is None:
        from flick.studio import main as studio
        return studio()
    if a.command == "web":
        from flick.web.server import main as web
        return web(a.port, not a.no_open)
    if a.command == "study":
        return study_videos(a.video, a.use, a.forget)
    if a.command == "models":
        return list_models(a.agent)
    if a.command == "make":
        return make(ap, a)

    from flick import produce, screenplay
    if a.command == "lint":
        import json
        notes = screenplay.lint(json.loads((film_path(a.film) / "screenplay.json").read_text(encoding="utf-8")))
        print("\n".join(map(str, notes)) or "no notes")
        return int(any(n.level == "error" for n in notes))
    film = film_path(a.film)
    if a.command == "voice":
        produce.perform(film, a.takes)
    elif a.command == "stills":
        for page in [produce.stills(film, [float(t) for t in a.at.split(",")])] if a.at else produce.review_sheets(film):
            print(page)
    elif a.command == "render":
        produce.render(film, a.draft, a.out.resolve() if a.out else None, look=a.look)
    elif a.command == "preview":
        produce.node(film, "--serve")
    return 0


def study_videos(videos: list[str], use: bool, forget: bool) -> int:
    from flick import study
    if forget:
        settings.save(study=None)
        print("new films go at Flick's own pace again")
    found = []
    for v in videos:
        try:
            found.append(study.look_at(v))
        except (ValueError, OSError, subprocess.SubprocessError) as e:
            print(f"{v}: {e}")
    if not found:
        return int(bool(videos))
    print(study.table(found))
    s = study.shared(found)
    print(f"\nIn common: {s['words_a_minute'] or '-'} words a minute, a new picture every {s['shot']} s, {s['moving']:.0%} of the pictures move, mostly {max(s['moves'], key=s['moves'].get)}.")
    if use:
        settings.save(study=study.lesson(found))
        print("New films are told at this pace.")
    return 0


def list_models(only: str | None) -> int:
    from flick import llm
    for backend in [only] if only else llm.installed():
        try:
            found = llm.models(backend)
        except (llm.AgentError, OSError) as e:
            print(f"{llm.BACKENDS[backend]}: {e}")
            continue
        print(f"{llm.BACKENDS[backend]} ({len(found)})")
        for m in found:
            print(f"  {m.id:44} {m.name:26} {' '.join(m.efforts) or '-'}{'' if m.sees else '   (cannot see pictures)'}")
    return 0


def make(ap, a) -> int:
    from flick import director
    from flick.llm import Agent, AgentError
    from flick.progress import Line
    if a.script:
        from flick import writers
        text = a.script.read_text(encoding="utf-8") if a.script.is_file() else ap.error(f"there is no file {a.script}")
        a.brief = f"{a.brief}\n\n{text}".strip()
        own = writers.own_script(text, sure=True) or ap.error("there are no spoken lines in that file; write them as NAME: what they say")
    if a.after and not a.brief:
        a.brief = "The next part."
    if not a.brief and not a.resume:
        ap.error("make needs a brief, a --script or --resume")
    wanted = {k: getattr(a, k) for k in ("format", "seconds", "aspect", "look", "pace", "voice")}
    options = {**settings.load().get("film", {}), **{k: v for k, v in wanted.items() if v is not None}}
    options["seconds"] = a.seconds or FORMATS[options.get("format") or DEFAULT].seconds
    options["chosen"] = bool(a.format)
    options["film"] = str(resumable(a.resume)) if a.resume else None
    options["after"] = resumable(a.after).name if a.after else None
    if a.script:
        own.notes.insert(0, a.brief[:-len(text.strip())].strip() or "(nothing else)")
        options["script"] = own
    line = Line()
    try:
        film = director.make(a.brief, options, Agent(a.agent, a.model, a.effort, a.connect), line.log, line)
    except AgentError as e:
        line.close()
        raise SystemExit(str(e)) from None
    line.close()
    print(f"done: {film}")
    return 0


def resumable(name: str) -> Path:
    for path in (Path(name), ROOT / "films" / name):
        if (path / "build" / "idea.json").exists() or (path / "screenplay.json").exists():
            return path.resolve()
    raise SystemExit(f"nothing to resume at '{name}'")


if __name__ == "__main__":
    sys.exit(main())
