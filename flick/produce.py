"""The studio floor: everything between a screenplay and an MP4."""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

from flick import lipsync, mix, screenplay, voice
from flick.timeline import compile_timeline

RENDERER = Path(__file__).resolve().parent / "stage" / "render.mjs"


def perform(film: Path, takes: int = 3, log=print) -> dict:
    """Record the voices, find the mouth shapes, cut the timeline, mix the sound."""
    play = screenplay.load(film / "screenplay.json")
    booth = film / "build" / "voice"
    recorded = voice.record(play, booth, takes, log)
    for name, take in recorded.items():
        take["mouth"] = lipsync.cues(booth / take["wav"], next(ln["text"] for _, ln in screenplay.lines(play) if ln["id"] == name))
    timeline = compile_timeline(play, recorded)
    save_timeline(film, timeline)
    sound = mix.build(timeline, booth, film / "build" / "audio" / "mix.wav")
    log(f"  {timeline['duration']:.1f}s  {sound['lufs']:.1f} LUFS  range {sound['lra']:.1f} LU  peak {sound['peak']:.1f} dBTP")
    return timeline


def save_timeline(film: Path, timeline: dict) -> None:
    (film / "build").mkdir(parents=True, exist_ok=True)
    (film / "build" / "timeline.json").write_text(json.dumps(timeline, indent=1), encoding="utf-8")


def animatic(film: Path) -> dict:
    """A timeline with estimated line lengths, to stage against before recording."""
    timeline = compile_timeline(screenplay.load(film / "screenplay.json"))
    save_timeline(film, timeline)
    return timeline


def timeline_of(film: Path) -> dict:
    path = film / "build" / "timeline.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else animatic(film)


def node(film: Path, *args: str) -> None:
    timeline_of(film)
    if subprocess.run(["node", str(RENDERER), str(film), *args]).returncode:
        raise RuntimeError("the renderer failed; its message is above")


def sheet(folder: Path, out: Path, columns: int = 4, width: int = 420) -> Path:
    """Tile stills into one labelled contact sheet."""
    from PIL import Image, ImageDraw, ImageFont
    shots = sorted(folder.glob("*.jpg"))
    if not shots:
        raise RuntimeError(f"no stills in {folder}")
    images = [Image.open(p) for p in shots]
    height = round(width * images[0].height / images[0].width)
    columns = min(columns, len(images))
    rows = -(-len(images) // columns)
    page = Image.new("RGB", (columns * (width + 6), rows * (height + 6)), (20, 20, 24))
    font = ImageFont.load_default(size=20)
    for i, (path, image) in enumerate(zip(shots, images)):
        x, y = i % columns * (width + 6), i // columns * (height + 6)
        page.paste(image.resize((width, height), Image.Resampling.LANCZOS), (x, y))
        ImageDraw.Draw(page).text((x + 8, y + 6), f"{float(path.stem):.2f}s", (255, 255, 255), font, stroke_width=3, stroke_fill=(0, 0, 0))
    page.save(out, quality=90)
    return out


def stills(film: Path, times: list[float], name: str = "stills") -> Path:
    folder = film / "build" / name
    shutil.rmtree(folder, ignore_errors=True)
    node(film, "--stills", ",".join(f"{t:.3f}" for t in times), "--scale", "0.5", "--samples", "2", "--out", str(folder))
    return sheet(folder, folder.with_suffix(".jpg"))


def review_sheets(film: Path, per_sheet: int = 12) -> list[Path]:
    """Three moments from every shot, plus every mark: where mistakes hide."""
    timeline = timeline_of(film)
    times = {round(m + 0.12, 2) for m in timeline["marks"].values()}
    for s in timeline["shots"]:
        length = s["end"] - s["start"]
        times |= {round(s["start"] + length * u, 2) for u in (0.12, 0.5, 0.88)}
    ordered = sorted(t for t in times if t < timeline["duration"])
    return [stills(film, ordered[i:i + per_sheet], f"review-{i // per_sheet + 1}") for i in range(0, len(ordered), per_sheet)]


def render(film: Path, draft: bool = False, out: Path | None = None, log=print) -> Path:
    out = out or film / "build" / ("draft.mp4" if draft else f"{film.name}.mp4")
    sound = film / "build" / "audio" / "mix.wav"
    quality = ["--scale", "0.5", "--samples", "1", "--crf", "21"] if draft else ["--scale", "1", "--samples", "6"]
    node(film, *quality, *(["--audio", str(sound)] if sound.exists() else []), "--out", str(out))
    log(f"  {out}")
    return out
