import json

import pytest

from flick import director, harness, screenplay
from tests.test_agent import PLAY, SAY, Scripted, film  # noqa: F401

CHANGE = '```change\n{"edits": [{"file": "scene.js", "old": "a = %d", "new": "a = %d"}]}\n```'


@pytest.fixture(autouse=True)
def apart(tmp_path, monkeypatch):
    monkeypatch.setattr(harness, "MEMORY", tmp_path / "FLICK.md")
    monkeypatch.setattr(harness, "frames", lambda film, times: (film / "seen.jpg", f"{len(times)} frames"))


def use(**call):
    return "Let me see.\n```use\n" + json.dumps(call) + "\n```"


def test_the_agent_looks_changes_looks_again_and_mends_before_it_answers(film):  # noqa: F811
    shot = PLAY["shots"][0]["id"]
    agent = Scripted(use(tool="look", at=[shot]), "Brighter.\n" + CHANGE % (1, 2), "Still dark.\n" + CHANGE % (2, 3), "It is day now.")
    assert director.revise(agent, film, "make it day", **SAY) == ("It is day now.", True)
    assert (film / "scene.js").read_text() == "const a = 3;"
    assert "1 frames" in agent.prompts[1] and "plays" in agent.prompts[2] and "plays" in agent.prompts[3]
    assert [v["before"] for v in harness.versions(film)] == ["make it day"], "several tries are one change to take back"


def test_a_broken_try_does_not_undo_the_good_one_before_it(film, monkeypatch):  # noqa: F811
    monkeypatch.setattr(director, "trouble", lambda film: "it broke" if "a = 9" in (film / "scene.js").read_text() else "")
    agent = Scripted(CHANGE % (1, 2), CHANGE % (2, 9), "Left it as it was.")
    assert director.revise(agent, film, "x", **SAY)[1] and (film / "scene.js").read_text() == "const a = 2;"


def test_a_plan_changes_nothing(film):  # noqa: F811
    agent = Scripted("1. Rain.\n" + CHANGE % (1, 2), "1. Rain. Shall I?")
    assert director.revise(agent, film, "more drama", plan=True, **SAY) == ("1. Rain. Shall I?", False)
    assert (film / "scene.js").read_text() == "const a = 1;" and "change nothing" in agent.prompts[0]


def test_an_agent_that_never_finishes_is_stopped(film):  # noqa: F811
    agent = Scripted(*[use(tool="find", words="chair")] * 50)
    assert director.revise(agent, film, "x", **SAY) == ("Let me see.", False)
    assert len(agent.prompts) == harness.TURNS


def test_every_call_is_answered_whatever_it_says(film):  # noqa: F811
    for call in ({"tool": "shell", "command": "ls"}, {"tool": "learn", "about": "../../.env"}, {"tool": "look", "at": ["nowhere"]}, {"tool": "steps", "list": "x"}, {"tool": "find"}, {"tool": "remember"}, {}):
        text, pages = harness.use(call, film)
        assert text and not pages
    assert "no tool 'shell'" in harness.use({"tool": "shell"}, film)[0]
    assert harness.calls("```use\n{broken\n```")[0]["wrong"] and harness.calls("nothing") == []
    assert not harness.MEMORY.exists()


def test_what_the_owner_wants_is_read_before_every_film(film):  # noqa: F811
    harness.use({"tool": "remember", "note": "Never a narrator\nin rhyme."}, film)
    harness.remember("never a narrator in rhyme.")
    assert harness.memory().count("in rhyme") == 1
    assert "in rhyme" in director.staging_guide(PLAY) and "in rhyme" in director.brief_for_changes(film)


def test_saved_requests(tmp_path, monkeypatch):
    monkeypatch.setattr(harness, "ROOT", tmp_path)
    (tmp_path / "commands").mkdir()
    (tmp_path / "commands" / "rain.md").write_text("# Let it rain\nMake it rain in $ARGUMENTS.")
    assert harness.commands()["rain"][0] == "Let it rain" and "fix" in harness.commands()
    assert harness.spoken("/rain shot 2") == ("Make it rain in shot 2.", False)
    assert harness.spoken("/plan more rain") == ("more rain", True) and harness.spoken("just talk") == ("just talk", False)
    with pytest.raises(ValueError):
        harness.spoken("/nonsense")


def test_going_back_to_a_version_can_be_taken_back(film):  # noqa: F811
    for n in (1, 2):
        assert director.revise(Scripted(CHANGE % (n, n + 1), "Done."), film, f"change {n}", **SAY)[1]
    first = harness.versions(film)[-1]
    assert first["before"] == "change 1"
    director.rewind(film, first["id"])
    assert (film / "scene.js").read_text() == "const a = 1;"
    assert director.undo(film) and (film / "scene.js").read_text() == "const a = 3;"
    with pytest.raises(ValueError):
        director.rewind(film, "../../x")


def test_only_what_can_be_seen_is_looked_at(film):  # noqa: F811
    line = next(x for _, x in screenplay.lines(PLAY))["id"]
    assert harness.touched(film, {"lines": {line: {"text": "x"}}}) == []
    assert harness.touched(film, {"code": {"scene.js": ""}})
    assert "```use" not in director.without_change("Hello.\n```use\n[{") and director.without_change("Hello.\n```us") == "Hello."
