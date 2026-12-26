import json

import pytest

from flick import director, formats, llm, screenplay, settings, staging
from flick.llm import ROOT, Agent, AgentError, parse_json

PLAY = json.loads((ROOT / "films/night-shift/screenplay.json").read_text(encoding="utf-8"))
SAY = dict(log=lambda *_: None)
OPTIONS = dict(aspect="9:16", look="cel2d", seconds=60, format="story")


def copy(x):
    return json.loads(json.dumps(x))


class Scripted:
    """Stands in for the model: returns queued replies and remembers the prompts."""

    stopped = False

    def __init__(self, *replies):
        self.replies, self.prompts = list(replies), []

    def session(self, *_, **__):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *_):
        pass

    def send(self, prompt, images=(), minutes=15):
        self.prompts.append(prompt)
        reply = self.replies.pop(0)
        return reply if isinstance(reply, str) else json.dumps(reply)

    def ask_json(self, prompt, images=(), minutes=15, web=False):
        return parse_json(self.send(prompt))


def test_json_is_found_in_chatty_replies():
    assert parse_json('Sure!\n```json\n{"a": [1, 2]}\n```\nHope that helps') == {"a": [1, 2]}
    assert parse_json('Here: [1, {"b": 2}] done') == [1, {"b": 2}]
    with pytest.raises(ValueError):
        parse_json("I could not do it")


# ---------------------------------------------------------------- writing

PITCH = {"title": "t", "situation": "s", "people": [{"name": "A", "wants": "tea", "talks": "fast"}, {"name": "B", "wants": "quiet", "talks": "slowly"}], "true": "x", "turn": "x", "first": "Where is my tea?", "last": "x", "retell": "x",
         "game": {"does": "x", "starts": "x", "pays": "x"}, "plants": [{"plant": "x", "payoff": "y"}] * 2}
ROOM = {"true": [], "pitches": [PITCH], "best": 0}
DONE = {**PLAY, "look": OPTIONS["look"], "asked_for": {}}


def test_a_fast_film_is_pitched_and_then_written(monkeypatch):
    monkeypatch.setattr(screenplay, "lint", lambda play: [])
    agent = Scripted(ROOM, PLAY)
    assert director.write(agent, "b", OPTIONS, director.PACES["fast"], **SAY) == DONE
    assert len(agent.prompts) == 2 and "Where is my tea?" in agent.prompts[1]


def test_an_unfinished_idea_goes_back_to_the_room(monkeypatch):
    monkeypatch.setattr(screenplay, "lint", lambda play: [])
    agent = Scripted({"pitches": [{"situation": "a lecture"}]}, ROOM, PLAY)
    director.write(agent, "b", OPTIONS, director.PACES["fast"], **SAY)
    assert "Not one of these is finished" in agent.prompts[1] and "Where is my tea?" in agent.prompts[2]


def test_broken_drafts_go_back_to_the_writer(monkeypatch):
    monkeypatch.setattr(screenplay, "lint", lambda play: [])
    broken = copy(PLAY)
    broken["shots"][0]["beats"][2]["line"]["speaker"] = "ghost"
    agent = Scripted(ROOM, broken, PLAY, {"left": None}, {})
    assert director.write(agent, "b", OPTIONS, director.PACES["balanced"], **SAY) == DONE
    assert "unknown speaker 'ghost'" in agent.prompts[2]


def test_a_reader_who_mumbles_does_not_cost_us_the_script(monkeypatch):
    monkeypatch.setattr(screenplay, "lint", lambda play: [])
    assert director.write(Scripted(ROOM, PLAY, "no idea, sorry"), "b", OPTIONS, director.PACES["balanced"], **SAY) == DONE


def test_a_default_is_only_dropped_if_the_brief_said_so():
    claims = {"asked_for": {"funny": "no jokes", "viewer": "keep it simple"}}
    assert director.honest(claims, "a sad film about a dog, No jokes!")["asked_for"] == {"funny": "no jokes"}


def test_the_editor_changes_lines_but_cannot_break_the_script():
    line = next(x for _, x in screenplay.lines(PLAY))
    better = director.take_notes(PLAY, {"lines": {line["id"]: {"text": "Wait. Who turned that on?"}}}, **SAY)
    assert next(x for _, x in screenplay.lines(better))["text"] == "Wait. Who turned that on?"
    assert director.take_notes(PLAY, {"lines": {line["id"]: {"emotion": "no such feeling"}}}, **SAY) == PLAY


