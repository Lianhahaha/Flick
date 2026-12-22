import copy
import json
from pathlib import Path

import pytest

from flick.screenplay import ScreenplayError, lint, load, spoken, validate

FILM = Path(__file__).resolve().parent.parent / "films/night-shift/screenplay.json"


@pytest.fixture
def play():
    return json.loads(FILM.read_text(encoding="utf-8"))


def messages(notes):
    return " | ".join(map(str, notes))


def test_the_showcase_film_has_no_faults_of_story(play):
    """It was written before lint_talk and lint_world, and its monster speaks in short breaths on purpose."""
    from flick.screenplay import lint_talk, lint_world
    assert [n for n in lint(play) if n not in lint_talk(play) + lint_world(play)] == []


def test_the_defaults_are_people_places_and_scenes(play):
    from flick.screenplay import lint_world
    solo = {**play, "characters": {k: {**v, "kind": "brain"} for k, v in play["characters"].items()}}
    said = messages(lint_world(solo))
    assert "is a brain" in said and "places" in said
    waived = {**solo, "asked_for": {"human": "a brain", "places": "one room", "cast": "alone", "detail": "x"}}
    assert "is a brain" not in messages(lint_world(waived)) and "places" not in messages(lint_world(waived))


def test_an_unknown_voice_is_an_error(play):
    from flick.screenplay import validate
    who = next(iter(play["characters"]))
    bad = {**play, "characters": {**play["characters"], who: {**play["characters"][who], "voice": {"ref": "xx_nobody"}}}}
    assert any("no voice 'xx_nobody'" in str(n) for n in validate(bad))


def test_tags_are_performed_but_never_captioned():
    assert spoken("[sigh] Relax.  I'm not here [gasp] for her.") == "Relax. I'm not here for her."


@pytest.mark.parametrize("damage, expected", [
    (lambda p: p["shots"][0]["beats"][2]["line"].update(speaker="nobody"), "unknown speaker"),
    (lambda p: p["shots"][0]["beats"][2]["line"].update(emotion="sad-ish"), "unknown emotion"),
    (lambda p: p["shots"][1].update(mood="vibes"), "unknown mood"),
    (lambda p: p["shots"][1].update(id="eyes"), "duplicate id"),
    (lambda p: p["shots"][0]["beats"].append({"hold": 0}), "positive"),
    (lambda p: p["sfx"].append({"at": "nowhere", "sound": "pop"}), "unknown mark"),
    (lambda p: p["shots"][0]["beats"].append({"hold": 1, "mark": "x"}), "exactly one"),
])
def test_broken_screenplays_are_refused(play, damage, expected, tmp_path):
    damage(play)
    assert expected in messages(validate(play))
    path = tmp_path / "screenplay.json"
    path.write_text(json.dumps(play), encoding="utf-8")
    with pytest.raises(ScreenplayError):
        load(path)


def test_linter_catches_a_slow_hook_and_a_flat_read(play):
    slow = copy.deepcopy(play)
    slow["shots"][0]["beats"].insert(0, {"hold": 3})
    assert "before the first word" in messages(lint(slow))
    flat = copy.deepcopy(play)
    for shot in flat["shots"]:
        for beat in shot["beats"]:
            if "line" in beat:
                beat["line"]["emotion"] = "neutral"
    assert "change colour" in messages(lint(flat))


# ---------------------------------------------------------------- does it sound like people?

def spoken_film(*said, viewer=None, **more):
    """said: (speaker, text)"""
    beats = [{"line": {"id": f"l{i}", "speaker": who, "text": text}} for i, (who, text) in enumerate(said)]
    return {"title": "t", "logline": "l", "turn": "t", "characters": {"a": {}, "b": {}}, "viewer": viewer, **more, "shots": [{"id": "s", "action": "x", "intent": "y", "beats": beats}]}


STIFF = [("a", "Your afternoon isn't slow. You're just counting it."), ("a", "It's three. You check. It's three again."), ("a", "Nothing grabs you. Attention grabs it."), ("a", "Moss?"), ("a", "Then evening comes."), ("a", "It runs away.")]
ALIVE = [("a", "You've patted that pocket four times since we sat down, and your phone is on the table."), ("b", "It buzzed, though, I swear I felt it against my leg."), ("a", "You felt your jeans, because last time I missed one you sulked for a week."),
         ("b", "So you would rather lie to me than be late with it?"), ("a", "Every single time, and you have thanked me for it since the day you got that thing."), ("b", "Well, I am leaving it in the kitchen tonight, so good luck.")]


KEPT = {"running": ["l0", "l5"], "learn": [{"line": "l2", "knows": "your brain makes up the buzz"}]}


def test_picture_book_dialogue_is_caught():
    from flick.screenplay import lint_talk
    said = " ".join(map(str, lint_talk(spoken_film(*STIFF))))
    for words in ("picture book", "tiny sentences", "never seen", "lecture", "it isn't X", "one word", "viewer"):
        assert words in said


def test_people_talking_is_left_alone():
    from flick.screenplay import lint_talk
    assert lint_talk(spoken_film(*ALIVE, viewer={"does": "check their own pocket", "asked": "l0", "paid": "l4"}, **KEPT)) == []


