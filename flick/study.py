"""Study a video that works: how it opens, how fast it talks, how long a picture lasts, how the camera moves.

Only how it is told is kept, as numbers. Never its story, its people, its pictures or its sound: a study teaches pace, and the film is still ours.
"""

from __future__ import annotations

import json
import re
import shutil
import statistics as st
import subprocess
import tempfile
from pathlib import Path

import numpy as np

W, H = 96, 160      # big enough to see a camera move, small enough to read a minute of film in a second
TILE = 32
LINK = re.compile(r"https?://\S+$")
PAUSE = 0.25        # seconds without a word that a listener notices


def facts(path: Path) -> dict:
    out = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height,avg_frame_rate:format=duration", "-of", "json", str(path)],
                                    capture_output=True, text=True, check=True, timeout=30).stdout)
    video = next((s for s in out["streams"] if s["codec_type"] == "video"), None)
    if not video:
        raise ValueError(f"{path.name} has no pictures in it")
    up, down = (video["avg_frame_rate"] + "/1").split("/")[:2]
    return {"seconds": round(float(out["format"]["duration"]), 2), "fps": float(up) / max(1.0, float(down)), "wide": video["width"] > video["height"],
            "sound": any(s["codec_type"] == "audio" for s in out["streams"])}


def frames(path: Path, fps: float) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vf", f"fps={fps},scale={W}:{H}", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], capture_output=True, check=True, timeout=300).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)


def cuts(pics: np.ndarray, fps: float) -> list[float]:
    """A cut is one step that is far larger than the steps around it; a fast camera has large steps on both sides."""
    small = pics[:, ::4, ::4].astype(np.float32) / 255
    step = np.abs(np.diff(small, axis=0)).mean((1, 2, 3))
    out, last = [], -1.0
    for i, x in enumerate(step):
        near = np.concatenate([step[max(0, i - 6):i], step[i + 1:i + 7]])
        t = (i + 1) / fps
        if x > .055 and x > 2.6 * (np.median(near) if len(near) else 0) and x >= near.max(initial=0) * .95 and t - last > .2:
            out.append(round(float(t), 3))
            last = t
    return out


