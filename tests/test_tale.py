import json

import numpy as np
import pytest

from flick import director, screenplay, staging, tale, timeline, voice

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
    assert max(gaps[:3]) <= tale.REST + .04 and gaps[4 - 0] > 0.55  # a breath, a rest where the story turns, and longer only where it was told to
    assert all(x["pace"] == tale.PACE for x in said)
    assert all(x["pace"] == tale.EASY for x in tale.told(tale.compile_play(a_tale(), {"calm": True})))   # unless the brief asks for somebody calm
    assert tale.CALMLY.search("told slowly by an old man") and tale.CALMLY.search("a calm voice") and not tale.CALMLY.search("a slow turtle talks to the moon")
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
    fast = voice.hurry(slow, "one two three four five", 3.9)
    assert len(fast) < 0.70 * len(slow) and len(fast) >= 2.2 * voice.SR / 1.13   # the silence goes, the words are not squeezed
    calm = voice.hurry(slow, "one two three four five", 2.75)   # somebody calm keeps the pause, and is hardly stretched
    assert .55 * len(slow) < len(calm) and len(calm) > 1.1 * len(fast)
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


def test_a_livelier_voice_goes_further_and_takes_as_long():
    t = np.arange(int(voice.SR * 1.4)) / voice.SR
    f0 = 180 * 2 ** (3 * np.sin(2 * np.pi * 1.1 * t) / 12)
    phase = 2 * np.pi * np.cumsum(f0) / voice.SR
    said = sum(np.sin(k * phase) / k for k in range(1, 9)).astype(np.float32) * .2
    more = voice.liven(said, 1.4)
    a, b = voice.voiceprint(said, "one two"), voice.voiceprint(more, "one two")
    assert len(more) == len(said) and b["move"] > 1.2 * a["move"]
    assert abs(12 * np.log2(b["pitch"] / a["pitch"])) < .8


def test_a_cut_can_wait_for_a_word():
    from flick import staging
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    ids = [s["id"] for s in play["shots"]]
    plan = {"cast": {"ida": {"kind": "person"}, "tom": {"kind": "person"}}, "sets": {"town": {"kind": "land", "light": "day"}},
            "shots": {i: {"set": "town", "actors": {"ida": {"pos": [0, 0]}, "tom": {"pos": [1, 0]}}, "camera": [{"on": "ida", "size": "wide"}, {"at": "l01:finish", "on": "tom"}] if i == "s01" else {"on": "ida", "size": "wide"}} for i in ids}}
    assert staging.validate(plan, play) == []
    clock = timeline.compile_timeline(play)
    word = next(w for w in clock["lines"][0]["words"] if w["w"] == "finish")
    assert timeline.cue_time(clock, "l01:Finish") == word["start"] == director.when(clock, clock["shots"][0], "l01:finish")
    later = next(l for l in clock["lines"] if l["start"] > 1)   # a word is timed from the start of its line, a film from its first picture
    assert timeline.cue_time(clock, f"{later['id']}:{later['words'][0]['w']}") == pytest.approx(later["start"] + later["words"][0]["start"], abs=1e-3)
    plan["shots"]["s01"]["camera"][1]["at"] = "l01:begin"
    assert "'begin' is not in l01" in str(staging.validate(plan, play)[0])


def test_somebody_on_the_ground_is_seen_from_above_in_the_second_picture_too():
    from flick import staging
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    plan = {"cast": {}, "sets": {"town": {}}, "shots": {s["id"]: {"actors": {"ida": {}}, "camera": {"on": "ida", "size": "wide", "height": "top"}} for s in play["shots"]}}
    cams = [c for s in staging.keep_cutting(plan, play)["shots"].values() if isinstance(s["camera"], list) for c in s["camera"]]
    assert cams and all(c["height"] == "top" for c in cams)


def test_a_long_line_gets_a_second_picture_and_only_once():
    from flick import staging
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    plan = {"cast": {}, "sets": {"town": {}}, "shots": {s["id"]: {"actors": {"ida": {}}, "camera": {"on": "ida", "size": "wide"}} for s in play["shots"]}}
    plan["shots"]["s04"]["camera"]["move"] = "static"
    once = json.dumps(staging.keep_cutting(plan, play))
    assert once == json.dumps(staging.keep_cutting(json.loads(once), play))
    shots = json.loads(once)["shots"]
    assert len(shots["s01"]["camera"]) == 2 and shots["s01"]["camera"][1]["at"].startswith("l01:") and shots["s01"]["camera"][1]["size"] != "wide"
    assert isinstance(shots["s03"]["camera"], dict) and isinstance(shots["s04"]["camera"], dict)  # four words are one picture; a held one is held