def test_a_stiff_script_goes_back_and_the_better_draft_is_kept(monkeypatch):
    faults = {"stiff": 7, "worse": 8, "alive": 1}
    monkeypatch.setattr(screenplay, "lint", lambda play: [screenplay.Note("warn", "dialogue", "x")] * faults[play["title"]])
    stiff, worse, alive = ({**copy(PLAY), "title": t} for t in ("stiff", "worse", "alive"))
    agent = Scripted(ROOM, stiff, worse, alive, {"left": None}, {})
    assert director.write(agent, "b", OPTIONS, director.PACES["best"], **SAY)["title"] == "alive"
    agent = Scripted(ROOM, stiff, worse, {})
    assert director.write(agent, "b", OPTIONS, director.PACES["fast"], **SAY)["title"] == "stiff"


def test_one_bad_note_does_not_spoil_the_good_ones():
    ids = [x["id"] for _, x in screenplay.lines(PLAY)]
    new = director.take_notes(PLAY, {"lines": {ids[0]: {"text": "Somebody left that window open again, and it was not me."}, ids[1]: {"emotion": "no such feeling"}}}, **SAY)
    said = {x["id"]: x for _, x in screenplay.lines(new)}
    assert said[ids[0]]["text"].startswith("Somebody left") and said[ids[1]] == {x["id"]: x for _, x in screenplay.lines(PLAY)}[ids[1]]


def test_the_editor_can_let_somebody_answer():
    line = next(x for _, x in screenplay.lines(PLAY))
    new = director.take_notes(PLAY, {"add": [{"after": line["id"], "line": {"id": "new1", "speaker": line["speaker"], "text": "I heard you the first time, and I still say no.", "emotion": "amused"}}]}, **SAY)
    assert [x["id"] for _, x in screenplay.lines(new)][:2] == [line["id"], "new1"]


def test_guides_have_no_leftover_placeholders():
    for name in ("writing", "blocking"):
        assert not [w for w in staging.WORDS if "{%s}" % w in director.guide(name)]


def test_only_factual_formats_search_the_web():
    assert formats.get("explainer").facts and not formats.get("story").facts


# ---------------------------------------------------------------- staging

PLAN = {"cast": {"a": {}}, "sets": {"room": {"kind": "room", "props": []}}, "shots": {}}


def test_a_plan_that_names_things_that_do_not_exist_is_sent_back(tmp_path):
    (tmp_path / "screenplay.json").write_text(json.dumps(PLAY), encoding="utf-8")
    plan = copy(PLAN)
    plan["shots"] = {s["id"]: {} for s in PLAY["shots"]}
    wrong = copy(plan)
    first = PLAY["shots"][0]["id"]
    wrong["shots"][first] = {"actors": {"nobody": [{"mood": "purple"}]}}
    director.save_plan(tmp_path, wrong)
    agent = Scripted({"shots": {first: {}}})
    director.settle(agent, tmp_path, **SAY)
    assert "nobody" in agent.prompts[0] and "purple" in agent.prompts[0]
    assert not director.errors_in(tmp_path) and (tmp_path / "scene.js").exists()


def test_a_correction_replaces_whole_entries_and_leaves_the_rest():
    plan = {"sets": {"x": {"kind": "room"}}, "shots": {"s1": {"set": "x", "light": "night"}, "s2": {"set": "x"}}}
    new = staging.merge(plan, {"shots": {"s1": {"set": "x"}, "s2": None}})
    assert new["shots"] == {"s1": {"set": "x"}} and new["sets"] == plan["sets"]
    assert plan["shots"]["s1"]["light"] == "night"


def test_a_change_can_be_taken_back(tmp_path, monkeypatch):
    monkeypatch.setattr(director.produce, "perform", lambda *_, **__: None)
    (tmp_path / "scene.js").write_text("old")
    director.keep_version(tmp_path, director.snapshot(tmp_path))
    (tmp_path / "scene.js").write_text("new")
    (tmp_path / "extra.js").write_text("new")
    assert director.undo(tmp_path)
    assert (tmp_path / "scene.js").read_text() == "old" and not (tmp_path / "extra.js").exists()
    assert not director.undo(tmp_path)


# ---------------------------------------------------------------- agents

