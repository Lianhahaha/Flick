from flick import settings, studio
from flick.llm import Event, Model


def make(monkeypatch):
    monkeypatch.setenv("FLICK_AGENT", "claude")
    s = studio.Studio()
    monkeypatch.setattr(studio.llm, "installed", lambda: ["claude"])
    s.catalogue["claude"] = [Model("opus", "Opus", "", ("low", "high", "max")), Model("blind", "Blind", sees=False), Model("haiku", "Haiku")]
    return s


def test_choosing_a_model_then_its_effort_is_remembered(monkeypatch):
    s, asked = make(monkeypatch), []

    def ask(title, rows):
        asked.append([r[0] for r in rows])
        return [0, 3][len(asked) - 1]
    s.command("/model", ask)
    assert asked == [["Opus", "Haiku"], ["auto", "low", "high", "max"]]
    assert settings.choice("claude") == {"model": "opus", "effort": "max"}
    assert s.agent.signature == "claude/opus/max"


def test_free_text_starts_a_film_or_changes_the_open_one(monkeypatch, tmp_path):
    s, did = make(monkeypatch), []
    monkeypatch.setattr(s, "make", lambda text: did.append(("make", text)))
    monkeypatch.setattr(s, "talk", lambda text: did.append(("talk", text)))
    s.hear("a lonely robot", None)
    s.hear("make it blue", None)  # typed while the first is still waiting
    s.jobs.put(None)
    s.worker()
    assert did == [("make", "a lonely robot"), ("talk", "make it blue")]


def test_a_failed_turn_does_not_end_the_conversation(monkeypatch, capsys):
    s = make(monkeypatch)
    s.jobs.put(("working", lambda: 1 / 0))
    s.jobs.put(("working", lambda: s.screen.say("still here")))
    s.jobs.put(None)
    s.worker()
    assert "still here" in capsys.readouterr().out and not s.busy


def test_plans_are_counted_and_talk_is_shown(capsys):
    screen = studio.Screen()
    for piece in ('{"cast":', ' {"a":\n 1}}'):
        screen.hear(Event("text", piece))
    screen.fresh()
    for piece in ("Her eyes ", "drop now.\n", "Next"):
        screen.hear(Event("text", piece))
    screen.flush()
    assert capsys.readouterr().out == "Her eyes drop now.\nNext\n"


def test_unknown_commands_get_the_list_and_settings_stick(monkeypatch, capsys):
    s = make(monkeypatch)
    assert s.command("/nonsense", None) and "/model" in capsys.readouterr().out
    s.command("/seconds 30", None)
    s.command("/format explainer", None)
    assert s.seconds() == 30 and settings.load()["film"]["format"] == "explainer"
    assert not s.command("/quit", None)