def test_a_story_has_to_turn():
    raw = a_tale()
    assert "no line turns the story" in " ".join(map(str, tale.lint(tale.compile_play(raw, {}))))
    raw["lines"][3]["twist"] = True
    assert "turns" not in {n.where for n in tale.lint(tale.compile_play(raw, {}))}


def test_a_film_comes_with_the_words_to_post_it_with():
    raw = {**a_tale(), "post": {"title": "Nobody May Finish A Song\n 🎵", "about": "x", "tags": ["#short film", "songs", "songs", 4, "  "]}}
    assert tale.compile_play(raw, {})["post"] == {"title": "Nobody May Finish A Song 🎵", "about": "x", "tags": ["shortfilm", "songs"]}
    assert "post" not in tale.compile_play({**raw, "post": "no"}, {})


def test_words_that_captions_turn_into_slurs_are_sent_back():
    play = tale.compile_play({**a_tale(), "lines": [*a_tale()["lines"], {"id": "l9", "part": "after", "text": "And the mountain sniggers.", "emotion": "deadpan", "see": "x", "place": "town"}]}, {"look": "toy3d"})
    assert any("captions" in n.message for n in tale.lint(play))


def test_the_instruments_of_a_world_are_checked():
    from flick import staging
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    ids = [s["id"] for s in play["shots"]]
    shot = {"set": "town", "actors": {"ida": {"pos": [0, 0]}}, "camera": {"on": "ida", "size": "medium"}}
    plan = {"cast": {"ida": {"kind": "person"}, "tom": {"kind": "person"}}, "sets": {"town": {"kind": "hall"}}, "shots": {i: dict(shot) for i in ids}}
    plan["shots"][ids[0]] |= {"tint": [{"color": "#ff5a4d", "beat": True}], "powers": [{"kind": "circle", "from": "ida", "count": 16}, {"kind": "pillar", "from": "ida"}],
                              "graphics": [{"kind": "panel", "text": "BILL", "lines": ["one", {"text": "two", "done": True}], "tone": "gold"}, {"kind": "meter", "text": "HEAT", "start": 0, "value": 80},
                                           {"kind": "shout", "text": "CLANG!"}, {"kind": "count", "text": "x3"}, {"kind": "emote", "name": "sweat", "on": "ida"}]}
    assert [str(n) for n in staging.validate(plan, play) if n.level == "error"] == []
    plan["shots"][ids[0]] |= {"tint": "red", "graphics": [{"kind": "emote", "name": "sweat", "on": "tom"}, {"kind": "emote", "name": "joyful", "on": "ida"}, {"kind": "panel", "tone": "gold"}, {"kind": "meter", "value": "lots"}]}
    wrong = " ".join(str(n) for n in staging.validate(plan, play) if n.level == "error")
    for word in ("a tint is a colour", "beside the head of an actor", "joyful", "a panel needs 'text'", "are numbers"):
        assert word in wrong, wrong


def a_climb(**more):
    talk = [("Stop right there.", "tom"), ("I am standing still.", "ida"), ("Then stand somewhere else.", "tom"), ("Seven coins.", "ida"), ("Two.", "tom"), ("Five coins and the hat.", "ida")]
    told = ["In this city, everybody is born with a lamp, but mine has never once gone out.", "It goes dark when you lie, so nobody would hire me.", "I needed 40 coins before the gate shut at six."]
    line = lambda text, who=None, part="try": {"part": part, "text": text, "emotion": "neutral", "see": "Ida and Tom argue at the iron gate.", "place": "gate", **({"who": who} if who else {})}
    return {**a_tale(), "shape": "climb", "lines": [*[line(t, part="world") for t in told], *[line(t, w) for t, w in talk], line("And then the gate opened by itself.", part="door")], "next": "Whoever opened the gate", **more}