def test_claude_lists_the_models_of_the_plan():
    found = llm.read_claude({"models": [{"value": "default", "displayName": "Default", "description": "d", "supportedEffortLevels": ["low", "max"]}, {"value": "haiku", "displayName": "Haiku"}]})
    assert [(m.id, m.efforts, m.default) for m in found] == [("default", ("low", "max"), True), ("haiku", (), False)]


def test_codex_lists_models_and_hides_what_the_plan_hides():
    found = llm.read_codex({"data": [{"model": "a", "displayName": "A", "isDefault": True, "supportedReasoningEfforts": [{"reasoningEffort": "high"}], "inputModalities": ["text"]}, {"model": "b", "hidden": True}]})
    assert [(m.id, m.efforts, m.sees) for m in found] == [("a", ("high",), False)]


def test_opencode_lists_variants_and_leaves_out_models_without_tools():
    row = {"providerID": "p", "id": "m", "name": "M", "capabilities": {"tools": True, "input": ["text", "image"]}, "variants": [{"id": "high"}], "cost": [{"output": 0}]}
    found = llm.read_opencode({"data": [row, {**row, "id": "x", "capabilities": {"tools": False}}]})
    assert [(m.id, m.efforts, m.sees) for m in found] == [("p/m", ("high",), True)] and "free" in found[0].about


def test_a_saved_effort_belongs_to_the_saved_model():
    settings.choose("claude", "opus", "max")
    assert Agent("claude").signature == "claude/opus/max"
    assert Agent("claude", "haiku").effort is None


def command(kind, agent, web=False):
    s = kind.__new__(kind)
    s.agent, s.web, s.system, s.id = agent, web, "x", None
    return s.command() if kind is llm.ClaudeSession else s.command([])


def test_claude_has_no_files_and_no_shell():
    cmd = command(llm.ClaudeSession, Agent("claude", "opus", "low"))
    assert cmd[cmd.index("--tools") + 1] == "" and "--allowedTools" not in cmd and "--add-dir" not in cmd and "--strict-mcp-config" in cmd
    facts = command(llm.ClaudeSession, Agent("claude", connectors=["My Notes"]), web=True)
    assert facts[facts.index("--tools") + 1] == "WebSearch" and facts[facts.index("--allowedTools") + 1] == "WebSearch,mcp__My_Notes"


def test_claude_goes_on_with_a_talk():
    s = llm.ClaudeSession.__new__(llm.ClaudeSession)
    s.agent, s.web, s.system, s.id = Agent("claude"), True, "x", "abc-123"
    assert s.command()[s.command().index("--resume") + 1] == "abc-123" and "WebSearch" in s.command()


def test_codex_has_its_hands_tied(monkeypatch):
    monkeypatch.setattr(llm, "codex_hands", lambda: ("shell_tool", "unified_exec"))
    cmd = command(llm.CodexSession, Agent("codex"))
    assert {"features.shell_tool=false", "features.unified_exec=false", 'web_search="disabled"', "--ignore-user-config"} <= set(cmd)
    assert cmd[cmd.index("--sandbox") + 1] == "read-only"


def test_a_codex_that_cannot_be_tied_is_not_used(monkeypatch):
    llm.codex_hands.cache_clear()
    monkeypatch.setattr(llm.subprocess, "run", lambda *a, **k: type("Done", (), {"stdout": "apps stable true"}))
    with pytest.raises(AgentError):
        llm.codex_hands()


def test_opencode_is_refused_everything_by_both_kinds_of_rules():
    s = llm.OpenCodeSession.__new__(llm.OpenCodeSession)
    s.agent, s.web = Agent("opencode", connectors=["notes"]), False
    assert s.rules() == {"permission": {"*": "deny"}, "permissions": [{"action": "*", "resource": "*", "effect": "deny"}]}
    s.web = True
    assert [r["action"] for r in s.rules()["permissions"]] == ["*", "websearch", "notes_*"]


# ---------------------------------------------------------------- changing a film by talking

@pytest.fixture
def film(tmp_path, monkeypatch):
    folder = tmp_path / "films" / "mine"
    folder.mkdir(parents=True)
    (folder / "screenplay.json").write_text(json.dumps(PLAY), encoding="utf-8")
    (folder / "scene.js").write_text("const a = 1;", encoding="utf-8")
    monkeypatch.setattr(director, "trouble", lambda film: "")
    monkeypatch.setattr(director.produce, "perform", lambda *a, **k: None)
    return folder


