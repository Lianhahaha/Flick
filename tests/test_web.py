import http.client
import json
import os
import threading
import time

import pytest

from flick import accounts, llm, settings
from flick.llm import AgentError, Event, Model
from flick.progress import Progress, Step
from flick.web import room as rooms
from flick.web import server

PLAY = {"title": "Tiny", "logline": "A dot moves.", "aspect": "9:16", "look": "storybook3d", "characters": {"dot": {"name": "Dot", "voice": {"base": "af_heart"}}},
        "shots": [{"id": "one", "mood": "wonder", "action": "Dot waits.", "beats": [{"line": {"id": "l1", "speaker": "dot", "text": "Hello.", "emotion": "joy"}}]}]}
CLOCK = {"duration": 4.0, "frames": 96, "shots": [{"id": "one", "start": 0.0, "end": 4.0}], "lines": [{"id": "l1", "start": 0.5, "end": 1.5}], "marks": {}}


@pytest.fixture
def films(tmp_path, monkeypatch):
    monkeypatch.setattr(rooms, "FILMS", tmp_path / "films")
    monkeypatch.setattr(llm, "installed", lambda: ["claude"])
    monkeypatch.setattr(llm, "models", lambda b: [Model("default", "Default", "Opus 9 · Best", ("low", "high"), True), Model("haiku", "Haiku"), Model("blind", "Blind", sees=False)])
    film = tmp_path / "films" / "tiny"
    (film / "build").mkdir(parents=True)
    (film / "screenplay.json").write_text(json.dumps(PLAY))
    (film / "build" / "timeline.json").write_text(json.dumps(CLOCK))
    (film / "build" / "tiny.mp4").write_bytes(bytes(range(256)) * 8)
    return film


@pytest.fixture
def web(films):
    s = server.Studio()
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield s
    s.stop()
    s.shutdown()
    s.server_close()


def call(s, method, path, body=None, **headers):
    c = http.client.HTTPConnection("127.0.0.1", s.port, timeout=10)
    given = {"Host": f"127.0.0.1:{s.port}", **({"X-Flick": s.token, "Content-Type": "application/json"} if method == "POST" else {}), **{k.replace("_", "-"): v for k, v in headers.items()}}
    c.request(method, path, json.dumps(body or {}) if method == "POST" else None, given)
    r = c.getresponse()
    return r.status, r.read(), dict(r.getheaders())


def wait(check, seconds=5):
    until = time.time() + seconds
    while time.time() < until:
        if check():
            return
        time.sleep(0.02)
    raise AssertionError("it did not happen in time")


# ---------------------------------------------------------------- who may talk to it

def test_only_its_own_page_may_read_or_change_anything(web):
    assert call(web, "GET", "/api/state")[0] == 200
    assert call(web, "GET", "/api/state", Host="evil.example")[0] == 403
    assert call(web, "GET", "/film/tiny/video", Sec_Fetch_Site="cross-site")[0] == 403
    assert call(web, "POST", "/api/prefs", {"sound": False}, X_Flick="guess")[0] == 403
    assert call(web, "POST", "/api/prefs", {"sound": False}, Origin="https://evil.example")[0] == 403
    assert call(web, "POST", "/api/prefs", {"sound": False}, Content_Type="text/plain")[0] == 415
    assert web.room.prefs["sound"] is True
    assert call(web, "POST", "/api/prefs", {"sound": False}, Origin=f"http://127.0.0.1:{web.port}")[0] == 200
    assert web.room.prefs["sound"] is False
    assert web.server_address[0] == "127.0.0.1"


def test_files_outside_the_app_and_the_films_stay_private(web, films):
    (films / "build" / "secret.txt").write_text("no")
    for path in ("/app/../server.py", "/app/%2e%2e/server.py", "/app/../../accounts.py", "/film/../../etc/passwd", "/film/%2e%2e/video", "/film/tiny/frame/..%2fsecret", "/film/tiny/secret.txt", "/app/index.html"):
        status, body, _ = call(web, "GET", path)
        assert status in (400, 404), path
        assert b"def " not in body and b"root:" not in body