def test_a_climb_is_people_talking_and_may_end_on_an_open_door():
    play = tale.compile_play(a_climb(), {"look": "toy3d"})
    assert play["shape"] == "climb" and play["next"] and screenplay.validate(play) == []
    assert tale.longest(tale.told(play)) == 6
    notes = " ".join(map(str, tale.lint(play)))
    assert "aloud" not in notes and "brings nothing back" not in notes and "who is telling this" not in notes
    quiet = a_climb()
    quiet["lines"] = [{k: v for k, v in x.items() if k != "who"} for x in quiet["lines"][:-2]] + [{**quiet["lines"][-1], "who": "tom", "text": "No."}, {**quiet["lines"][-1], "who": "ida", "text": "Yes."}]
    assert "a climb is a third to a half talk" in " ".join(map(str, tale.lint(tale.compile_play(quiet, {}))))
    assert "climb" not in tale.compile_play(a_tale(), {})["shape"]  # what does not say is a place with a rule, as before


def test_the_writer_and_the_director_each_read_their_half():
    writer, stage = director.better("writer"), director.better("director")
    assert "Ping-pong" in writer and "instruments" not in writer
    assert "instruments" in stage and "Ping-pong" not in stage
    assert writer in director.tale_guide() and "Not bland" in director.tale_guide() and stage in director.staging_guide({"format": "world", "look": "toy3d"}) and stage not in director.staging_guide({"format": "explainer"})
    assert '"part": "world|want' in tale.draft_task({"shape": "climb"}, "x", 300) and '"part": "rule|life' in tale.draft_task({"rule": "x"}, "x", 300)


def test_the_next_part_knows_what_happened(tmp_path, monkeypatch):
    last = tale.compile_play(a_climb(), {"look": "toy3d"})
    told = tale.recap(last)
    for word in ("Whoever opened the gate", "Tom: Two.", '"ida"', "bf_lily" if "bf_lily" in json.dumps(last) else "voice", '"climb" again'):
        assert word in told
    monkeypatch.setattr(director, "ROOT", tmp_path)
    old, new = tmp_path / "films" / "one", tmp_path / "films" / "two"
    for film in (old, new):
        (film / "build").mkdir(parents=True)
    (old / "staging.json").write_text("{}")
    (new / "build" / "idea.json").write_text(json.dumps({"options": {"after": "one"}}))
    assert director.part_before(new) == old and director.part_before(old) is None
    (new / "build" / "idea.json").write_text(json.dumps({"options": {"after": "../../gone"}}))
    assert director.part_before(new) is None


def test_a_room_is_known_by_what_is_at_its_far_end():
    from flick import staging
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    plan = {"cast": {"ida": {"kind": "person"}, "tom": {"kind": "person"}}, "sets": {"cell": {"kind": "hall", "back": "arch", "torches": True}},
            "shots": {s["id"]: {"set": "cell", "actors": {"ida": {"pos": [0, 0]}}, "camera": {"on": "ida", "size": "full"}} for s in play["shots"]}}
    assert not [n for n in staging.validate(plan, play) if n.level == "error"]
    plan["sets"]["cell"]["back"] = "fireplace"
    assert "fireplace" in " ".join(map(str, staging.validate(plan, play)))


def test_dull_lines_are_said_better_only_where_a_reader_prefers_them():
    play = tale.compile_play(a_climb(), {"look": "toy3d"})
    ids = [x["id"] for x in tale.told(play)]
    asked = tale.liven_task(play, "GUIDE")
    assert asked.startswith("GUIDE") and all(k in asked for k in ids)
    better = {"lines": {ids[0]: {"text": "Everybody here has a lamp. Mine is the only one that tells on me.", "emotion": "proud", "see": "Ida hides a glowing lamp under her coat."},
                        ids[1]: {"text": "So nobody hires me."}, ids[2]: {"text": "word " * 40}, ids[3]: "no", "l99": {"text": "Who?"}}}
    seen = []

    def reader(prompt):  # always likes A, whichever that is
        seen.append(prompt)
        return {ids[0]: "A", ids[1]: "A"}
    new, taken, offered = tale.liven(play, better, reader)
    assert (taken, offered) == (1, 5) and "Mine is the only one" in seen[0] and "l99" not in seen[0]
    said = {x["id"]: x for x in tale.told(new)}
    assert said[ids[0]]["text"] == tale.told(play)[0]["text"] and said[ids[1]]["text"] == "So nobody hires me."
    every, taken, _ = tale.liven(play, better)  # in a hurry nobody is asked
    assert taken == 2 and tale.told(every)[0]["emotion"] == "proud" and every["shots"][0]["action"].startswith("Ida hides")
    assert "lamp" in tale.told(play)[0]["text"] and screenplay.validate(every) == []
    assert tale.liven(play, {}, reader)[0] == play and tale.liven(play, better, lambda p: {})[1] == 0


