#!/usr/bin/env python3
"""Extract transparent PNG frames from rig-c sprite sheets.

`rigc render --sheet` writes one or more TexturePacker-style pages per animation.
The page is transparent when background slots are hidden; this script cuts every
frame back out at its authored source size and writes a small manifest the shot
code can read.

Usage:
    python scripts/rig_sheet.py <render-dir> <frames-dir>

<render-dir> is the directory passed to `rigc render --out`. It contains one
subdirectory per animation (`walk/`, `walk@24fps/`, `setup/`). The output is:

    <frames-dir>/manifest.json
    <frames-dir>/<animation>/f0000.png ...
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError as exc:  # pragma: no cover - a clear message beats a traceback
    raise SystemExit("Pillow is required: python -m pip install Pillow") from exc

SPEC = "flick-rig-frames/1"


def frame_index(key: str) -> int:
    """Read the trailing f0007 from a sheet key, whatever namespace precedes it."""
    tail = key.rsplit("/", 1)[-1]
    if not tail.startswith("f") or not tail[1:].isdigit():
        raise ValueError(f"sheet key has no frame index: {key}")
    return int(tail[1:])


def cut_page(page: dict, table: dict, set_dir: Path, out_dir: Path) -> int:
    image_path = page.get("image") or "sheet.png"
    sheet = Image.open(set_dir / image_path).convert("RGBA")
    frames = table.get("frames") or {}
    written = 0

    for key, entry in frames.items():
        box = entry["frame"]
        crop = sheet.crop((box["x"], box["y"], box["x"] + box["w"], box["y"] + box["h"]))
        if entry.get("rotated"):
            crop = crop.rotate(-90, expand=True)

        source = entry.get("sourceSize") or {"w": crop.width, "h": crop.height}
        canvas = Image.new("RGBA", (source["w"], source["h"]), (0, 0, 0, 0))
        sprite = entry.get("spriteSourceSize") or {"x": 0, "y": 0}
        canvas.paste(crop, (sprite.get("x", 0), sprite.get("y", 0)))
        canvas.save(out_dir / f"f{frame_index(key):04d}.png")
        written += 1

    return written


def process_set(set_dir: Path, frames_root: Path) -> dict | None:
    manifest_path = set_dir / "sheet-manifest.json"
    if not manifest_path.exists():
        return None

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    out_dir = frames_root / set_dir.name
    out_dir.mkdir(parents=True, exist_ok=True)

    written = 0
    for page in manifest.get("pages", []):
        table = json.loads((set_dir / page["table"]).read_text(encoding="utf-8"))
        written += cut_page(page, table, set_dir, out_dir)

    files = sorted(p.name for p in out_dir.glob("f*.png"))
    if written and written != len(files):
        raise SystemExit(f"{set_dir.name}: wrote {written} frames but found {len(files)}")

    size = manifest.get("sourceSize") or {}
    pivot = manifest.get("pivot") or {}
    return {
        "animation": manifest.get("animation") or set_dir.name,
        "fps": manifest.get("fps", 12),
        "duration": manifest.get("duration"),
        "sampled": manifest.get("sampled", len(files)),
        "size": [size.get("w"), size.get("h")],
        "pivot": pivot.get("canvasPx") or {},
        "anchor": pivot.get("anchor") or {},
        "hidden": manifest.get("hidden", []),
        "frames": [f"{set_dir.name}/{name}" for name in files],
        "count": len(files),
    }


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__.strip().splitlines()[0], file=sys.stderr)
        print("usage: rig_sheet.py <render-dir> <frames-dir>", file=sys.stderr)
        return 2

    render_dir = Path(sys.argv[1])
    frames_dir = Path(sys.argv[2])
    if not render_dir.is_dir():
        print(f"no render directory: {render_dir}", file=sys.stderr)
        return 2

    frames_dir.mkdir(parents=True, exist_ok=True)
    sets: dict[str, dict] = {}
    for child in sorted(render_dir.iterdir()):
        if not child.is_dir():
            continue
        item = process_set(child, frames_dir)
        if item:
            sets[child.name] = item

    if not sets:
        print(f"no sheet-manifest.json under {render_dir}", file=sys.stderr)
        return 1

    manifest = {"spec": SPEC, "sets": sets}
    (frames_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    total = sum(item["count"] for item in sets.values())
    print(f"wrote {total} frame(s) in {len(sets)} set(s) -> {frames_dir}")
    for name, item in sets.items():
        print(f"  {name}: {item['count']} frame(s) at {item['fps']} fps, {item['size'][0]}x{item['size'][1]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
