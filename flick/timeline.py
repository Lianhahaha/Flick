"""Compile a screenplay plus recorded lines into one absolute timeline.

The film's clock comes from the performance: each line lasts as long as its
recording, so picture, captions, lip-sync, music and effects cannot drift.
"""

from __future__ import annotations

import math
import re

from flick import foley
from flick.screenplay import ASPECTS, spoken

GAP = 0.28  # default breath after a line, in seconds


def bare(word: str) -> str:
    return re.sub(r"[\W_]", "", word.lower())


def estimate(text: str, pace: float | None = None) -> float:
    """Rough length of an unrecorded line, for animatics before the voice exists."""
    words = spoken(text)
    if pace:
        return max(0.4, len(words.split()) / pace)
    return max(0.6, len(words) / 14.5 + 0.22 * len(re.findall(r"[.,;:!?…—]", words)))


def compile_timeline(play: dict, takes: dict[str, dict] | None = None) -> dict:
    """takes maps line id to {"duration", "wav", "mouth", "words"}; missing ones are estimated."""
    takes = takes or {}
    fps = play.get("fps", 24)
    t = 0.0
    shots, said, marks = [], [], {}
    for shot in play["shots"]:
        start = t
        for beat in shot["beats"]:
            if "mark" in beat:
                marks[beat["mark"]] = round(t, 4)
            elif "hold" in beat:
                t += beat["hold"]
            else:
                line = beat["line"]
                take = takes.get(line["id"], {})
                length = take.get("duration") or estimate(line["text"], line.get("pace"))
                if line.get("of") and said:
                    t = said[-1]["end"]  # the same breath over a new picture: the cut waits for a whole frame, the voice does not
                said.append({
                    "id": line["id"], "shot": shot["id"], "over": bool(line.get("over")),
                    # A narrated line is heard over the picture: nobody on screen mouths it, turns to it or is cut to for it.
                    "speaker": line["speaker"] + "~over" if line.get("over") else line["speaker"], "voice": line["speaker"],
                    "text": spoken(line["text"]), "emotion": line.get("emotion", "neutral"),
                    "intensity": line.get("intensity", 0.5),
                    "gain": line.get("gain", 0.0), "caption": line.get("caption", True),
                    "start": round(t, 4), "end": round(t + length, 4),
                    "wav": take.get("wav"), "mouth": take.get("mouth", []),
                    "words": take.get("words") or spread_words(spoken(line["text"]), length),
                })
                t += length + line.get("after", GAP)
        # Cuts land on whole frames, or the first frame of a shot shows the last one.
        t = max(t, start + shot.get("min", 0))
        t = math.ceil(t * fps - 1e-6) / fps
        shots.append({
            "id": shot["id"], "start": round(start, 4), "end": round(t, 4),
            "mood": shot.get("mood", "silence"), "intensity": shot.get("intensity", 0.5),
        })
    width, height = ASPECTS[play.get("aspect", "9:16")]
    out = {
        "title": play["title"], "fps": fps, "width": width, "height": height,
        "look": {"blocks3d": "toy3d"}.get(look := play.get("look", "storybook3d"), look), "key": play.get("key", "D"),
        "duration": round(t, 4), "frames": round(t * fps),
        "told": play.get("format") == "world", "shots": shots, "lines": said, "marks": marks,
        "sfx": play.get("sfx", []), "theme": play.get("theme"),
    }
    return foley.add(play, out)


def spread_words(text: str, length: float) -> list[dict]:
    """Word times by letter count, with pauses weighted at punctuation."""
    words = text.split()
    weights = [len(w) + 1.5 + (3.0 if w[-1] in ",;:—" else 5.0 if w[-1] in ".!?…" else 0) for w in words]
    total = sum(weights) or 1
    t, out = 0.0, []
    for word, weight in zip(words, weights):
        end = t + length * weight / total
        out.append({"w": word, "start": round(t, 3), "end": round(end, 3)})
        t = end
    return out


def cue_time(timeline: dict, name: str) -> float:
    """Resolve a mark, line id or shot id to seconds."""
    if name in timeline["marks"]:
        return timeline["marks"][name]
    for group in ("lines", "shots"):
        for item in timeline[group]:
            if item["id"] == name:
                return item["start"]
    line, _, word = name.partition(":")
    for item in timeline["lines"]:
        if item["id"] == line and word:
            for w in item["words"]:
                if bare(w["w"]) == bare(word):
                    return round(item["start"] + w["start"], 4)   # words are timed from the start of their line
    raise KeyError(f"no mark, line or shot called '{name}'")