def test_a_camera_may_look_past_somebody_and_sameness_is_counted():
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    ids = [s["id"] for s in play["shots"]]
    shot = {"set": "town", "actors": {"ida": {"pos": [0, 0]}, "tom": {"pos": [2, 0]}}}
    plan = {"cast": {"ida": {"kind": "person"}, "tom": {"kind": "person"}}, "sets": {"town": {"kind": "hall"}}, "shots": {i: {**shot, "camera": {"on": "ida", "past": "tom", "move": "rack"}} for i in ids}}
    assert [str(n) for n in staging.validate(plan, play) if n.level == "error"] == []
    for wrong in ({"on": "ida", "past": "ida"}, {"on": ["ida", "tom"], "past": "tom"}, {"on": "ida", "move": "rack"}, {"on": "ida", "past": "nobody"}):
        plan["shots"][ids[0]]["camera"] = wrong
        assert any(n.level == "error" for n in staging.validate(plan, play)), wrong
    dull = {"on": "ida", "size": "medium", "move": "push"}
    plan["shots"] = {i: {**shot, "camera": [dict(dull), {**dull, "angle": 20}, {**dull, "angle": -20}]} for i in ids}
    notes = " ".join(map(str, staging.lint_pictures(plan, play)))
    for word in ("do the same thing, a push", "straight in front", "plain mediums"):
        assert word in notes
    for n, i in enumerate(ids):
        plan["shots"][i]["camera"] = [{"on": "ida", "size": "close", "past": "tom", "move": "push"}, {"on": "tom", "size": "wide", "height": "low", "move": ("pull", "crash", "static")[n % 3]}, {"on": "ida", "size": "face", "height": "high", "move": "jolt"}]
    notes = " ".join(map(str, staging.lint_pictures(plan, play)))
    assert "same thing" not in notes and "straight in front" not in notes and "plain mediums" not in notes


def a_talker():
    """The same place, told by somebody and not summed up."""
    told = [("In my town you're not allowed to finish a song, // and I know how that sounds, // but if you do, the lighthouse turns round and looks at you.", {"emotion": "nervous", "see": ["Ida stands in front of the huge lighthouse", "Ida pulls a face at us", "the lamp swings round onto a man"]}),
            ("I'm Ida, I'm eleven, and I clean the windows up there, // which is 4 coins a week, so I'm not complaining.", {"emotion": "proud", "twist": True}),
            ("So I opened the little door at the back, // because honestly, who wouldn't, and there was my brother Tom on a folding chair.", {"emotion": "wonder", "hold": .5})]
    row = [("Six years?", "tom", "anger"), ("I didn't know there was a door!", "ida", "shock"), ("It's written on it. It says door.", "tom", "sarcastic"), ("I was five, Tom!", "ida", "pleading")]
    end = [("[sigh] Anyway, we're allowed to finish songs now, // and it's still awful, because he does all the verses.", {"emotion": "amused"})]
    return {**a_tale(), "lines": [*[{"part": "life", "text": t, "place": "town", "see": "Ida climbs the stairs with a bucket", **m} for t, m in told], *[{"part": "look", "text": t, "who": w, "emotion": e, "see": "Ida and Tom argue in the lamp room", "place": "lamp"} for t, w, e in row],
                                  *[{"part": "after", "text": t, "place": "town", "see": "the whole pier sings along badly", **m} for t, m in end]]}


