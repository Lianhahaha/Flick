"""What the user chose, and what this machine has learned. Both live in .flick/ and are never committed."""

from __future__ import annotations

import json
import os
from pathlib import Path

HOME = Path(os.environ.get("FLICK_HOME") or Path(__file__).resolve().parent.parent / ".flick")


def read(name: str, default):
    try:
        return json.loads((HOME / name).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def write(name: str, value) -> None:
    HOME.mkdir(parents=True, exist_ok=True)
    part = HOME / (name + ".part")
    part.write_text(json.dumps(value, indent=1), encoding="utf-8")
    part.replace(HOME / name)


def load() -> dict:
    """{"agent": "claude", "models": {"claude": {"model": "opus", "effort": "low"}}, ...}"""
    return read("settings.json", {})


def save(**changes) -> dict:
    now = {**load(), **changes}
    write("settings.json", now)
    return now


def choice(backend: str) -> dict:
    return load().get("models", {}).get(backend, {})


def choose(backend: str, model: str | None, effort: str | None) -> None:
    now = load()
    save(agent=backend, models={**now.get("models", {}), backend: {"model": model, "effort": effort}})
