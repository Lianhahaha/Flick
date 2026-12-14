import json
from pathlib import Path

import pytest

from flick.timeline import compile_timeline, cue_time, spread_words

PLAY = json.loads((Path(__file__).resolve().parent.parent / "films/night-shift/screenplay.json").read_text(encoding="utf-8"))


def test_shots_are_contiguous_and_cut_on_frames():
    t = compile_timeline(PLAY)
    for a, b in zip(t["shots"], t["shots"][1:]):
        assert a["end"] == b["start"]
        assert a["end"] * t["fps"] == pytest.approx(round(a["end"] * t["fps"]), abs=0.01)
    assert t["frames"] == round(t["duration"] * t["fps"])


def test_a_longer_performance_moves_everything_after_it():
    before = compile_timeline(PLAY, {"l01": {"duration": 2.0}})
    after = compile_timeline(PLAY, {"l01": {"duration": 4.0}})
    assert cue_time(after, "eyes_soften") - cue_time(before, "eyes_soften") == pytest.approx(2.0)
    assert cue_time(after, "roar") - cue_time(before, "roar") == pytest.approx(2.0, abs=1 / 24)


def test_every_sound_cue_resolves():
    t = compile_timeline(PLAY)
    for cue in PLAY["sfx"]:
        assert 0 <= cue_time(t, cue["at"]) < t["duration"]
    with pytest.raises(KeyError):
        cue_time(t, "nope")


def test_words_fill_the_line():
    words = spread_words("She knew. She always knew.", 3.0)
    assert words[0]["start"] == 0 and words[-1]["end"] == pytest.approx(3.0)
    assert all(a["end"] == b["start"] for a, b in zip(words, words[1:]))
