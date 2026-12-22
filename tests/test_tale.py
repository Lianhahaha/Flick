import json

import numpy as np

from flick import director, screenplay, tale, timeline, voice

LINES = [("In my town you are not allowed to finish a song.", {}), ("If you do, the lighthouse looks at you.", {"emotion": "neutral", "mood": "dread"}), ("Weddings are very tense.", {"emotion": "playful", "mood": "wonder"}),
         ("My name is Ida. I'm eleven, and I clean the windows.", {"emotion": "proud"}), ("You took SIX YEARS?", {"who": "tom", "emotion": "anger", "mood": "action", "hold": 0.6}), ("Weddings are still very tense.", {"emotion": "relief"})]


def a_tale():
    return {"title": "The Last Note", "logline": "x", "turn": "y", "places": {"town": "a town"},
            "characters": {"ida": {"name": "Ida", "role": "a girl", "looks": "red coat", "teller": True, "voice": {"ref": "bf_lily", "pitch": 2}}, "tom": {"name": "Tom", "role": "her brother", "voice": {"ref": "am_puck"}}},
            "lines": [{"id": f"l{i}", "part": "life", "text": t, "emotion": "deadpan", "see": "Ida stands in front of the huge lighthouse", "place": "town", "outside": True, **more} for i, (t, more) in enumerate(LINES)]}


def test_a_tale_becomes_a_screenplay_with_one_picture_for_every_line():
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    assert screenplay.validate(play) == []
    assert len(play["shots"]) == len(LINES) and play["characters"]["ida"]["narrator"]
    said = tale.told(play)
    assert [x["speaker"] for x in said if not x.get("over")] == ["tom"]
    clock = timeline.compile_timeline(play)
    gaps = [b["start"] - a["end"] for a, b in zip(clock["lines"], clock["lines"][1:])]
    assert max(gaps[:3]) < 0.1 and gaps[4 - 0] > 0.55  # it does not wait, except where it was told to
    moods = [s["mood"] for s in play["shots"]]
    assert sum(a != b for a, b in zip(moods, moods[1:])) <= 2  # the music does not change with every sentence


def test_what_makes_a_tale_weak_is_counted():
    raw = a_tale()
    raw["lines"][0]["text"] = "Hello, have you ever thought about what it would be like if there was something strange about the songs in a town?"
    raw["lines"][-1]["text"] = "Everybody went home."
    notes = " ".join(map(str, tale.lint({**tale.compile_play(raw, {}), "aim": 300})))
    for word in ("greeting", "nothing back", "something strange", "there is room for", "hardly any numbers"):
        assert word in notes


def test_a_broken_tale_is_not_a_screenplay():
    assert tale.compile_play({"lines": "no"}, {}) == {} and tale.choose({"ideas": "none"}) is None
    assert tale.choose({"ideas": [{"rule": "a"}, {k: "x" for k in ("rule", "cost", "life", "change", "truth", "last")}], "best": 0})["cost"] == "x"


def test_a_story_told_at_speed_keeps_its_sound_and_loses_its_pauses():
    t = np.arange(voice.SR) / voice.SR
    tone = (0.3 * np.sin(2 * np.pi * 220 * t)).astype(np.float32)
    slow = np.concatenate([tone, np.zeros(voice.SR, np.float32), tone])
    fast = voice.hurry(slow, "one two three four five", 3.1)
    assert len(fast) < 0.62 * len(slow)
    spectrum = np.abs(np.fft.rfft(fast))
    assert abs(np.argmax(spectrum) * voice.SR / len(fast) - 220) < 4
    assert json.dumps(director.formats.get(None).name) == '"world"'


def test_pictures_that_do_not_move_or_repeat_are_noticed():
    from flick import staging
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    dull = {"cast": {"ida": {"kind": "person"}}, "sets": {"town": {"kind": "land", "light": "day"}}, "shots": {s["id"]: {"set": "town", "camera": {"on": "ida", "size": "medium"}, "actors": {"ida": {"pos": [0, 0]}}} for s in play["shots"]}}
    said = " ".join(map(str, staging.lint(dull, play)))
    for word in ("same picture", "nothing happens", "a mood", "nothing was built", "nobody lives here", "one light"):
        assert word in said
    told = director.script_for_director(play)
    assert "SEE: Ida stands" in told and "tom says out loud" in told and "a town" in told
    assert "one shot is one line" in director.staging_guide(play)


def test_a_plan_of_the_wrong_shape_is_sent_back_and_not_fatal():
    from flick import staging
    play = tale.compile_play(a_tale(), {})
    ropes = {"id": "ropes", "kind": "model", "at": [0, 0], "parts": [{"shape": "rope", "to": [0, 9, 0]}]}
    plan = {"cast": {"ida": {"kind": "person"}}, "sets": {"town": {"kind": "land", "props": [ropes]}}, "shots": {s["id"]: {"set": "town", "props": {"ropes": {"parts": [{"name": "a"}]}}} for s in play["shots"]}}
    said = " ".join(map(str, staging.validate(plan, play)))
    assert "a rope needs" in said and "is an object" in said
    plan["sets"]["town"]["props"] = [["what"]]
    assert "wrong shape" in str(staging.validate(plan, play)[0])


def test_the_director_walks_round_the_sets_before_filming():
    from flick import staging
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    lever = {"id": "lever", "kind": "model", "at": [0, -30], "parts": [{"name": "arm", "shape": "box", "size": 3}]}
    small, plan = director.recce_of({"cast": {"ida": {"kind": "person"}, "tom": {"kind": "person"}}, "sets": {"town": {"kind": "land", "props": [lever]}, "attic": {"kind": "room"}}}, play)
    assert staging.validate(plan, small) == []
    assert set(plan["shots"]) == {"cast1", "set1", "set1street", "set1model1", "set2"}
    plan["shots"]["set1"]["camera"] = {"on": "lever.leg", "behind": "nobody"}
    said = " ".join(map(str, staging.validate(plan, small)))
    assert "no part named 'leg'" in said and "'nobody' is not" in said
