"""The studio floor: everything between a screenplay and an MP4."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import threading
from pathlib import Path

from flick import lipsync, mix, screenplay, voice
from flick.timeline import compile_timeline

class RenderError(RuntimeError):
    """The scene could not be drawn. The message is the browser's own, for the director to act on."""


RUNNING: set[subprocess.Popen] = set()  # renderers at work, so that a stop need not wait for their next frame


def stop() -> None:
    for p in list(RUNNING):
        p.terminate()


RENDERER = Path(__file__).resolve().parent / "stage" / "render.mjs"


def perform(film: Path, takes: int = 3, log=print, patient: bool = False, tick=lambda done, total: None) -> dict:
    """Record the voices, find the mouth shapes, cut the timeline, mix the sound."""
    play = screenplay.load(film / "screenplay.json")
    booth = film / "build" / "voice"
    total, done = len(list(screenplay.lines(play))), [0]
    count = threading.Lock()

    def heard(take: dict, line: dict) -> None:
        take["mouth"] = lipsync.cues(booth / take["wav"], line["text"])
        with count:
            done[0] += 1
            tick(done[0], total)

    recorded = voice.record(play, booth, takes, log, patient, heard)
    timeline = compile_timeline(play, recorded)
    sound = mix.build(timeline, booth, film / "build" / "audio" / "mix.wav")
    save_timeline(film, timeline)
    log(f"  {timeline['duration']:.1f}s  {sound['lufs']:.1f} LUFS  range {sound['lra']:.1f} LU  peak {sound['peak']:.1f} dBTP")
    return timeline


def save_timeline(film: Path, timeline: dict) -> None:
    (film / "build").mkdir(parents=True, exist_ok=True)
    part = film / "build" / "timeline.part"
    part.write_text(json.dumps(timeline, indent=1), encoding="utf-8")
    part.replace(film / "build" / "timeline.json")  # whole or not at all: the stage may be reading it


def animatic(film: Path) -> dict:
    """A timeline with estimated line lengths, to stage against before recording."""
    timeline = compile_timeline(screenplay.load(film / "screenplay.json"))
    save_timeline(film, timeline)
    return timeline


def animatic_if_changed(film: Path) -> None:
    """New marks or lines need a timeline before they can be drawn. Recorded lines that still fit are kept."""
    play, now = screenplay.load(film / "screenplay.json"), timeline_of(film)
    want = [(ln["id"], screenplay.spoken(ln["text"])) for _, ln in screenplay.lines(play)]
    marks = {b["mark"] for s in play["shots"] for b in s["beats"] if "mark" in b}
    if want != [(x["id"], x["text"]) for x in now["lines"]] or marks != set(now["marks"]) or [s["id"] for s in play["shots"]] != [s["id"] for s in now["shots"]]:
        animatic(film)


def voiceless(film: Path) -> bool:
    """Lines were recorded, but the timeline only has guesses in it: something stopped between the two. Mouths and captions would run away from the sound."""
    booth = film / "build" / "voice"
    if not (film / "build" / "timeline.json").exists():
        return False
    return any(not x.get("wav") and (booth / f"{x['id']}.wav").exists() for x in timeline_of(film)["lines"])


def timeline_of(film: Path) -> dict:
    path = film / "build" / "timeline.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else animatic(film)


def node(film: Path, *args: str, tick=None) -> None:
    """Run the renderer. `tick(done, total)` hears about every frame or still."""
    timeline_of(film)
    if tick is None and "--serve" in args:
        subprocess.run(["node", str(RENDERER), str(film), *args])
        return
    p = subprocess.Popen(["node", str(RENDERER), str(film), *args, "--progress"], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8")
    RUNNING.add(p)
    complaints: list[str] = []
    listen = threading.Thread(target=lambda: complaints.extend(p.stderr), daemon=True)
    listen.start()
    try:
        for line in p.stdout:
            found = re.match(r"@(\d+)/(\d+)", line)
            if found and tick:
                tick(int(found[1]), int(found[2]))
    finally:
        if p.poll() is None and sys.exc_info()[0]:
            p.terminate()
        p.wait()
        RUNNING.discard(p)
        listen.join(5)
    if p.returncode:
        raise RenderError("".join(complaints).strip()[-3000:] or "the renderer failed without a message")


def sheet(folder: Path, out: Path, columns: int = 4, width: int = 420, shots: list[Path] | None = None) -> Path:
    """Tile stills into one labelled contact sheet."""
    from PIL import Image, ImageDraw, ImageFont
    shots = shots or sorted(folder.glob("*.jpg"))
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
        ImageDraw.Draw(page).text((x + 8, y + height - 30), f"{float(path.stem):.2f}s", (255, 255, 255), font, stroke_width=3, stroke_fill=(0, 0, 0))
    page.save(out, quality=90)
    return out


def stills(film: Path, times: list[float], name: str = "stills", tick=None) -> Path:
    folder = film / "build" / name
    shutil.rmtree(folder, ignore_errors=True)
    node(film, "--stills", ",".join(f"{t:.3f}" for t in times), "--scale", "0.5", "--samples", "2", "--out", str(folder), tick=tick)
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


def render(film: Path, draft: bool = False, out: Path | None = None, log=print, tick=None, look: str | None = None) -> Path:
    """The whole film. Another `look` draws the same film in another art style, beside the first one."""
    if voiceless(film):
        log("  the recorded voices were not in the timeline; putting them back")
        perform(film, log=log)
    name = f"{film.name}-{look}" if look else film.name
    out = out or film / "build" / (f"draft-{look}.mp4" if draft and look else "draft.mp4" if draft else f"{name}.mp4")
    part = out.with_name(f".{out.stem}.{os.getpid()}-{threading.get_ident()}.part.mp4")  # a render that is stopped, or a second one in another window, must not spoil the film that is there
    sound = film / "build" / "audio" / "mix.wav"
    quality = ["--scale", "0.5", "--samples", "1", "--crf", "21"] if draft else ["--scale", "1", "--samples", "6"]
    try:
        node(film, *quality, *(["--look", look] if look else []), *(["--audio", str(sound)] if sound.exists() else []), "--out", str(part), tick=tick)
        part.replace(out)
    finally:
        part.unlink(missing_ok=True)
    log(f"  {out}")
    return out
