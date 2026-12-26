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


def test_the_owner_is_asked_with_answers_to_press(film):  # noqa: F811
    agent = Scripted(use(tool="ask", question="Rain or snow?", options=["Rain", "Snow", "", 3]))
    said, changed = director.revise(agent, film, "change the weather", **SAY)
    assert said.endswith("Rain or snow?") and not changed and agent.asks["options"] == ["Rain", "Snow", "3"] and len(agent.prompts) == 1
    assert harness.question([{"tool": "ask"}, {"tool": "look"}]) is None


def test_helpers_work_beside_each_other_and_change_nothing(film):  # noqa: F811
    asked = []

    class Boss:
        def helper(self):
            return self

        def ask(self, prompt, images, minutes):
            asked.append(prompt)
            if "the second job" in prompt:
                raise RuntimeError("no more tokens")
            return "s01: closer"

        def halt(self): ...
    text, _ = harness.use({"tool": "helpers", "jobs": ["the first job", "the second job", "c", "d"]}, film, agent=Boss())
    assert len(asked) == harness.HELPERS and "s01: closer" in text and "no more tokens" in text
    assert "jobs" in harness.use({"tool": "helpers"}, film, agent=Boss())[0]


def test_a_page_is_only_opened_if_everybody_can(monkeypatch):
    for url in ("file:///etc/passwd", "http://127.0.0.1:4747/", "http://localhost/", "http://10.0.0.1/", "http://169.254.169.254/latest", "https://a:b@example.org/", "http://example.org:8080/", "ftp://example.org", "http://[::1]/", ""):
        with pytest.raises((ValueError, OSError)):
            harness.public(url)
    monkeypatch.setattr(harness.socket, "getaddrinfo", lambda *_: [(0, 0, 0, "", ("93.184.216.34", 0))])
    assert harness.public(" https://example.org/a ") == "https://example.org/a"
    with pytest.raises(ValueError):
        monkeypatch.setattr(harness.socket, "getaddrinfo", lambda *_: [(0, 0, 0, "", ("93.184.216.34", 0)), (0, 0, 0, "", ("192.168.1.1", 0))])
        harness.Careful().redirect_request(None, None, 302, "", {}, "http://home.example/")


def test_skills_are_found_by_name_and_nothing_else(film, tmp_path, monkeypatch):  # noqa: F811
    (tmp_path / "noir").mkdir()
    (tmp_path / "noir" / "SKILL.md").write_text("---\nname: noir\ndescription: Shadows and hats\n---\nOne lamp only.")
    monkeypatch.setattr(harness, "SKILLS", (tmp_path,))
    assert "noir: Shadows and hats" in harness.use({"tool": "learn", "about": "list"}, film)[0]
    assert "One lamp only." in harness.use({"tool": "learn", "about": "noir"}, film)[0]
    assert "nothing about" in harness.use({"tool": "learn", "about": "../noir"}, film)[0]


def test_a_picture_is_drawn_again_and_anything_else_is_refused(tmp_path):
    import io

    from PIL import Image
    raw = io.BytesIO()
    Image.new("RGBA", (3000, 100), "red").save(raw, "PNG")
    out = harness.picture(raw.getvalue(), tmp_path / "given" / "a.jpg")
    assert Image.open(out).size == (1600, 53)
    with pytest.raises(ValueError):
        harness.picture(b"<svg onload=alert(1)>", tmp_path / "b.jpg")


def test_a_talk_goes_on_where_it_was_left(film, monkeypatch, tmp_path):  # noqa: F811
    from flick import settings
    monkeypatch.setattr(settings, "HOME", tmp_path / "home")

    class Agent:
        backend, model = "claude", "sonnet"

        def session(self, system, web=False, resume=None):
            s = Scripted("ok")
            s.agent, s.id, s.web = self, resume, web
            return s
    first = director.rejoin(Agent(), film)
    assert first.web and not first.id
    first.id = "abc-123"
    director.keep_talk(first, film)
    again = director.rejoin(Agent(), film)
    assert again.id == "abc-123" and again.rejoined and again.briefed and again.knows == director.snapshot(film)
    (film / "scene.js").write_text("const a = 5;")
    assert not getattr(director.rejoin(Agent(), film), "briefed", False), "the film was changed by hand, so it has to be read again"
    director.forget_talk(film)
    assert not director.rejoin(Agent(), film).id