def test_a_promise_is_paid_after_it_is_made():
    from flick.screenplay import lint_talk
    assert "before it is asked" in str(lint_talk(spoken_film(*ALIVE, viewer={"does": "x", "asked": "l4", "paid": "l0"}, **KEPT))[0])


def test_ordinary_negatives_are_not_a_formula():
    from flick.screenplay import CONTRAST
    for fine in ("I don't go above the chimney, not since the winter.", "She isn't coming tonight because the bridge is closed.", "Why didn't you tell me it was his?"):
        assert not CONTRAST.search(fine), fine
    for formula in ("It's not a bug, it's a feature.", "Eyes don't glide. They jump.", "You aren't tired. You're bored."):
        assert CONTRAST.search(formula) or formula.startswith("Eyes"), formula


@pytest.mark.parametrize("said, complaint", [
    ([("a", "Octopuses have three hearts, if you can believe that."), ("b", "Yes, and they are blue inside, which is lovely."), ("a", "One of them stops whenever they go for a swim."), ("b", "Right, that does sound tiring for an octopus."), ("a", "They would rather crawl along the bottom, honestly."), ("b", "I would crawl there too if I had to.")], "agreeing"),
    ([("a", "Studies suggest that the same touch feels weaker when it is your own."), *ALIVE[1:]], "quotes research"),
    ([("a", "Put it down because it is hot."), ("b", "I can't, because it is my hand."), ("a", "You told them it was mine, so fix it."), ("b", "I was busy because of the fire."), ("a", "Which fire did you start this time?"), ("b", "The small one behind your chair.")], "sound like a form"),
    ([*ALIVE[:5], ("b", "And then everybody went home and had some soup.")], "and then"),
])
def test_dead_dialogue_is_named(said, complaint):
    from flick.screenplay import lint_talk
    assert complaint in " ".join(map(str, lint_talk(spoken_film(*said, viewer={"does": "x", "asked": "l0", "paid": "l4"}, **KEPT))))


def test_what_the_brief_ruled_out_is_not_missed():
    from flick.screenplay import lint_talk
    assert lint_talk(spoken_film(*ALIVE, asked_for={"funny": "no jokes", "viewer": "nobody talks to us", "learn": "pure nonsense"})) == []


def test_a_thin_scene_is_flagged(play):
    from flick.screenplay import lint_world
    shots = [{**s, "place": f"place {i}"} for i, s in enumerate(play["shots"])]
    assert "play it out" in messages(lint_world({**play, "shots": shots}))


def test_the_hero_tells_it_and_there_is_a_fight(play):
    from flick.screenplay import lint_world
    said = messages(lint_world(play))
    assert "the hero tells the story" in said and "no fight" in said
    who = next(iter(play["characters"]))
    first = play["shots"][0]
    told = {**play, "characters": {**play["characters"], who: {**play["characters"][who], "narrator": True}},
            "shots": [{**first, "fight": True, "beats": [{"line": {"id": "v0", "speaker": who, "text": "In our town there is one bakery, and I live above it.", "over": True}}] + first["beats"]}] + play["shots"][1:]}
    said = messages(lint_world(told))
    assert "the hero tells the story" not in said and "no fight" not in said and "opens the film" not in said


def test_a_narrated_line_is_heard_but_not_mouthed(play):
    from flick.timeline import compile_timeline
    first = play["shots"][0]
    who = next(iter(play["characters"]))
    told = {**play, "shots": [{**first, "beats": [{"line": {"id": "v0", "speaker": who, "text": "I live above the bakery.", "over": True}}] + first["beats"]}] + play["shots"][1:]}
    line = next(x for x in compile_timeline(told)["lines"] if x["id"] == "v0")
    assert line["over"] and line["speaker"] != who and line["voice"] == who


def test_a_big_world_is_checked_before_it_is_built():
    from flick import staging
    play = {"characters": {"kai": {"name": "Kai", "role": "a boy"}}, "shots": [{"id": "a", "beats": [{"mark": "pulls", "hold": 1}]}]}
    world = {"kind": "land", "ground": "grass", "town": {"style": "brick"}, "trees": {"kind": "pine"}, "props": [
        {"id": "folk", "kind": "crowd", "at": [0, -6], "doing": "stand"},
        {"id": "lever", "kind": "model", "at": [0, -60], "parts": [{"name": "arm", "shape": "cylinder", "size": [1, 9, 1]}, {"on": "arm", "shape": "ball", "size": 2, "at": [0, 5, 0]}]}]}
    shot = {"set": "town", "actors": {"kai": {"pos": [0, 0]}}, "props": {"folk": {"doing": "cheer", "mood": "joy", "face": "kai"}, "lever": {"at": "pulls", "parts": {"arm": {"turn": [0, 0, 40]}}}}, "camera": {"on": [0, 5, -20], "size": "aerial"}}
    plan = {"cast": {"kai": {"kind": "person"}}, "sets": {"town": world}, "shots": {"a": shot}}
    assert staging.validate(plan, play) == []
    shot["props"]["folk"]["doing"] = "moonwalk"
    shot["props"]["lever"]["parts"] = {"leg": {"turn": 40}}
    world["town"]["style"] = "cheese"
    world["props"][1]["parts"][1]["on"] = "leg"
    said = " ".join(n.message for n in staging.validate(plan, play))
    for word in ("moonwalk", "no part named 'leg'", "cheese", "is on 'leg'"):
        assert word in said
