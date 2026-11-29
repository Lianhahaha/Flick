"""Cut a synthetic rig-c sheet and check the transparent frame + manifest."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

PIL = pytest.importorskip("PIL")
from PIL import Image  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import rig_sheet  # noqa: E402


def test_cuts_transparent_frame_and_writes_manifest(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    set_dir = tmp_path / "render" / "walk"
    set_dir.mkdir(parents=True)
    frames_dir = tmp_path / "frames"

    sheet = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
    sheet.putpixel((2, 2), (255, 0, 0, 255))
    sheet.putpixel((3, 3), (0, 255, 0, 255))
    sheet.save(set_dir / "sheet.png")

    table = {
        "frames": {
            "walk/walk/f0000": {
                "frame": {"x": 0, "y": 0, "w": 4, "h": 4},
                "rotated": False,
                "trimmed": True,
                "spriteSourceSize": {"x": 1, "y": 1, "w": 4, "h": 4},
                "sourceSize": {"w": 8, "h": 8},
            }
        },
        "meta": {"image": "sheet.png"},
    }
    (set_dir / "sheet.json").write_text(json.dumps(table), encoding="utf-8")
    manifest = {
        "pages": [{"image": "sheet.png", "table": "sheet.json"}],
        "animation": "walk",
        "fps": 12,
        "duration": 0.083,
        "sampled": 1,
        "sourceSize": {"w": 8, "h": 8},
        "pivot": {"canvasPx": {"x": 4, "y": 8}, "anchor": {"x": 0.5, "y": 1}},
        "hidden": ["plate"],
    }
    (set_dir / "sheet-manifest.json").write_text(json.dumps(manifest), encoding="utf-8")

    item = rig_sheet.process_set(set_dir, frames_dir)
    assert item is not None
    assert item["count"] == 1 and item["animation"] == "walk"

    monkeypatch.setattr(sys, "argv", ["rig_sheet.py", str(tmp_path / "render"), str(frames_dir)])
    assert rig_sheet.main() == 0

    frame = Image.open(frames_dir / "walk" / "f0000.png").convert("RGBA")
    assert frame.size == (8, 8)
    assert frame.getpixel((0, 0))[3] == 0
    assert frame.getpixel((3, 3)) == (255, 0, 0, 255)
    assert frame.getpixel((4, 4)) == (0, 255, 0, 255)

    written = json.loads((frames_dir / "manifest.json").read_text(encoding="utf-8"))
    assert written["spec"] == "flick-rig-frames/1"
    assert written["sets"]["walk"]["frames"] == ["walk/f0000.png"]
