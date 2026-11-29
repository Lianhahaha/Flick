#!/usr/bin/env python3
"""Check the local toolchain for the rig-c / rigged-2d path.

    python scripts/rig_check.py [project]

Exit code 0 when Bun, rig-c, Pillow and FFmpeg are usable.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path


def run(cmd: list[str], cwd: Path | None = None) -> tuple[int, str]:
    try:
        p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=120)
        return p.returncode, (p.stdout + p.stderr).strip()
    except (OSError, subprocess.TimeoutExpired) as exc:
        return 127, str(exc)


def main() -> int:
    ok = True
    bun = shutil.which("bun")
    if not bun:
        print("FAIL bun       install Bun 1.4+ from https://bun.sh")
        ok = False
    else:
        code, out = run([bun, "--version"])
        version = out.splitlines()[0] if out else "?"
        match = re.match(r"(\d+)\.(\d+)", version)
        good = bool(match and (int(match.group(1)), int(match.group(2))) >= (1, 4))
        print(f"{'ok  ' if good else 'FAIL'} bun       {version} ({bun})")
        ok = ok and good

    code, out = run([bun or "bun", "x", "@rig-c/core", "--version"])
    first = out.splitlines()[0] if out else "no output"
    print(f"{'ok  ' if code == 0 else 'FAIL'} rigc      {first}")
    ok = ok and code == 0

    code, out = run([sys.executable, "-c", "import PIL; print(PIL.__version__)"])
    print(f"{'ok  ' if code == 0 else 'FAIL'} pillow    {out.splitlines()[0] if out else ''}")
    ok = ok and code == 0

    ffmpeg = shutil.which("ffmpeg")
    print(f"{'ok  ' if ffmpeg else 'WARN'} ffmpeg    {ffmpeg or 'not found (needed for the final MP4)'}")

    if len(sys.argv) > 1:
        project = Path(sys.argv[1]).resolve() / "build" / "rig"
        manifest = project / "frames" / "manifest.json"
        if manifest.exists():
            data = json.loads(manifest.read_text(encoding="utf-8"))
            sets = data.get("sets", {})
            print(f"ok   frames    {sum(s.get('count', 0) for s in sets.values())} frame(s) in {', '.join(sets) or 'none'}")
        else:
            print(f"info frames    no manifest yet: {manifest}")

    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