def test_a_thought_runs_on_while_the_pictures_change():
    play = tale.compile_play(a_talker(), {"look": "toy3d"})
    assert screenplay.validate(play) == []
    ids = [x["id"] for x in tale.told(play)]
    assert ids[:5] == ["l01", "l01b", "l01c", "l02", "l02b"] and [x.get("of") for x in tale.told(play)][:4] == [None, "l01", "l01", None]
    assert play["shots"][1]["action"] == "Ida pulls a face at us" and play["shots"][4]["action"] == "Ida climbs the stairs with a bucket"
    clock = timeline.compile_timeline(play)["lines"]
    assert clock[1]["start"] == clock[0]["end"] and clock[2]["start"] == clock[1]["end"]   # not a hair of silence inside a sentence
    assert clock[5]["start"] - clock[4]["end"] >= tale.REST - .01                          # but a rest after the thought that turns the story
    whole = tale.thoughts(play)
    assert len(whole) == 8 and whole[0]["text"].startswith("In my town") and "//" not in tale.aloud(play) and "//" in tale.marked(play)
    assert tale.longest(whole) == 4
    assert len(voice.passages(tale.told(play))[0]) == 3
    assert tale.pieces("one two // [sigh] // three four five // six") == ["one two [sigh]", "three four five six"]
    assert tale.spread("Nobody told me that, and I was standing right there", 2) == ["Nobody told me that,", "and I was standing right there"] and tale.spread("No.", 3) == []


def test_a_summary_is_told_from_somebody_talking():
    clipped = a_tale()
    clipped["lines"] = [{**clipped["lines"][0], "text": t, "emotion": "proud"} for t in ("I am small.", "The river rose.", "The clerk grew six metres.", "He got stuck in the door.", "I had a plan.", "It failed.")]
    wrong = {n.where for n in tale.lint(tale.compile_play(clipped, {}))}
    fine = {n.where for n in tale.lint(tale.compile_play(a_talker(), {}))}
    assert {"summary", "voice"} <= wrong and not {"summary", "voice", "aloud"} & fine


def test_new_words_for_a_thought_keep_its_pictures():
    play = tale.compile_play(a_talker(), {"look": "toy3d"})
    new, taken, _ = tale.liven(play, {"lines": {"l02": {"text": "I'm Ida, eleven, and I do the windows, and nobody else has ever wanted to.", "emotion": "smug"}}})
    said = {x["id"]: x for x in tale.told(new)}
    assert taken == 1 and said["l02"]["text"] == "I'm Ida, eleven, and I do the windows," or said["l02b"]["text"].endswith("wanted to.")
    assert said["l02"]["emotion"] == said["l02b"]["emotion"] == "smug" and len(new["shots"]) == len(play["shots"])


def test_everybody_sounds_like_who_they_are():
    from flick import cast
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    people = play["characters"]
    assert any(n.level == "error" for n in cast.unsaid(people))
    people["ida"]["is"], people["tom"]["is"] = "girl", "boy"
    assert not cast.agree(people) and not cast.unsaid(people)
    people["ida"]["voice"], people["tom"]["voice"] = {"ref": "am_michael"}, {"ref": "bm_george"}
    said = [str(n) for n in cast.agree(people)]
    assert "is a girl and has the voice of a man" in said[0] and "grown-up" in said[1]
    assert any("voice of a man" in str(n) for n in screenplay.validate(play))
    cast.recast(play)
    assert people["ida"]["voice"]["ref"] == "bf_lily" and screenplay.validate(play) == []
    # A voice that was chosen by hand is kept, and the figure follows it.
    cast.narrate(play, "am_puck")
    assert people["ida"]["is"] == "boy" and people["ida"]["voice"]["ref"] == "am_puck" and screenplay.validate(play) == []
    people["tom"]["is"] = "wizard"
    assert any("'wizard'" in str(n) for n in screenplay.validate(play))


def test_the_figure_is_who_the_script_says():
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    play["characters"]["ida"]["is"] = "girl"
    plan = staging.dress({"cast": {"ida": {"kind": "person", "age": "adult", "moustache": True}, "idaTiny": {"kind": "person", "age": "child"}, "tom": {"kind": "person"}, "horse": {"kind": "animal"}}}, play)
    assert plan["cast"]["ida"] == {"kind": "person", "age": "teen", "is": "girl"} and plan["cast"]["idaTiny"]["is"] == "girl" and "is" not in plan["cast"]["tom"] and "is" not in plan["cast"]["horse"]


