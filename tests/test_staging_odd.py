"""What pretends to be a person, and what a film with magic or fear in it is told."""
from flick import cast, director, staging

PLAY = {"title": "x", "logline": "x", "aspect": "9:16", "characters": {"mia": {"name": "Mia", "is": "girl"}, "it": {"name": "Mr Hale", "is": "anomaly"}},
        "shots": [{"id": "s1", "place": "a classroom", "action": "He stands up.", "beats": [{"mark": "up"}, {"hold": 2}]}]}


def wrong(kind="anomaly", form="smiler", **cue):
    plan = {"cast": {"mia": {}, "it": {"kind": kind, **({"form": form} if form else {})}}, "sets": {"room": {"kind": "room"}},
            "shots": {"s1": {"set": "room", "light": [{"light": "day"}, {"at": "up", "light": "dread", "flicker": True}], "actors": {"mia": {"pos": [1, 0]}, "it": [{"pos": [-1, 0]}, {"at": "up", **cue}]}, "camera": {"on": "it"}}}}
    return [str(n) for n in staging.validate(plan, PLAY) if n.level == "error"]


def test_only_an_anomaly_does_what_nobody_can():
    assert wrong(stretch=1.2, lean="mia", jaw=1, grin=0, bend=.5, over=2) == []
    assert "only an actor of kind" in wrong(kind="person", form=None, jaw=1)[0]
    assert "a number from 0 to 4" in wrong(stretch=40)[0] and "a number" in wrong(jaw="wide")[0]
    assert "needs 'stretch'" in wrong(lean="mia")[0] and "not 'nobody'" in wrong(stretch=1, lean="nobody")[0]
    assert "smiler, hollow, blank" in wrong(form="ghost")[0]


def test_a_person_in_place_of_the_anomaly_is_noticed():
    plan = {"cast": {"mia": {}, "it": {"kind": "person"}}, "sets": {"room": {"kind": "room"}}, "shots": {"s1": {"set": "room", "actors": {"mia": {}, "it": {}}, "camera": {"on": "it"}}}}
    assert any("is an anomaly in the script" in n.message for n in staging.lint(plan, PLAY))


def test_the_pages_on_magic_and_fear_are_read_only_when_they_are_needed():
    assert director.special("writer", "a baker who counts bread") == "" == director.special("director", "a cat on a roof")
    assert "Everybody pretends" in director.special("writer", "a scary story") and "stretch" in director.special("director", "", "horror")
    assert "It gathers" in director.special("director", "a duel of mages") and "It gathers" not in director.special("writer", "a duel of mages")
    assert "Something frightening" in director.staging_guide(PLAY) and "Magic and fights" not in director.staging_guide(PLAY)


def test_a_frightening_film_that_stays_bright_is_noticed():
    plan = {"cast": {"mia": {}, "it": {"kind": "anomaly"}}, "sets": {"room": {"kind": "room"}}, "shots": {"s1": {"set": "room", "actors": {"mia": {}, "it": {}}, "camera": {"on": "it"}}}}
    said = " ".join(n.message for n in staging.lint(plan, PLAY))
    assert "the light never goes" in said and "never does what nobody can" in said
    plan["shots"]["s1"] |= {"light": [{"at": "up", "light": "dread"}], "actors": {"mia": {}, "it": [{"stretch": 1.2, "lean": "mia"}]}}
    said = " ".join(n.message for n in staging.lint(plan, PLAY))
    assert "the light never goes" not in said and "never does what nobody can" not in said


def test_a_boy_does_not_sound_like_a_grandfather():
    said = cast.agree({"marcus": {"is": "boy", "voice": {"ref": "am_santa"}}})
    assert said[0].level == "error" and cast.recast({"characters": {"marcus": {"is": "boy", "voice": {"ref": "am_santa"}}}})["characters"]["marcus"]["voice"]["ref"] == "am_puck"


def test_magic_can_hang_over_a_place_and_is_never_a_model():
    ring = {"shape": "ring", "size": [9, 9, .3], "material": "glow"}
    plan = {"cast": {"mia": {}}, "sets": {"room": {"kind": "room", "props": [{"id": "sky_circle", "kind": "model", "at": [0, -9], "parts": [ring, ring]}]}},
            "shots": {"s1": {"set": "room", "actors": {"mia": {}}, "camera": {"on": "mia"}, "powers": [{"kind": "sky", "to": [0, 0, -9], "already": True}]}}}
    assert not [n for n in staging.validate(plan, PLAY) if n.level == "error"]
    assert any("looks like plastic" in n.message for n in staging.lint(plan, PLAY))
    plan["shots"]["s1"]["powers"] = [{"kind": "sky"}]
    assert any("a power comes from an actor" in n.message for n in staging.validate(plan, PLAY))
