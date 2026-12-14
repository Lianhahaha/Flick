"""Mouth shapes for a recorded line: Rhubarb when installed, loudness otherwise."""

from __future__ import annotations

import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np

from flick.screenplay import spoken

BIN = Path(__file__).resolve().parent.parent / "voice" / "bin" / "rhubarb"


def rhubarb() -> str | None:
    for name in ("rhubarb", "rhubarb.exe"):
        for path in sorted(BIN.glob(f"*/{name}")):
            return str(path)
    return shutil.which("rhubarb")


def cues(wav: Path, text: str = "") -> list[dict]:
    """[{start, end, value}] with Rhubarb's letters: A shut, B-D opening, E/F round, X rest."""
    cache = wav.with_suffix(".mouth.json")
    if cache.exists() and cache.stat().st_mtime >= wav.stat().st_mtime:
        return json.loads(cache.read_text(encoding="utf-8"))
    tool = rhubarb()
    found = from_rhubarb(tool, wav, text) if tool else from_loudness(wav)
    cache.write_text(json.dumps(found), encoding="utf-8")
    return found


def from_rhubarb(tool: str, wav: Path, text: str) -> list[dict]:
    # The phonetic recogniser opens the mouth at the same moments as the dictionary one, six times sooner.
    with tempfile.TemporaryDirectory() as tmp:
        script = Path(tmp) / "line.txt"
        script.write_text(spoken(text), encoding="utf-8")
        done = subprocess.run([tool, "-q", "-f", "json", "-r", "phonetic", "--extendedShapes", "GHX", "-d", str(script), str(wav)],
                              capture_output=True, text=True)
    return json.loads(done.stdout)["mouthCues"] if done.returncode == 0 else from_loudness(wav)


def from_loudness(wav: Path, step: float = 1 / 24) -> list[dict]:
    import soundfile as sf
    audio, sr = sf.read(wav, dtype="float32")
    hop = max(1, int(sr * step))
    level = np.array([np.sqrt(np.mean(audio[i:i + hop] ** 2)) for i in range(0, len(audio), hop)])
    level = level / max(float(np.percentile(level, 95)), 1e-5)
    return [{"start": round(i * step, 3), "end": round((i + 1) * step, 3),
             "value": "X" if v < .06 else "B" if v < .3 else "C" if v < .7 else "D"} for i, v in enumerate(level)]