def test_a_question_changes_nothing_and_a_change_is_not_shown(film, monkeypatch):
    line = next(x for _, x in screenplay.lines(PLAY))["id"]
    agent = Scripted("Because it is night.", 'Softer now.\n```change\n{"lines": {"%s": {"text": "Hush, now, little one."}}, "edits": [{"file": "scene.js", "old": "a = 1", "new": "a = 2"}]}\n```' % line, "Softer now, and I looked at it.")
    monkeypatch.setattr(director.harness, "frames", lambda film, times: (film / "seen.jpg", "s1 at 1.0s"))
    assert director.revise(agent, film, "why so dark?", **SAY) == ("Because it is night.", False)
    assert director.revise(agent, film, "softer", **SAY) == ("Softer now, and I looked at it.", True)
    assert "Hush, now" in (film / "screenplay.json").read_text() and (film / "scene.js").read_text() == "const a = 2;"
    assert "# The film" in agent.prompts[0] and "# The film" not in agent.prompts[1]


@pytest.mark.parametrize("change", [
    {"code": {"../../evil.js": "x"}}, {"code": {"/tmp/evil.js": "x"}}, {"code": {"screenplay.json": "{}"}}, {"code": {".env": "x"}}, {"code": {"opencode.json": "{}"}},
    {"edits": [{"file": "../../../flick/llm.py", "old": "a", "new": "b"}]}, {"edits": [{"file": "scene.js", "old": "not there", "new": "b"}]},
    {"run": "id"}, {"lines": {"nobody": {"text": "x"}}}, {"screenplay": {"title": "x"}}, ["x"],
])
def test_a_change_can_only_touch_its_own_film(film, change):
    before = {p: p.read_bytes() for p in film.parent.parent.rglob("*") if p.is_file()}
    with pytest.raises(ValueError):
        director.apply_change(film, change)
    assert {p: p.read_bytes() for p in film.parent.parent.rglob("*") if p.is_file()} == before


def test_a_change_that_never_plays_leaves_the_film_as_it_was(film, monkeypatch):
    monkeypatch.setattr(director, "trouble", lambda film: "it broke")
    agent = Scripted(*['Done.\n```change\n{"code": {"scene.js": "broken"}}\n```'] * 3)
    with pytest.raises(RuntimeError):
        director.revise(agent, film, "break it", **SAY)
    assert (film / "scene.js").read_text() == "const a = 1;" and "it broke" in agent.prompts[1]


def test_the_block_is_hidden_while_it_is_being_written():
    for part in ("Done.\n```", "Done.\n```cha", 'Done.\n```change\n{"li'):
        assert director.without_change(part) == "Done."