def test_a_player_can_jump_about_in_the_video(web):
    whole = bytes(range(256)) * 8
    status, body, head = call(web, "GET", "/film/tiny/video", Range="bytes=100-199")
    assert (status, body, head["Content-Range"]) == (206, whole[100:200], "bytes 100-199/2048")
    assert call(web, "GET", "/film/tiny/video", Range="bytes=-10")[1] == whole[-10:]
    assert call(web, "GET", "/film/tiny/video", Range="bytes=9000-")[0] == 416
    assert 'filename="tiny.mp4"' in call(web, "GET", "/film/tiny/video?save")[2]["Content-Disposition"]


def test_the_page_carries_the_token_and_says_what_is_wrong(web):
    assert web.token.encode() in call(web, "GET", "/")[1]
    status, body, _ = call(web, "POST", "/api/options", {"seconds": 9999})
    assert status == 400 and "5 to 300" in json.loads(body)["error"]
    assert call(web, "POST", "/api/options", {"format": "opera"})[0] == 400
    assert call(web, "POST", "/api/talk", {"film": "gone", "text": "hi"})[0] == 400


# ---------------------------------------------------------------- work

@pytest.fixture
def room(films):
    r = rooms.Room()
    threading.Thread(target=r.worker, daemon=True).start()
    yield r
    r.close()


class Talk:
    def __init__(self, agent=None):
        self.agent = agent

    def close(self):
        pass


def test_a_film_is_made_and_its_story_is_kept(room, films, monkeypatch):
    def make(brief, options, agent, log, show, keep_session, opened):
        p = Progress([Step("write", "Writing", "write", who="x")], show, store=False)
        p.start("write")
        agent.on_event(Event("text", json.dumps(PLAY)[:-12]))
        assert room.live["script"]["lines"] == [{"text": "Hello.", "who": "Dot"}] and room.live["script"]["title"] == "Tiny"
        p.finish("write")
        opened(films)
        return films / "build" / "tiny.mp4", Talk(agent)
    monkeypatch.setattr(rooms.director, "make", make)
    room.make("a dot that moves", {"seconds": 20})
    wait(lambda: room.last)
    assert room.last["status"] == "done" and room.last["film"] == "tiny" and room.session is None
    assert [c["who"] for c in room.chat("tiny")] == ["you", "flick"]


def test_a_failure_before_the_film_exists_gives_the_idea_back(room, monkeypatch):
    def make(*a, **k):
        raise AgentError("not signed in")
    monkeypatch.setattr(rooms.director, "make", make)
    room.make("a dot that moves", {})
    wait(lambda: room.last)
    assert room.last["status"] == "failed" and room.last["text"] == "a dot that moves" and room.last["film"] is None


def test_several_changes_end_in_one_video(room, films, monkeypatch):
    drawn, hold = [], threading.Event()
    monkeypatch.setattr(rooms.Agent, "session", lambda self, *a, **k: Talk(self))

    def revise(session, film, text, log, first, plan, pictures):
        hold.wait(5)
        return f"did: {text.splitlines()[-1]}", "why" not in text.splitlines()[-1]
    monkeypatch.setattr(rooms.director, "revise", revise)
    monkeypatch.setattr(room, "do_render", lambda job: drawn.append(job["draft"]) or "ready")
    room.talk("tiny", "make it blue")
    room.talk("tiny", "why blue?")
    hold.set()
    wait(lambda: drawn and not room.live)
    assert drawn == [True]  # the question came after the change, and the change was still shown
    assert [c["text"] for c in room.chat("tiny") if c["who"] == "flick"] == ["did: make it blue", "did: why blue?"]


