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


def test_two_renders_of_one_film_never_share_a_file(tmp_path, monkeypatch):
    from pathlib import Path

    from flick import produce
    parts = []

    def node(film, *args, tick=None):
        part = Path(args[args.index("--out") + 1])
        part.write_text(str(len(parts)))
        parts.append(part)
        if len(parts) == 1:  # somebody presses the button again in another process while the first is still drawing
            with monkeypatch.context() as m:
                m.setattr(produce.os, "getpid", lambda: -1)
                produce.render(film, log=lambda *_: None)
    monkeypatch.setattr(produce, "node", node)
    (tmp_path / "build").mkdir()
    out = produce.render(tmp_path, log=lambda *_: None)
    assert parts[0] != parts[1] and out.read_text() == "0" and list((tmp_path / "build").iterdir()) == [out]


def test_a_film_that_lost_its_recorded_timing_gets_it_back_before_it_is_drawn(tmp_path, monkeypatch):
    import json

    from flick import produce
    (tmp_path / "build/voice").mkdir(parents=True)
    line = {"id": "l1", "speaker": "a", "text": "Hello there.", "wav": None}
    (tmp_path / "build/timeline.json").write_text(json.dumps({"lines": [line]}))
    assert not produce.voiceless(tmp_path)  # nothing recorded yet: a guess is all there is
    (tmp_path / "build/voice/l1.wav").write_bytes(b"x")
    done = []
    monkeypatch.setattr(produce, "perform", lambda film, **_: done.append("voices"))
    monkeypatch.setattr(produce, "node", lambda film, *a, **_: (done.append("draw"), open(a[-1], "w").close()))
    produce.render(tmp_path, log=lambda *_: None)
    assert done == ["voices", "draw"]
    (tmp_path / "build/timeline.json").write_text(json.dumps({"lines": [{**line, "wav": "l1.wav"}]}))
    assert not produce.voiceless(tmp_path)


def test_a_told_line_keeps_the_mouth_and_the_name_of_whoever_tells_it():
    play = {"title": "t", "shots": [{"id": "s1", "beats": [{"line": {"id": "l1", "speaker": "bea", "over": True, "text": "I ran."}}]}]}
    line = compile_timeline(play, {"l1": {"duration": 1.0, "mouth": [{"start": 0, "end": 1, "value": "D"}]}})["lines"][0]
    assert line["voice"] == "bea" and line["over"] and line["mouth"][0]["value"] == "D"   # the stage moves this mouth
