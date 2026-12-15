"""Render Pip's acts with a see-through background, for any backdrop colour.

    python flick/web/crew/make.py            every act
    python flick/web/crew/make.py write voice

Pip stands on a dark floor, then on a light one. What changes between the two is floor; what does not is Pip.
"""

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
from flick import produce  # noqa: E402

SIZE, FPS, FADE = 480, 24, 10
OUT = HERE.parent / "app" / "pip"


def frames(film: Path, start: float, end: float, tag: str) -> np.ndarray:
    out = film / f"{tag}.mp4"
    produce.node(film, "--from", str(start), "--to", str(end), "--out", str(out), "--scale", str(SIZE / 1080), "--samples", "4", "--captions", "0", "--crf", "6")
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(out), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, SIZE, SIZE, 3).astype(np.float32) / 255


def variant(root: Path, name: str, floor: str, plate: bool) -> Path:
    film = root / name
    shutil.copytree(HERE, film, ignore=shutil.ignore_patterns("build", "*.py", "__pycache__"))
    plan = json.loads((film / "staging.json").read_text())
    for s in plan["sets"].values():
        s["colors"] = {"wall": floor}
    timeline = produce.animatic(film)
    plan["plate"], plan["order"] = plate, [[s["id"], s["end"]] for s in timeline["shots"]]
    (film / "staging.json").write_text(json.dumps(plan))
    return film


def main(only: list[str]) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        dark, light, empty = (variant(Path(tmp), *a) for a in (("dark", "#000000", False), ("light", "#b8b8b8", False), ("empty", "#b8b8b8", True)))
        bare = variant(Path(tmp), "bare", "#000000", True)
        for shot in produce.timeline_of(dark)["shots"]:
            if only and shot["id"] not in only:
                continue
            a, b = frames(dark, shot["start"], shot["end"], "a"), frames(light, shot["start"], shot["end"], "b")
            floor = frames(empty, shot["start"], shot["start"] + 0.2, "c")[:1]
            shine = frames(bare, shot["start"], shot["start"] + 0.2, "c")[:1]  # even a black floor catches some light
            through = np.clip(((b - a) / np.maximum(floor - shine, 0.05)).mean(-1, keepdims=True), 0, 1)
            through = np.where(through > 0.97, 1, through)
            a = np.maximum(a - through * shine, 0)
            alpha = 1 - through
            # A shadow may reach the edge of the picture; let it fade there instead of being cut.
            edge = np.clip(np.minimum(np.arange(SIZE), np.arange(SIZE)[::-1]) / (SIZE * 0.07), 0, 1)
            solid = np.clip((alpha - 0.5) * 4, 0, 1)
            alpha = alpha * np.maximum(edge[None, None, :, None], solid)
            colour = np.clip(np.where(alpha > 0.004, a / np.maximum(alpha, 0.004), 0), 0, 1)
            film = np.concatenate([colour, alpha], -1)
            # The end melts into the beginning, so the act can go round and round.
            k = np.linspace(0, 1, FADE)[:, None, None, None]
            film[:FADE] = film[:FADE] * k + film[-FADE:] * (1 - k)
            raw = (film[:-FADE] * 255 + 0.5).astype(np.uint8).tobytes()
            given = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{SIZE}x{SIZE}", "-r", str(FPS), "-i", "-"]
            subprocess.run([*given, "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-crf", "30", "-b:v", "0", "-row-mt", "1", str(OUT / f"{shot['id']}.webm")], input=raw, check=True)
            middle = len(raw) // (SIZE * SIZE * 4) // 2
            subprocess.run([*given, "-vf", f"select=eq(n\\,{middle})", "-frames:v", "1", "-c:v", "libwebp", "-quality", "82", str(OUT / f"{shot['id']}.webp")], input=raw, check=True)
            print(shot["id"], (OUT / f"{shot['id']}.webm").stat().st_size // 1024, "KB", flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