def test_a_picture_goes_with_a_message_and_a_path_does_not(room, films, monkeypatch):
    import base64
    import io

    from PIL import Image
    raw, seen = io.BytesIO(), []
    Image.new("RGB", (20, 20), "red").save(raw, "PNG")
    monkeypatch.setattr(rooms.Agent, "session", lambda self, *a, **k: Talk(self))
    monkeypatch.setattr(rooms.director, "revise", lambda session, film, text, log, first, plan, pictures: seen.append((text, list(pictures))) or ("ok", False))
    room.talk("tiny", "like this @/etc/passwd", [{"name": "../a.png", "image": base64.b64encode(raw.getvalue()).decode()}, {"name": "notes.md", "text": "It rains."}])
    wait(lambda: seen and not room.live)
    text, pictures = seen[0]
    assert "It rains." in text and "root:" not in text and len(pictures) == 1 and str(films / "build" / "given") in pictures[0]
    assert room.chat("tiny")[0]["given"] == ["../a.png", "notes.md"]
    for bad in ([{"name": "a.png", "image": "bm90IGEgcGljdHVyZQ=="}], [{"name": "a", "path": "/etc/passwd"}], [{}] * 5, "x"):
        with pytest.raises(rooms.Refused):
            room.talk("tiny", "look", bad)


def test_a_line_can_be_rewritten_without_a_model_and_a_bad_recording_changes_nothing(room, films, monkeypatch):
    monkeypatch.setattr(room, "do_render", lambda job: "")
    monkeypatch.setattr(rooms.produce, "perform", lambda film, **k: None)
    room.line("tiny", "l1", "Goodbye.", "grief")
    wait(lambda: room.last and not room.queue and not room.live)
    said = json.loads((films / "screenplay.json").read_text())["shots"][0]["beats"][0]["line"]
    assert (said["text"], said["emotion"]) == ("Goodbye.", "grief") and room.film("tiny")["undo"] == 1

    def broken(*a, **k):
        raise RuntimeError("no voice")
    monkeypatch.setattr(rooms.produce, "perform", broken)
    room.line("tiny", "l1", "Never heard.", "joy")
    wait(lambda: room.last["status"] == "failed")
    assert "Goodbye." in (films / "screenplay.json").read_text()


def test_stopping_is_not_a_failure_and_the_next_job_still_runs(room, films, monkeypatch):
    started = threading.Event()

    def render(job):
        started.set()
        for _ in range(500):
            room.agent.halt()
            time.sleep(0.01)
    monkeypatch.setattr(room, "do_render", render)
    room.render("tiny", False)
    started.wait(5)
    room.stop()
    wait(lambda: room.last)
    assert room.last["status"] == "stopped" and not room.live
    monkeypatch.setattr(room, "do_render", lambda job: "ready")
    room.render("tiny", True)
    wait(lambda: room.last["status"] == "done")


def test_the_trash_gives_films_back(room, films):
    key = room.delete("tiny")["trash"]
    assert not films.exists() and room.state()["films"] == []
    assert room.put_back(key) == {"film": "tiny"} and (films / "screenplay.json").exists()
    with pytest.raises(rooms.Refused):
        room.put_back("../tiny~1")


def test_only_what_the_account_offers_can_be_chosen(room):
    assert [m["id"] for m in room.models("claude")] == ["default", "haiku"]  # one of them cannot see pictures
    room.use("claude", None, "high")
    assert room.state()["agent"]["model_name"] == "Opus 9" and settings.choice("claude")["effort"] == "high"
    for wrong in (("claude", "haiku", "high"), ("claude", "gpt", None), ("codex", None, None)):
        with pytest.raises(rooms.Refused):
            room.use(*wrong)


# ---------------------------------------------------------------- accounts

