#!/usr/bin/env python3
"""Smoke-test the GPU art pipeline without generating anything.

    python scripts/art_check.py --comfy http://127.0.0.1:8188 --see-through C:\\tools\\see-through

Checks the ComfyUI HTTP API, the core nodes, the optional IP-Adapter/IC-Light/
ControlNet nodes, and a See-through checkout. Never installs or downloads.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

CORE = ("CheckpointLoaderSimple", "CLIPTextEncode", "KSampler", "VAEDecode", "SaveImage")
OPTIONAL = {
    "IP-Adapter": ("IPAdapter",),
    "IC-Light": ("ICLight",),
    "ControlNet": ("ControlNetApply", "ControlNetLoader"),
}


def get(url: str, timeout: float = 8.0) -> dict:
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--comfy", default="http://127.0.0.1:8188")
    ap.add_argument("--see-through", default="")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()
    base = args.comfy.rstrip("/")
    report: dict = {"comfy": base, "reachable": False, "nodes": 0, "core": {}, "optional": {}, "seeThrough": None}
    ok = True

    try:
        stats = get(base + "/system_stats")
        report["reachable"] = True
        report["system"] = stats.get("system", {})
        info = get(base + "/object_info", timeout=30)
        report["nodes"] = len(info)
        names = set(info)
        for node in CORE:
            report["core"][node] = node in names
            if node not in names:
                ok = False
        for label, prefixes in OPTIONAL.items():
            found = sorted(n for n in names if any(n.startswith(p) for p in prefixes))
            report["optional"][label] = found
        print(f"ok   comfyui   {base} ({len(names)} nodes)")
        for node, present in report["core"].items():
            print(f"{'ok  ' if present else 'FAIL'} core      {node}")
        for label, found in report["optional"].items():
            print(f"{'ok  ' if found else 'WARN'} {label:9} {', '.join(found) if found else 'not installed'}")
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        ok = False
        print(f"FAIL comfyui   {base}: {exc}")
        print("     start ComfyUI with --listen 127.0.0.1 --port 8188")

    if args.see_through:
        p = Path(args.see_through)
        exists = (p / "README.md").exists()
        report["seeThrough"] = {"path": str(p), "ok": exists}
        print(f"{'ok  ' if exists else 'FAIL'} see-through {p}")
        ok = ok and exists

    if args.json:
        print(json.dumps(report, indent=2))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
