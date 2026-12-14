"""Final sound: dialogue on top, music ducked beneath it, mastered for phones."""

from __future__ import annotations

import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from flick import score

SR = score.SR


def dialogue(timeline: dict, folder: Path) -> np.ndarray:
    import soundfile as sf
    from scipy.signal import resample_poly
    track = score.Track(timeline["duration"])
    for line in timeline["lines"]:
        if not line.get("wav"):
            continue
        audio, sr = sf.read(folder / line["wav"], dtype="float32")
        track.add(line["start"], resample_poly(audio, SR, sr), 10 ** (line.get("gain", 0) / 20) / 1.2 / np.cos(np.pi / 4))
    rng = np.random.default_rng(3)
    return score.reverb(track.data, 0.5, 0.07, rng, 5200)


def duck(voice: np.ndarray, depth_db: float, attack: float = 0.09, release: float = 0.5) -> np.ndarray:
    """Gain curve that dips under speech, opening just before each word."""
    hop = SR // 100
    frames = np.abs(voice).max(0)
    frames = frames[: len(frames) // hop * hop].reshape(-1, hop).max(1)
    open_, state = np.zeros(len(frames)), 0.0
    target = (frames > 0.02).astype(float)
    ahead = np.append(target[8:], np.zeros(8))  # 80 ms of look-ahead
    for i, want in enumerate(np.maximum(target, ahead)):
        state += (want - state) * (1 - np.exp(-0.01 / (attack if want > state else release)))
        open_[i] = state
    curve = 10 ** (-depth_db * open_ / 20)
    return np.interp(np.arange(voice.shape[1]), np.arange(len(curve)) * hop, curve)


def loudness(path: Path) -> dict[str, float]:
    log = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, text=True).stderr.split("Summary:")[-1]
    def grab(label):
        for row in log.splitlines():
            if row.strip().startswith(label):
                return float(row.split(":")[1].split()[0])
        return float("nan")
    return {"lufs": grab("I:"), "lra": grab("LRA:"), "peak": grab("Peak:")}


def build(timeline: dict, voice_dir: Path, out: Path) -> dict[str, float]:
    import soundfile as sf
    n = int(timeline["duration"] * SR)
    with ThreadPoolExecutor(3) as pool:
        voice, music, sound = (f.result()[:, :n] for f in (pool.submit(dialogue, timeline, voice_dir), pool.submit(score.compose, timeline), pool.submit(score.effects, timeline)))
    out.parent.mkdir(parents=True, exist_ok=True)
    for name, stem in (("voice", voice), ("music", music), ("sfx", sound)):
        sf.write(out.parent / f"stem-{name}.wav", np.clip(stem, -1, 1).T, SR, subtype="PCM_16")
    mix = voice * 1.25 + music * 0.95 * duck(voice, 7.5) + sound * 0.8 * duck(voice, 3)
    end = int(0.05 * SR)
    mix[:, -end:] *= np.linspace(1, 0, end)
    raw = out.with_suffix(".raw.wav")
    sf.write(raw, (mix / max(1, np.abs(mix).max())).T, SR, subtype="FLOAT")
    now = loudness(raw)
    # One fixed gain into a limiter. loudnorm's dynamic mode would flatten the
    # distance between the whisper and the roar, which is the drama.
    gain = -14 - now["lufs"]
    for _ in range(3):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af",
                        f"highpass=f=28,volume={gain:.2f}dB,alimiter=limit=0.80:attack=4:release=120:level=false",
                        "-ar", str(SR), "-c:a", "pcm_s16le", str(out)], check=True)
        done = loudness(out)
        if abs(done["lufs"] + 14) < 0.4:
            break
        gain += -14 - done["lufs"]
    raw.unlink()
    return done