def test_a_claude_key_is_kept_private_and_used_only_when_chosen(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-from-the-shell")
    monkeypatch.setattr(accounts, "refused", lambda key: False)
    monkeypatch.setattr(accounts, "run", lambda *a, **k: type("R", (), {"stdout": '{"loggedIn": true, "subscriptionType": "pro"}', "stderr": "", "returncode": 0})())
    monkeypatch.setattr(accounts.shutil, "which", lambda b: b)
    assert accounts.flags("claude") == [] and accounts.status("claude")["use"] == "account"
    accounts.add_key("claude", "  sk-ant-my-own-key-1234 ")
    if os.name != "nt":
        assert (settings.HOME / "keys.json").stat().st_mode & 0o777 == 0o600
    env = accounts.env("claude")
    assert env["FLICK_CLAUDE_KEY"] == "sk-ant-my-own-key-1234" and "ANTHROPIC_API_KEY" not in env and "my-own-key" not in " ".join(accounts.flags("claude"))
    assert "my-own-key" not in json.dumps(accounts.status("claude")) and accounts.status("claude")["key"] == "ends in 1234"
    accounts.choose("account")
    assert "FLICK_CLAUDE_KEY" not in accounts.env("claude") and "ANTHROPIC_API_KEY" not in accounts.env("claude") and accounts.flags("claude") == []
    accounts.remove_key("claude")
    assert accounts.held() is None


def test_keys_go_in_by_the_side_door_never_the_command_line(monkeypatch):
    seen = []
    monkeypatch.setattr(accounts, "run", lambda command, given=None, **k: seen.append((command, given)) or type("R", (), {"stdout": "", "stderr": "bad key sk-secret-0001", "returncode": len(seen) > 2})())
    accounts.add_key("codex", "sk-secret-0001")
    accounts.add_key("opencode", "sk-secret-0001", "openrouter")
    assert all("sk-secret" not in " ".join(c) and "sk-secret" in given for c, given in seen)
    with pytest.raises(accounts.AccountError) as e:
        accounts.add_key("codex", "sk-secret-0001")
    assert "sk-secret" not in str(e.value)
    for wrong in ("short", "has a space in it", ""):
        with pytest.raises(accounts.AccountError):
            accounts.add_key("codex", wrong)
    with pytest.raises(accounts.AccountError):
        accounts.remove_key("opencode", "cred_somebody_elses")


@pytest.mark.skipif(os.name == "nt", reason="needs a Unix terminal")
def test_signing_in_finds_the_address_and_passes_the_code_on(monkeypatch, tmp_path):
    cli = tmp_path / "claude"
    cli.write_text("#!/bin/sh\necho 'Opening. If not, visit: https://claude.ai/oauth/authorize?code=true&state=abc'\nprintf 'Paste code here if prompted > '\nread code\n[ \"$code\" = right-code ]\n")
    cli.chmod(0o755)
    monkeypatch.setenv("PATH", f"{tmp_path}:{os.environ['PATH']}")
    s = accounts.SignIn("claude")
    wait(lambda: s.state == "waiting" and s.needs_code)
    assert s.url == "https://claude.ai/oauth/authorize?code=true&state=abc"
    s.code("right-code")
    wait(lambda: s.state == "done")
    s = accounts.SignIn("claude")
    wait(lambda: s.state == "waiting")
    s.stop()
    wait(lambda: s.p.poll() is not None)
    assert s.state == "stopped"


def test_failures_are_told_in_plain_words_with_a_way_out():
    for raw, fix in (("401 unauthorized", "accounts"), ("usage limit reached", "model"), ("ECONNRESET", "resume")):
        message, detail, way = rooms.plainly(AgentError(raw))
        assert way == fix and detail == raw and raw not in message
    message, _, way = rooms.plainly(KeyError("beats"))
    assert way == "resume" and "beats" not in message
    for kind, way in (("make", "resume"), ("render", "redraw"), ("line", "")):  # only a film offers Carry on
        said = rooms.plainly(rooms.produce.RenderError("frame 9"), kind)
        assert said[2] == way and ("Carry on" in said[0]) == (kind == "make")


def test_notes_show_no_ids():
    shots = [{"id": "s2_kite", "lines": [{"id": "l4", "text": "Then stay up there. Hold on."}]}]
    note = rooms.Room.for_viewers("3s: s2_kite hid her face at l4.start (angle -30)", shots)
    assert "s2_kite" not in note and "l4" not in note and "angle" not in note and "shot 1" in note


def test_a_second_start_reuses_the_first(web, monkeypatch, capsys):
    port = web.server_address[1]
    shown = []
    monkeypatch.setattr(server.webbrowser, "open", shown.append)
    assert server.main(port) == 0
    assert shown == [f"http://127.0.0.1:{port}/"] and "already open" in capsys.readouterr().out


def test_every_look_can_be_seen_and_staged():
    from flick import director
    for look in rooms.LOOKS:
        assert (server.APP / "looks" / f"{look}.webp").exists()
    assert "toy world" in director.guide("blocking", "toy3d") and "toy world" not in director.guide("blocking", "storybook3d")
    assert "blocks3d" not in rooms.LOOKS
    assert "town" in director.staging.WORDS["sets"] and "shop" in director.staging.WORDS["props"]


# ---------------------------------------------------------------- stories to choose from, people to bring back, and what a post needs

IDEAS = {"best": 1, "ideas": [{"rule": "It rains upwards here.", "cost": "a", "life": ["b"], "change": "c", "truth": "d", "last": "e"}, {"rule": "Nobody owns a door.", "cost": "a", "life": ["b"], "change": "It locked.", "truth": "the secret", "last": "e"}]}


def test_a_story_is_pitched_chosen_and_made(room, films, monkeypatch):
    made = {}
    monkeypatch.setattr(rooms.Agent, "ask_json", lambda self, prompt, *a, **k: IDEAS)
    monkeypatch.setattr(rooms.director, "make", lambda brief, options, *a, opened, **k: (made.update(brief=brief, **options), opened(films), (films / "build" / "tiny.mp4", Talk()))[-1])
    with pytest.raises(rooms.Refused):
        room.make("", {}, pitch=0)                          # nothing has been pitched yet
    room.pitch("doors")
    wait(lambda: room.last)
    told = room.state()["pitches"]
    assert [x["rule"] for x in told["ideas"]] == ["Nobody owns a door.", "It rains upwards here."]
    assert "the secret" not in json.dumps(told)             # the page must not give the ending away
    with pytest.raises(rooms.Refused):
        room.make("", {}, pitch=2)
    room.last = None
    room.make("", {"format": "explainer"}, pitch=0)
    wait(lambda: room.last)
    assert made["brief"] == "doors" and made["idea"]["rule"] == "Nobody owns a door." and made["format"] == "world"
    room.unpitch()
    assert room.state()["pitches"] is None


def test_people_with_a_close_up_can_come_back(web, films):
    assert json.loads(call(web, "GET", "/api/cast")[1]) == {"cast": []}   # no staging, nobody to show
    (films / "staging.json").write_text(json.dumps({"shots": {"one": {"camera": [{"on": "dot", "size": "close"}]}}}))
    found = json.loads(call(web, "GET", "/api/cast")[1])["cast"]
    assert [(c["name"], c["film"], c["at"]) for c in found] == [("Dot", "tiny", 1.6)]
    (films / "staging.json").write_text("[1]")
    assert json.loads(call(web, "GET", "/api/cast")[1]) == {"cast": []}


def test_captions_come_as_a_file(web, films):
    clock = {**CLOCK, "lines": [{"id": "l1", "text": "One two", "start": 61.5, "end": 63.0, "words": [{"w": w, "start": i * .5, "end": i * .5 + .5} for i, w in enumerate("a b c d e f g h".split())]}]}
    (films / "build" / "timeline.json").write_text(json.dumps(clock))
    status, body, head = call(web, "GET", "/film/tiny/captions")
    assert status == 200 and "tiny.srt" in head["Content-Disposition"]
    assert body.decode() == "1\n00:01:01,500 --> 00:01:05,000\na b c d e f g\n\n2\n00:01:05,000 --> 00:01:05,500\nh\n\n"
    assert call(web, "GET", "/film/tiny/cover?at=1")[0] == 400  # these bytes are no video: said in words, not a crash


def test_a_video_can_be_studied_and_forgotten(web, monkeypatch):
    seen = []
    one = {"title": "A hit", "seconds": 60, "shot": 1.3, "first_ten": 7, "moving": .8, "moves": {"push in": 3}, "words_a_minute": 250, "opens": "In this town.", "views": 9, "text": "all of its words"}
    monkeypatch.setattr(rooms.study, "look_at", lambda link: seen.append(link) or one)
    for bad in ("", "/etc/passwd", "file:///etc/passwd", "http://127.0.0.1/x", "http://localhost/x", "http://printer.local/x", "https://a.com:22/x", "https://me:pw@a.com/x"):
        assert call(web, "POST", "/api/study", {"link": bad})[0] == 400
    assert call(web, "POST", "/api/study", {"link": "https://youtube.com/shorts/abc"})[0] == 200
    wait(lambda: web.room.studied)
    state = json.loads(call(web, "GET", "/api/state")[1])
    assert seen == ["https://youtube.com/shorts/abc"] and state["study"]["words_a_minute"] == 250 and "all of its words" not in json.dumps(state)
    assert settings.load()["study"]["shot"] == 1.3
    call(web, "POST", "/api/unstudy")
    assert settings.load()["study"] is None and not web.room.studied


def test_the_script_can_be_read_and_changed_before_it_is_filmed(room, films, monkeypatch):
    asked = []
    (films / "build" / "tiny.mp4").unlink()
    monkeypatch.setattr(rooms.director, "make", lambda brief, options, *a, opened, **k: (asked.append(options.get("approve")), opened(films), (films, None))[-1])
    with pytest.raises(rooms.Refused):
        room.set_options({"approve": "yes"})
    room.set_options({"approve": True})
    room.make("a dot that moves", {})
    wait(lambda: room.last)
    assert asked == [True] and room.last["film"] == "tiny" and "ready for you to read" in room.last["message"]
    monkeypatch.setattr(rooms.produce, "perform", lambda *a, **k: pytest.fail("nothing is recorded before it is approved"))
    room.last = None
    room.line("tiny", "l1", "Hello again.", "joy")
    wait(lambda: room.last)
    assert room.last["status"] == "done" and "Hello again." in (films / "screenplay.json").read_text()
    with pytest.raises(rooms.Refused, match="not been filmed"):
        room.talk("tiny", "make it blue")


def test_a_film_stops_after_the_script_when_asked(tmp_path, monkeypatch):
    from flick import director
    monkeypatch.setattr(director, "ROOT", tmp_path)
    monkeypatch.setattr(director, "warm_up", lambda: None)
    monkeypatch.setattr(director, "write", lambda *a, **k: PLAY)
    out = director.make("a dot", {"approve": True, "seconds": 10}, llm.Agent("claude"), log=lambda *_: None)
    assert (out / "screenplay.json").exists() and (out / "build" / "timeline.json").exists() and not (out / "scene.js").exists()


def test_the_narrator_can_be_heard_and_chosen(web, tmp_path, monkeypatch):
    from flick import voice
    (tmp_path / "samples").mkdir()
    (tmp_path / "samples" / "bm_fable.wav").write_bytes(b"RIFF")
    monkeypatch.setattr(voice, "MODELS", tmp_path)
    status, body, head = call(web, "GET", "/voice/bm_fable")
    assert (status, body, head["Content-Type"]) == (200, b"RIFF", "audio/wav")
    assert call(web, "GET", "/voice/..%2Fsecret")[0] == 400
    assert call(web, "POST", "/api/options", {"voice": "nobody"})[0] == 400
    assert call(web, "POST", "/api/options", {"voice": "bm_fable"})[0] == 200 and web.room.options["voice"] == "bm_fable"


def test_the_chosen_voice_tells_the_film_and_nobody_shares_it():
    from flick import cast
    play = {"characters": {"a": {"narrator": True, "voice": {"ref": "af_sky", "pitch": 3}}, "b": {"voice": {"ref": "bm_fable", "pitch": -2}}}, "shots": []}
    cast.narrate(play, "bm_fable")
    assert play["characters"]["a"]["voice"] == {"ref": "bm_fable"} and play["characters"]["b"]["voice"] == {"ref": "af_sky", "pitch": -2}
    talk = {"characters": {"a": {}, "b": {}}, "shots": [{"lines": [{"speaker": "b"}, {"speaker": "b"}, {"speaker": "a"}]}]}
    assert cast.narrate(talk, "am_puck")["characters"] == {"a": {}, "b": {"voice": {"ref": "am_puck"}}} and cast.narrate(talk, None) is talk


def test_the_next_part_is_of_a_film_that_is_there_and_is_not_a_setting(room, monkeypatch):
    monkeypatch.setattr(room, "add", lambda kind, film, text, **more: more["options"])
    assert room.make("The next part.", {"after": "tiny"})["after"] == "tiny"
    for wrong in ("gone", "../tiny", 3):
        with pytest.raises(rooms.Refused):
            room.make("The next part.", {"after": wrong})
    monkeypatch.setattr(rooms.settings, "save", lambda **k: None)
    room.set_options({"after": "tiny", "pace": "fast"})
    assert "after" not in room.options