def test_the_stream_becomes_readable_events():
    text = llm.read_claude_event({"type": "stream_event", "event": {"delta": {"type": "text_delta", "text": "hi"}}})
    tool = llm.read_claude_event({"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "Edit", "input": {"file_path": "/x/films/a/staging.json"}}]}})
    assert (text[0].kind, text[0].text) == ("text", "hi") and tool[0].text == "Edit a/staging.json"


def test_stopping_reaches_open_sessions_and_local_work():
    agent, heard = Agent("claude"), []

    class Fake(llm.Session):
        def interrupt(self):
            heard.append(1)
    s = Fake(agent)
    agent.stop()
    assert heard == [1]
    with pytest.raises(AgentError):
        agent.halt()
    s.close()
    assert not agent.open


# ---------------------------------------------------------------- looking

CLOCK = {"duration": 10, "marks": {"bang": 4.0}, "lines": [{"id": "l1", "start": 1.0, "end": 3.0}], "shots": [{"id": "s1", "start": 0.0, "end": 10.0}]}


def test_cues_are_found_in_time():
    shot = CLOCK["shots"][0]
    assert [director.when(CLOCK, shot, x) for x in (None, 2, "l1+0.5", "l1.end - 1", "bang", "end", "nope")] == [0, 2, 1.5, 2.0, 4.0, 10.0, None]


def test_every_camera_cue_is_looked_at(tmp_path, monkeypatch):
    monkeypatch.setattr(director.produce, "timeline_of", lambda film: CLOCK)
    (tmp_path / "staging.json").write_text(json.dumps({"shots": {"s1": {"camera": [{"at": "l1.end+3"}]}}}))
    assert any(abs(t - 6.4) < 0.31 for t in director.moments(tmp_path))


def test_a_bare_wall_is_noticed(tmp_path):
    from PIL import Image, ImageDraw
    wall = Image.new("RGB", (360, 640), (10, 12, 50))
    wall.save(tmp_path / "a.jpg")
    ImageDraw.Draw(wall).ellipse((90, 120, 270, 300), (240, 200, 180))
    wall.save(tmp_path / "b.jpg")
    assert director.is_empty(tmp_path / "a.jpg") and not director.is_empty(tmp_path / "b.jpg")


# ---------------------------------------------------------------- whichever model it is

def test_a_plan_that_cannot_show_what_was_meant_is_noticed():
    play = {"characters": {"tick": {"role": "A soft plum brain with huge eyes"}, "tess": {"role": "A dry host who narrates the brain"}}}
    plan = {"cast": {"tick": {"kind": "creature"}, "tess": {"kind": "person"}}, "shots": {"s": {"actors": {"tick": {}}}},
            "sets": {"x": {"kind": "studio", "props": [{"id": "jar", "kind": "bottle", "text": "TICKS", "at": [0, 0]}, {"id": "ok", "kind": "sign", "text": "HI", "at": [0, 0]}]}}}
    said = [str(n) for n in staging.lint(plan, play)]
    assert len(said) == 3 and "cast.tick" in said[0] and 'shape "brain"' in said[0] and "cast.tess: is never in a shot" in said[1] and "jar" in said[2]


def test_only_what_a_viewer_would_call_broken_is_serious():
    faults = "s1 at 1.0s: tick's head is cut off by the top edge\ns1 at 2.0s: tess stands inside table\ns2 at 3.0s: " + director.EMPTY
    assert len(director.serious(faults)) == 2


def test_a_second_opinion_is_a_help_and_not_a_need(tmp_path, monkeypatch):
    monkeypatch.setattr(director, "clock_of", lambda film: {"lines": [{"start": 0, "speaker": "a", "text": "Hi there, you."}]})
    agent = Scripted({"story": "A cat lies.", "left": "4s", "why": "nothing moves", "problems": ["2s: an empty wall"]}, "no idea")
    agent.stopped = False
    assert "- 2s: an empty wall" in director.stranger(agent, tmp_path, [], **SAY)
    assert director.stranger(agent, tmp_path, [], **SAY) == ""


def test_the_answer_is_never_cut_and_a_long_script_is_noticed():
    line = next(x for _, x in screenplay.lines(PLAY))
    play = {**copy(PLAY), "plain": line["id"]}
    assert line["id"] in {x["id"] for _, x in screenplay.lines(director.apply_notes(play, {"cut": [line["id"]]}))}
    assert any(n.where == "length" for n in screenplay.lint({**copy(PLAY), "aim": 5}))


def test_a_script_that_runs_long_is_cut_but_keeps_its_ends(monkeypatch):
    ids = [x["id"] for _, x in screenplay.lines(PLAY)]
    real = screenplay.lint
    monkeypatch.setattr(screenplay, "lint", lambda play: [screenplay.Note("warn", "length", "too long")] if len(list(screenplay.lines(play))) == len(ids) else [])
    agent = Scripted(ROOM, PLAY, {"cut": [ids[0], ids[1]]})
    play = director.write(agent, "b", OPTIONS, director.PACES["fast"], **SAY)
    left = [x["id"] for _, x in screenplay.lines(play)]
    assert ids[0] in left and ids[1] not in left
    monkeypatch.setattr(screenplay, "lint", real)


def test_a_file_that_could_not_be_saved_does_not_undo_the_last_changes(tmp_path, monkeypatch):
    from flick import director, produce
    (tmp_path / "staging.json").write_text("new")
    tries = []

    def render(film, **_):
        tries.append(1)
        if len(tries) == 1:
            raise produce.RenderError("[mp4 @ 0x5] Unable to re-open film.mp4 output file for the second pass")
        return film / "film.mp4"
    monkeypatch.setattr(produce, "render", render)
    director.final_render(None, tmp_path, {"staging.json": "old"}, log=lambda *_: None)
    assert (tmp_path / "staging.json").read_text() == "new"
