"""Download the voice models. Resumable; about 950 MB once."""

from __future__ import annotations

import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor

from flick.voice import MODELS, Chatterbox

HF = "https://huggingface.co"
KOKORO = f"{HF}/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main"
CHATTERBOX = f"{HF}/ResembleAI/chatterbox-turbo-ONNX/resolve/main"
WHISPER = f"{HF}/Systran/faster-whisper-base.en/resolve/main"
VOICES = ("am_onyx", "am_fenrir", "am_michael", "bm_george", "bm_fable", "bm_lewis", "af_heart", "af_bella", "af_nicole", "bf_emma")


def files() -> list[tuple[str, str]]:
    out = [(f"{KOKORO}/tokenizer.json", "kokoro/tokenizer.json"), (f"{KOKORO}/onnx/model_q8f16.onnx", "kokoro/model.onnx"),
           (f"{CHATTERBOX}/tokenizer.json", "chatterbox/tokenizer.json")]
    out += [(f"{KOKORO}/voices/{v}.bin", f"kokoro/voices/{v}.bin") for v in VOICES]
    for part in Chatterbox.PARTS:
        out += [(f"{CHATTERBOX}/onnx/{part}_q4.onnx{x}", f"chatterbox/{part}_q4.onnx{x}") for x in ("", "_data")]
    out += [(f"{WHISPER}/{n}", f"whisper/{n}") for n in ("config.json", "tokenizer.json", "vocabulary.txt", "model.bin")]
    return out


def fetch(job: tuple[str, str]) -> str | None:
    url, name = job
    target = MODELS / name
    if target.exists():
        return None
    target.parent.mkdir(parents=True, exist_ok=True)
    part = target.with_name(target.name + ".part")
    done = subprocess.run(["curl", "-sSfL", "--retry", "5", "--retry-all-errors", "--speed-limit", "500", "--speed-time", "60",
                           "-C", "-", "-o", str(part), url], capture_output=True, text=True)
    if done.returncode:
        return f"{name}: {done.stderr.strip()}"
    part.rename(target)
    print(f"  got {name}", flush=True)
    return None


def setup() -> int:
    for tool, why in (("curl", "downloads"), ("espeak-ng", "pronunciation"), ("ffmpeg", "audio and video")):
        if not shutil.which(tool):
            print(f"  missing: {tool} (needed for {why}); install it with your package manager")
            return 1
    with ThreadPoolExecutor(6) as pool:
        problems = [p for p in pool.map(fetch, files()) if p]
    for p in problems:
        print("  failed:", p)
    print("  voices ready" if not problems else "  run setup again to resume")
    return bool(problems)
