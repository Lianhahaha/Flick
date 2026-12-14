import json
from pathlib import Path

import pytest

from flick import director
from flick.llm import ROOT, Agent, parse_json

PLAY = json.loads((ROOT / "films/night-shift/screenplay.json").read_text(encoding="utf-8"))


class Scripted:
    """Stands in for the model: returns queued replies and remembers the prompts."""

    def __init__(self, *replies):
        self.replies, self.prompts = list(replies), []

    def ask_json(self, prompt, hands=None, minutes=15):
        self.prompts.append(prompt)
        return self.replies.pop(0)


def test_json_is_found_in_chatty_replies():
    assert parse_json('Sure!\n```json\n{"a": [1, 2]}\n```\nHope that helps') == {"a": [1, 2]}
    assert parse_json('Here: [1, {"b": 2}] done') == [1, {"b": 2}]
    with pytest.raises(ValueError):
        parse_json("I could not do it")


def test_the_critic_chooses_not_the_writer():
    ideas = [{"title": t, "logline": t} for t in ("A", "B")]
    best = director.pitch(Scripted(ideas, {"pick": 1, "why": "w", "fix": "shorter"}), "a brief", log=lambda *_: None)
    assert best["title"] == "B" and best["note"] == "shorter"


def test_writing_stops_as_soon_as_it_is_good():
    agent = Scripted(PLAY, {"score": 9, "notes": []})
    assert director.write(agent, "b", {}, dict(aspect="9:16", look="cel2d", seconds=60), log=lambda *_: None) == PLAY
    assert not agent.replies


def test_broken_drafts_go_back_without_paying_a_critic():
    broken = json.loads(json.dumps(PLAY))
    broken["shots"][0]["beats"][2]["line"]["speaker"] = "ghost"
    agent = Scripted(broken, PLAY, {"score": 9, "notes": []})
    assert director.write(agent, "b", {}, dict(aspect="9:16", look="cel2d", seconds=60), log=lambda *_: None) == PLAY
    assert "unknown speaker 'ghost'" in agent.prompts[1]


def test_the_director_can_only_write_inside_its_film():
    tools = director.hands(ROOT / "films" / "x")
    assert "Write(/films/x/**)" in tools
    assert not any(t in ("Write", "Edit", "Bash") for t in tools)


def test_thinking_calls_get_no_tools():
    assert Agent("claude").command(None)[-2:] == ["--tools", ""]


def test_guides_have_no_leftover_placeholders():
    text = director.guide("directing", Path("films/x"))
    assert "{film}" not in text and "{python}" not in text


class Director:
    """A fake director: each reply is a function that may edit the film."""

    def __init__(self, *turns):
        self.turns, self.prompts = list(turns), []

    def ask(self, prompt, hands=None, minutes=15):
        self.prompts.append(prompt)
        return self.turns.pop(0)() or "done"


@pytest.fixture
def film(tmp_path, monkeypatch):
    monkeypatch.setattr(director, "ROOT", tmp_path)
    folder = tmp_path / "films" / "x"
    (folder / "build").mkdir(parents=True)
    (folder / "scene.js").write_text("v0", encoding="utf-8")
    return folder


def test_a_director_who_only_talks_is_sent_back(film):
    agent = Director(lambda: "I will now fix it", lambda: (film / "scene.js").write_text("v1") and None)
    director.work(agent, film, "fix it", 1, log=lambda *_: None)
    assert "without changing a single file" in agent.prompts[1] and "I will now fix it" in agent.prompts[1]
    with pytest.raises(RuntimeError, match="no changes"):
        director.work(Director(*[lambda: "soon"] * 3), film, "fix it", 1, log=lambda *_: None)


def test_the_best_version_is_kept_and_a_weak_film_is_called_weak(film, monkeypatch):
    marks, said = iter([4, 7, 5]), []
    monkeypatch.setattr(director, "review", lambda *_: {"scores": {"craft": next(marks)}, "fixes": ["x"]})
    agent = Director(lambda: (film / "scene.js").write_text("v1") and None, lambda: (film / "scene.js").write_text("v2") and None)
    verdict = director.polish(agent, film, 2, said.append)
    assert verdict["scores"]["craft"] == 7 and (film / "scene.js").read_text() == "v1"
    assert "below the bar" in said[-1]
