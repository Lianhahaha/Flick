"""Somebody's own script stays theirs, and ideas are finished before they are written."""

import json

import pytest

from flick import director, screenplay, writers

SCENE = """Use my script word for word, at a bus stop:

Snail: You're early.
Postman (tired): The bus is late.
Snail: I've been walking here since March, and I would like that noted, because nobody at this stop has ever once asked me how my journey was or offered me a seat.
Postman: Which bus are you catching? (looks at watch)
Snail: The one I missed."""


def test_a_script_in_a_message_is_found():
    script = writers.own_script(SCENE)
    assert {who for who, _ in script.lines} == {"Snail", "Postman"}
    assert script.lines[0] == ("Snail", "You're early.")
    assert "Postman: tired" in script.notes and "looks at watch" in " ".join(script.notes)
    assert not any("watch" in text for _, text in script.lines)


def test_names_above_the_words_are_a_script_too():
    script = writers.own_script("MAYA\nIs somebody there?\n\nMONSTER\nNobody you would know.\n\nMAYA\nFine, good night then.")
    assert [who for who, _ in script.lines] == ["MAYA", "MONSTER", "MAYA"]


def test_narration_that_was_offered_is_a_script():
    script = writers.own_script("Here is my narration, word for word: The sea was here before the moon had a name, and it will be here after everybody who ever named it has gone home.")
    assert script.lines[0][0] == "Narrator" and script.words == 24


@pytest.mark.parametrize("brief", [
    "a cat who hates mondays",
    "write a script about dogs: they are loyal and they love us and I want it to be sad and long and deep with a lot of meaning",
    "make a film with narration about whales: how they sing, why they sing, who is listening, and what happens when the sea gets too loud for them",
    "Format: story\nLength: 45\nTone: dark\nA boy finds a key",
    "Improve my script:\nA: hi there you\nB: hello to you too\nA: bye then my friend",
])
def test_an_idea_is_not_mistaken_for_a_script(brief):
    assert writers.own_script(brief) is None


def test_every_word_survives_whatever_the_model_sends_back():
    script = writers.own_script(SCENE)
    wrong = {"title": "t", "logline": "l", "characters": {"snail": {"name": "Snail"}}, "shots": [
        {"id": "a", "beats": [{"line": {"id": "l03", "speaker": "snail", "text": "I improved this.", "emotion": "joy"}}, {"mark": "m"}, {"line": {"id": "l01", "speaker": "ghost", "text": "Hi!"}}]},
        {"id": "b", "beats": [{"line": {"id": "extra", "speaker": "snail", "text": "An extra joke."}}]}]}
    play = writers.keep_words(json.loads(json.dumps(wrong)), script)
    assert [x["text"] for _, x in screenplay.lines(play)] == [text for _, text in script.lines]
    assert not [n for n in screenplay.lint(play) if n.level == "error"]
    said = " ".join(x["text"] for _, x in screenplay.lines(play) if play["characters"][x["speaker"]]["name"] == "Snail")
    assert "I've been walking here since March, and I would like that noted, because nobody at this stop has ever once asked me how my journey was or offered me a seat." in said


def test_nobody_rewrites_or_marks_their_script():
    asked = []

    class Once:
        def session(self, *_, **kw):
            assert not kw["web"]
            return self
        __enter__ = lambda self: self
        __exit__ = lambda self, *_: None

        def send(self, prompt, *_):
            asked.append(prompt)
            return json.dumps({"title": "t", "logline": "l", "characters": {"snail": {"name": "Snail"}}, "shots": [{"id": "a", "beats": [{"hold": 1}]}]})
    play = director.write(Once(), SCENE, {"seconds": 20, "aspect": "9:16", "look": "storybook3d", "format": "explainer"}, director.PACES["best"], lambda *_: None)
    assert len(asked) == 1 and play["own"] and screenplay.lint(play) == []


def test_the_finished_pitch_beats_the_favourite():
    from tests.test_agent import PITCH
    thin = {"situation": "a host explains hearts"}
    assert writers.choose({"pitches": [thin, PITCH], "best": 0}) is PITCH
    assert writers.gaps(PITCH) == [] and len(writers.gaps(thin)) > 4
    assert writers.choose({"pitches": []}) is None and writers.choose(None) is None
