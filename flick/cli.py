"""python -m flick <command>"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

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
        ("agent: Claude Code or OpenCode", bool(shutil.which("claude") or shutil.which("opencode")), "needed only for `make`"),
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
    sub = ap.add_subparsers(dest="command", required=True)

    p = sub.add_parser("make", help="the agent: brief in, film out")
    p.add_argument("brief", nargs="?", default="", help="what the film should be about or do")
    p.add_argument("--seconds", type=int, default=60)
    p.add_argument("--aspect", choices=("9:16", "16:9", "1:1"), default="9:16")
    p.add_argument("--look", choices=("storybook3d", "cel2d"), default="storybook3d", help="soft 3D, or flat 2D cel with ink lines")
    p.add_argument("--agent", choices=("claude", "opencode"))
    p.add_argument("--model")
    p.add_argument("--rounds", type=int, default=2, help="review-and-fix rounds")
    p.add_argument("--resume", metavar="FILM", help="continue an unfinished film")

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
    p = sub.add_parser("preview", help="serve the film to a browser")
    p.add_argument("film")
    sub.add_parser("setup", help="download the voice models (about 950 MB)")
    sub.add_parser("doctor", help="check what is installed")
    a = ap.parse_args(argv)

    if a.command == "doctor":
        return doctor()
    if a.command == "setup":
        from flick.models import setup
        return setup()
    if a.command == "make":
        from flick import director
        from flick.llm import Agent
        if not a.brief and not a.resume:
            ap.error("make needs a brief, or --resume")
        film = director.make(a.brief, dict(seconds=a.seconds, aspect=a.aspect, look=a.look, rounds=a.rounds,
                                           film=str(resumable(a.resume)) if a.resume else None), Agent(a.agent, a.model))
        print(f"\ndone: {film}")
        return 0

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
        produce.render(film, a.draft, a.out.resolve() if a.out else None)
    elif a.command == "preview":
        produce.node(film, "--serve")
    return 0


def resumable(name: str) -> Path:
    for path in (Path(name), ROOT / "films" / name):
        if (path / "build" / "idea.json").exists() or (path / "screenplay.json").exists():
            return path.resolve()
    raise SystemExit(f"nothing to resume at '{name}'")


if __name__ == "__main__":
    sys.exit(main())