def camera(pics: np.ndarray, fps: float) -> dict:
    """What the camera does in one shot, as shares of the picture a second: across, down, and in."""
    hop = max(1, round(fps / 6))
    gray = pics[::hop].mean(3, dtype=np.float32)
    still = {"move": "still", "speed": 0.0}
    if len(gray) < 2:
        return still
    rows, cols = H // TILE, W // TILE
    tiles = gray[:, :rows * TILE, :cols * TILE].reshape(-1, rows, TILE, cols, TILE).swapaxes(2, 3).reshape(len(gray), rows * cols, TILE, TILE)
    x0, y0 = np.tile((np.arange(cols) + .5) * TILE - W / 2, rows), np.repeat((np.arange(rows) + .5) * TILE - H / 2, cols)
    seen = np.fft.rfft2((tiles - tiles.mean((2, 3), keepdims=True)) * np.outer(np.hanning(TILE), np.hanning(TILE)))
    cross = seen[1:] * np.conj(seen[:-1])
    peak = np.fft.irfft2(cross / (np.abs(cross) + 1e-6), (TILE, TILE)).reshape(len(gray) - 1, rows * cols, -1)
    where, sure = peak.argmax(2), (peak.max(2) > .12) & (tiles[:-1].std((2, 3)) > 6)
    dy, dx = (np.where(v > TILE / 2, v - TILE, v) for v in (where // TILE, where % TILE))
    r2, moves = x0 ** 2 + y0 ** 2, []
    for x, y, ok in zip(dx, dy, sure):
        if ok.sum() >= 5:
            mx, my, out = np.median(x[ok]), np.median(y[ok]), ok & (r2 > 300)
            moves.append((mx / W, my / H, np.median(((x[out] - mx) * x0[out] + (y[out] - my) * y0[out]) / r2[out]) if out.any() else 0))
    if not moves:
        return still
    x, y, z = (float(v) * fps / hop for v in np.mean(moves, axis=0))
    name, size = max((("push in" if z > 0 else "pull out", abs(z)), ("pan", abs(x)), ("tilt", abs(y))), key=lambda v: v[1])
    return {"move": name if size > .025 else "still", "speed": round(size, 3)}


def words(path: Path) -> list[tuple[str, float, float]]:
    from flick.voice import MODELS
    from faster_whisper import WhisperModel
    local = MODELS / "whisper"
    ear = WhisperModel(str(local) if (local / "model.bin").exists() else "base.en", device="cpu", compute_type="int8", cpu_threads=4)
    # Hand over samples: faster-whisper's own reader breaks on newer PyAV.
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True, timeout=120).stdout
    parts, _ = ear.transcribe(np.frombuffer(raw, np.float32), word_timestamps=True, beam_size=1, vad_filter=False, condition_on_previous_text=False)
    return [(w.word.strip(), float(w.start), float(w.end)) for p in parts for w in p.words or [] if re.search(r"\w", w.word)]


def study(path: str | Path, title: str = "", views: int | None = None) -> dict:
    path = Path(path)
    f = facts(path)
    fps = min(30.0, f["fps"] or 30.0)
    pics = frames(path, fps)
    at = cuts(pics, fps)
    edges = [0.0, *at, len(pics) / fps]
    shots = [{"at": round(a, 2), "long": round(b - a, 2), **camera(pics[round(a * fps) + 1:round(b * fps) - 1], fps)} for a, b in zip(edges, edges[1:])]
    said = words(path) if f["sound"] else []
    longs = [s["long"] for s in shots]
    out = {"title": title or path.stem, "views": views, "seconds": f["seconds"], "shots": len(shots), "shot": round(st.median(longs), 2), "longest_shot": max(longs),
           "first_ten": sum(t < 10 for t in at), "moving": round(sum(s["move"] != "still" for s in shots) / len(shots), 2),
           "moves": {k: sum(s["move"] == k for s in shots) for k in ("push in", "pull out", "pan", "tilt", "still")}, "each": shots}
    if len(said) > 8:
        gaps = [b[1] - a[2] for a, b in zip(said, said[1:])]
        text = " ".join(w for w, _, _ in said)
        lines = [x for x in re.split(r"(?<=[.!?])\s+", text) if x]
        talk = said[-1][2] - said[0][1]
        starts = [w[1] for w in said]
        out |= {"first_word": round(said[0][1], 2), "words": len(said), "words_a_minute": round(len(said) / talk * 60), "pauses": sum(g > PAUSE for g in gaps), "longest_pause": round(max(gaps), 2),
                "words_a_line": round(len(said) / len(lines), 1), "on_the_word": round(sum(min(abs(t - s) for s in starts) < .15 for t in at) / max(1, len(at)), 2), "opens": lines[0][:160], "text": text}
    return out


def fetch(link: str, folder: Path) -> tuple[Path, str, int | None]:
    """A small copy to look at once. Needs yt-dlp, which people install themselves; nothing here gets past a sign-in."""
    tool = shutil.which("yt-dlp") or next((str(p) for p in [Path(__import__("sys").executable).parent / "yt-dlp"] if p.exists()), None)
    if not tool:
        raise ValueError("To study a link, install yt-dlp first (pip install yt-dlp), or give me the video file.")
    r = subprocess.run([tool, "-q", "--no-warnings", "--no-playlist", "--max-filesize", "200M", "--match-filter", "duration<=1200", "-f", "bv*[height<=900][ext=mp4]+ba[ext=m4a]/b[height<=900]/b", "--merge-output-format", "mp4",
                        "--print", "after_move:%(.{title,view_count,filepath})j", "-o", str(folder / "video.%(ext)s"), "--", link], capture_output=True, text=True, timeout=240)
    try:
        got = json.loads(r.stdout.strip().splitlines()[-1])
    except (IndexError, ValueError):
        raise ValueError("That link could not be opened: " + ((r.stderr.strip().splitlines() or ["it may be private, or longer than 20 minutes"])[-1])[:200]) from None
    return Path(got["filepath"]), str(got.get("title") or ""), got.get("view_count")


def look_at(source: str) -> dict:
    """A file or a link. A link is deleted again as soon as it is measured."""
    if LINK.match(source):
        with tempfile.TemporaryDirectory() as folder:
            path, title, views = fetch(source, Path(folder))
            return study(path, title, views)
    if not Path(source).is_file():
        raise ValueError(f"There is no video at {source}")
    return study(source)


def shared(found: list[dict]) -> dict:
    """What several videos have in common, as numbers to aim for."""
    def mid(key, digits=2):
        have = [x[key] for x in found if x.get(key) is not None]
        return round(st.median(have), digits) if have else None
    moves = {k: sum(x["moves"][k] for x in found) for k in found[0]["moves"]}
    return {"videos": len(found), "seconds": mid("seconds", 0), "first_word": mid("first_word"), "words_a_minute": mid("words_a_minute", 0), "longest_pause": mid("longest_pause"), "shot": mid("shot"),
            "first_ten": mid("first_ten", 0), "moving": mid("moving"), "words_a_line": mid("words_a_line", 1), "moves": moves}


def lesson(found: list[dict]) -> dict:
    """What is remembered of a study: the pace, and nothing of the story."""
    return {**shared(found), "titles": [str(x["title"])[:120] for x in found]}


def told_like(options: dict, usual: float) -> tuple[float, float | None]:
    """Words a second and seconds for a picture, from what was studied, inside what a voice and an eye can take."""
    s = options.get("study") or {}
    pace, shot = s.get("words_a_minute"), s.get("shot")
    return (min(4.3, max(2.4, pace / 60)) if pace else usual), (min(3.5, max(1.1, shot)) if shot else None)


def table(found: list[dict]) -> str:
    rows = [("video", "views", "length", "first word", "words/min", "pauses", "shot", "cuts in 10 s", "moving", "opens with")]
    for x in found:
        rows.append((x["title"][:34], f"{x['views']:,}" if x.get("views") else "", f"{x['seconds']:.0f} s", f"{x['first_word']} s" if "first_word" in x else "", str(x.get("words_a_minute", "")),
                     f"{x['pauses']}, longest {x['longest_pause']} s" if "pauses" in x else "", f"{x['shot']} s", str(x["first_ten"]), f"{x['moving']:.0%}", x.get("opens", "")[:90]))
    return "\n".join("| " + " | ".join(r) + " |" for r in [rows[0], ("---",) * len(rows[0]), *rows[1:]])
