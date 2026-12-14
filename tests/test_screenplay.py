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


def test_the_showcase_film_passes_its_own_linter(play):
    assert lint(play) == []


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
    assert "sound flat" in messages(lint(flat))
