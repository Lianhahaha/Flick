"""Is anybody twitching? Reads where every arm is on every frame and finds the moments no body could move like."""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

JERK = 0.045  # body heights per frame that a joint's speed may change by, at 24 frames a second
SPIN = 32     # degrees an upper arm may turn about itself from one frame to the next


def twitches(frames: list[dict]) -> list[dict]:
    """Every joint that jumps between frames of the same picture. A cut hides a change, so cuts do not count."""
    out = []
    for a, b, c in zip(frames, frames[1:], frames[2:]):
        if not (a["shot"] == b["shot"] == c["shot"] and a["cut"] == b["cut"] == c["cut"]):
            continue
        for who in a["at"].keys() & b["at"].keys() & c["at"].keys():
            A, B, C = a["at"][who], b["at"][who], c["at"][who]
            for joint in ("foreL", "foreR", "handL", "handR", "shinL", "shinR", "footL", "footR"):
                if joint not in A:
                    continue
                jerk = math.dist([y - x for x, y in zip(A[joint], B[joint])], [y - x for x, y in zip(B[joint], C[joint])])
                if jerk > JERK:
                    out.append({"t": round(c["t"], 2), "shot": c["shot"], "who": who, "joint": joint, "by": round(jerk, 3)})
            for side in ("rollL", "rollR"):
                turn = math.degrees(2 * math.acos(min(1, abs(sum(x * y for x, y in zip(B[side], C[side]))))))
                if turn > SPIN:
                    out.append({"t": round(c["t"], 2), "shot": c["shot"], "who": who, "joint": side, "by": round(turn)})
    return out


if __name__ == "__main__":
    for path in sys.argv[1:]:
        frames = json.loads(Path(path).read_text(encoding="utf-8"))
        found = twitches(frames)
        print(f"{path}: {len(found)} twitches in {len(frames)} frames")
        for x in sorted(found, key=lambda x: -x["by"] / (SPIN if x["joint"].startswith("roll") else JERK))[:14]:
            print("  ", x)