def test_a_script_that_runs_long_loses_a_moment_and_is_told_first():
    short, long = a_talker(), a_talker()
    for raw in (short, long):
        raw["characters"]["ida"]["is"], raw["characters"]["tom"]["is"] = "girl", "boy"
    long["lines"] = [*long["lines"][:3], *[{**long["lines"][0], "text": "And then I walked all the way back up there, because I'd left the bucket, // which is typical."}] * 12, *long["lines"][3:]]
    asked = []

    class Writer:
        def send(self, prompt):
            asked.append(prompt)
            return "one\n---\n" + "so I went up there " * 40

    def answer(s, prompt):
        asked.append(prompt)
        return long if len(asked) < 4 else short
    said = []
    play = tale.write(Writer(), answer, "GUIDE", "RULES", "a lighthouse", {"seconds": 40, "idea": {"rule": "x"}}, said.append, lambda name, go: go(), None, screenplay.validate)
    assert "# Now tell it" in asked[1] and "That is the film" in asked[2] and "Take out" in asked[3]
    assert len(tale.thoughts(play)) == len(short["lines"]) and any("takes something out" in x for x in said)


def test_the_first_face_is_the_one_who_talks():
    play = tale.compile_play(a_talker(), {"look": "toy3d"})
    ids = [s["id"] for s in play["shots"]]
    shot = lambda who, size: {"set": "town", "actors": {who: {"pos": [0, 0]}}, "camera": {"on": who, "size": size}}
    plan = {"cast": {"tom": {"kind": "person"}, "idaTiny": {"kind": "person"}}, "sets": {"town": {"kind": "town"}}, "shots": {i: shot("idaTiny", "close") for i in ids}}
    assert staging.strangers_first(plan, play) is None
    plan["shots"][ids[0]] = shot("tom", "wide")   # far away anybody may be there
    assert staging.strangers_first(plan, play) is None
    plan["shots"][ids[0]] = shot("tom", "close")
    assert staging.strangers_first(plan, play) == ("s01", "tom", "Ida") and "the first face" in " ".join(map(str, staging.lint(plan, play)))


def test_a_line_that_was_given_opens_the_film():
    assert tale.given("make one: in this town, humans are kept as pets. Thanks") == "in this town, humans are kept as pets"
    assert tale.given("In this world, nobody can lie") == "In this world, nobody can lie" and tale.given("the spider in my house is lonely") == ""
    assert tale.given("a film about a baker") == "" == tale.beats("a film about a baker")
    for task in (tale.pitch_task, lambda b: tale.tell_task({}, b, 300), lambda b: tale.draft_task({}, b, 300)):
        assert "first line is given" in task("In this town, humans") and "first line is given" not in task("a baker")
    play = {**tale.compile_play(a_tale(), {}), "given": "In this town, humans"}
    assert "has to open with the line" in " ".join(map(str, tale.lint(play)))
    play["shots"][0]["beats"][0]["line"]["text"] = "In this town, humans rust when it rains."
    assert "has to open with the line" not in " ".join(map(str, tale.lint(play)))


def test_a_given_line_beats_the_kind_that_was_set_for_the_last_film(monkeypatch):
    seen = []

    def stop(options, *_):
        seen.append((options["format"], options["seconds"]))
        raise KeyboardInterrupt

    monkeypatch.setattr(director, "steps_for", stop)
    explainer = director.formats.get("explainer").seconds
    for brief, extra in (("In this town, humans", {}), ("In this town, humans", {"seconds": 20}), ("In this town, humans", {"chosen": True}), ("why we sneeze", {})):
        with pytest.raises(KeyboardInterrupt):
            director.make(brief, {"format": "explainer", "seconds": explainer, **extra}, director.Agent("claude"), log=lambda *_: None)
    assert seen == [("world", director.formats.get("world").seconds), ("world", 20), ("explainer", explainer), ("explainer", explainer)]


def test_a_face_that_does_not_fit_what_its_lips_say_is_noticed():
    from flick import staging
    play = tale.compile_play(a_tale(), {"look": "toy3d"})
    for s in play["shots"]:
        s["beats"][0]["line"]["emotion"] = "grief"
    shot = lambda mood: {"set": "town", "actors": {"ida": {"pos": [0, 0], "mood": mood}}, "camera": {"on": "ida", "size": "close"}}
    notes = lambda mood: " ".join(map(str, staging.lint_pictures({"cast": {"ida": {"kind": "person"}}, "sets": {"town": {"kind": "hall"}}, "shots": {s["id"]: shot(mood) for s in play["shots"]}}, play)))
    assert "do not fit" in notes("joy") and "do not fit" not in notes("sad")
    assert "no feeling" in notes("neutral") and "no feeling" not in notes("fear")
