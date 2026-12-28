import numpy as np
import pytest

pytest.importorskip("scipy")

from flick import lipsync, mix, score  # noqa: E402
from flick.voice import SR, align, trim, word_errors, write_wav  # noqa: E402


@pytest.mark.parametrize("name", score.EFFECTS)
def test_effects_are_audible_finite_and_end_quietly(name):
    x = score.fx(name, np.random.default_rng(1))
    assert np.isfinite(x).all() and 0.5 < np.abs(x).max() <= 1.001
    assert np.abs(x[-10:]).max() < 0.05


@pytest.mark.parametrize("part", [0, 1, 2])  # slow, so that three can run beside each other
def test_every_mood_can_be_played(part):
    for mood in list(score.MOODS)[part::3]:
        music = score.section(mood, 3.0, 0.7, 38, score.LULLABY, np.random.default_rng(2), 0)
        assert np.isfinite(music).all()
        assert (np.abs(music).max() > 0.01) == (mood != "silence")


def test_music_ducks_under_speech_and_comes_back():
    voice = np.zeros((2, score.SR * 4))
    voice[:, score.SR:score.SR * 2] = 0.4
    curve = mix.duck(voice, 8)
    assert curve[0] == pytest.approx(1, abs=0.01)
    assert curve[int(score.SR * 1.6)] < 0.45
    assert curve[-1] > 0.9


def test_takes_with_wrong_words_score_worse():
    assert word_errors("She always knew.", "she always knew") == 0
    assert word_errors("She always knew.", "she knew") == pytest.approx(1 / 3)
    assert word_errors("Day nine hundred and one.", "Day 901") == 0
    assert word_errors("Sixty percent.", "60 %") == word_errors("Sixty percent.", "60%") == 0
    assert word_errors("It cost five hundred dollars.", "It cost $500.") == 0
    assert word_errors("Sixty percent.", "60 per C, SETI -R -S.") > .5
    assert word_errors("Eleven thousand. All used.", "11 ,000, all used.") == 0


def test_a_name_the_ear_does_not_know_is_not_a_bad_read():
    said, heard = "Mina's doing it! Everybody fall over!", "Venus doing it, everybody fall over."
    assert word_errors(said, heard, {"mina", "minas"}) < .05 < word_errors(said, heard)
    assert word_errors(said, "Venus doing it, everybody fell under.", {"mina", "minas"}) > .3
    assert align("She knew.", [{"w": "She", "start": 0, "end": .2}], 1.0) == []


def test_trim_removes_silence_but_keeps_the_word():
    t = np.arange(SR) / SR
    audio = np.concatenate([np.zeros(SR), np.sin(2 * np.pi * 200 * t) * 0.5, np.zeros(SR)]).astype(np.float32)
    assert 1.0 <= len(trim(audio)) / SR < 1.3


def test_lipsync_without_rhubarb_follows_loudness(tmp_path):
    t = np.arange(SR) / SR
    write_wav(tmp_path / "a.wav", np.concatenate([np.zeros(SR), np.sin(2 * np.pi * 200 * t) * 0.5]).astype(np.float32))
    shapes = lipsync.from_loudness(tmp_path / "a.wav")
    assert shapes[2]["value"] == "X" and shapes[-3]["value"] == "D"


def test_one_misheard_word_in_a_short_line_is_not_a_broken_take():
    from flick.voice import GARBLED, word_errors
    assert 0 < word_errors("Halt! Intruder!", "Hulk Intruder.") <= GARBLED
    assert word_errors("It works!", "and get dow. I'm twenty") > GARBLED


def test_good_takes_are_not_read_again():
    from flick.voice import good
    take = dict(errors=0, melody=5.0, rate=4.1, voiced=0.8, heard="But that stamp is how you know")
    assert good(take, {"range": 1})                                            # brisk, but human
    assert not good({**take, "rate": 6}, {"range": 1})
    assert good({**take, "melody": 0.0, "voiced": 0.0}, {"range": 1, "breath": 0.5})  # whispers have no pitch
    assert not good({**take, "melody": 0.0}, {"range": 1})


def test_ordinals_and_rambling_takes():
    from flick.voice import is_garbled, word_errors
    assert word_errors("A tenth of the twenty-first", "A 10th of the 21st") == 0
    assert is_garbled(dict(errors=0.2, rate=0.64)) and not is_garbled(dict(errors=0.0, rate=1.1))


def test_tone_tells_feelings_apart():
    from flick.voice import DIRECTION, TONE, off_tone, syllables
    calm = {"pitch": 110.0, "move": 2.6, "pace": 4.2}
    shout = {"pitch": 110 * 2 ** (2.6 / 12), "move": 3.5, "pace": 4.2 * 1.1}
    assert off_tone(shout, calm, "anger") < 0.1 < 1 < off_tone(shout, calm, "grief")
    assert off_tone(calm, calm, "neutral") == 0 and off_tone(calm, calm, "joy") > 0.5
    assert off_tone({"pitch": None, "move": None, "pace": 3.8}, calm, "whisper") < 0.2  # a whisper has no pitch to judge
    assert set(TONE) == set(DIRECTION)
    assert syllables("Everyone has the same mark.") in (7, 8)


def test_a_nudge_moves_towards_the_feeling_and_stays_small():
    pytest.importorskip("librosa")
    from flick.voice import nudge, voiceprint
    t = np.arange(SR * 2) / SR
    flat = (np.sin(2 * np.pi * 120 * t + 2 * np.sin(2 * np.pi * 3 * t)) * 0.4).astype(np.float32)
    now = voiceprint(flat, "one two three four five six")
    up = voiceprint(nudge(flat, now, now, "anger"), "one two three four five six")
    down = voiceprint(nudge(flat, now, now, "menace"), "one two three four five six")
    assert down["pitch"] < now["pitch"] < up["pitch"] <= now["pitch"] * 2 ** (1.2 / 12)


def test_a_sound_nobody_has_is_the_nearest_one_or_none():
    assert [score.closest(x) for x in ("tick", "clock_tick", "Door Slam", "footsteps", "wosh", "kazoo", None)] == ["tick", "tick", "slam", "step", "whoosh", None, None]


def test_nothing_is_heard_that_the_script_did_not_ask_for():
    from flick.timeline import compile_timeline
    line = lambda n, text: {"line": {"id": f"l{n}", "speaker": "a", "text": text, "over": True}}
    shot = lambda n, text, mood="mischief", place="town": {"id": f"s{n}", "place": place, "outside": True, "mood": mood, "action": "the sea like a lost dog", "beats": [line(n, text)]}
    play = {"title": "t", "format": "world", "places": {"town": "a harbour town by the sea"}, "characters": {"a": {}}, "sfx": [{"at": "s2", "sound": "roar"}],
            "shots": [shot(1, "He waves at it."), shot(2, "He fell asleep."), shot(3, "And then it all rose.", "action", "hill")]}
    clock = compile_timeline(play)
    assert clock["sfx"] == play["sfx"] and "beds" not in clock
    assert not {"creak", "creak_soft", "rope"} & set(score.EFFECTS) and not any(map(score.closest, ("creak", "creak_soft", "door_creak", "creaking door", "groaning", "rope")))
    assert not {"wave", "snore"} & set(score.EFFECTS) and score.closest("snoring") is None and score.closest("waves") is None


def test_a_passage_is_cut_where_it_is_quiet_and_only_if_every_word_is_there():
    from flick.voice import SR, cut_up, passages
    talk = lambda s: (np.sin(np.arange(int(s * SR)) * .05) * .3).astype(np.float32)
    hush = lambda s: np.zeros(int(s * SR), np.float32)
    audio = np.concatenate([talk(1), hush(.3), talk(1)])
    words = [{"w": w, "start": t, "end": t + .3} for w, t in (("My", 0), ("name", .3), ("is", .5), ("Ida.", .7), ("I", 1.3), ("clean", 1.5), ("windows.", 1.9))]
    parts = cut_up(audio, ["My name is Ida.", "I clean windows."], words)
    assert parts and 1.0 <= len(parts[0][0]) / SR <= 1.3 and sum(len(p) for p, _ in parts) == len(audio)
    assert parts[1][1][0]["w"] == "I" and parts[1][1][0]["start"] < .3
    assert cut_up(audio, ["My name is Ida.", "I clean the boats and sing."], words) is None
    line = lambda who, how, text="One two three four.": {"speaker": who, "emotion": how, "text": text, "pace": 3.9}
    assert [len(r) for r in passages([line("a", "neutral"), line("a", "deadpan"), line("b", "neutral"), line("a", "panic"), line("a", "resigned")])] == [2, 1, 1, 1]


def test_a_person_is_one_voice_that_is_left_alone(tmp_path, monkeypatch):
    from flick import voice
    monkeypatch.setattr(voice, "PEOPLE", tmp_path)
    child, creature = {"ref": "bf_lily", "pitch": 2}, {"ref": "bf_lily", "pitch": -4}
    assert voice.person("bf_lily") is None and voice.tuning(child) == 2
    (tmp_path / "bf_lily").mkdir()
    for mood in ("calm", "scared"):
        (tmp_path / "bf_lily" / f"{mood}.ogg").write_bytes(b"x")
    assert voice.person("bf_lily", "fear").stem == "scared"
    assert voice.person("bf_lily", "joy").stem == voice.person("bf_lily", "deadpan").stem == "calm"  # a mood that was never recorded is played from the calm one
    assert voice.tuning(child) == 0 and voice.tuning(creature) == -4
    assert set(voice.MOOD) <= set(voice.DIRECTION)


def test_a_laugh_is_not_a_word_that_went_wrong():
    from flick.voice import noises
    heard = [{"w": w} for w in ("And", "he", "stood", "there.", "Ha", "ha", "ha!", "Oh", "no.")]
    assert [w["w"] for w in noises(["And he stood there, [laugh] oh no."], heard)] == ["And", "he", "stood", "there.", "Oh", "no."]


def test_a_sentence_is_never_taken_apart():
    from flick.voice import breaths, passages
    line = lambda i, emotion, of=None, n=6: {"id": i, "speaker": "a", "text": "word " * n, "emotion": emotion, "pace": 2.7, **({"of": of} if of else {})}
    said = [line("l1", "sad", n=20), line("l1b", "sad", "l1", 20), line("l1c", "sad", "l1", 20), line("l2", "sad"), line("l3", "joy"), line("l3b", "joy", "l3")]
    assert [len(x) for x in breaths(said)] == [3, 1, 2]
    assert [[x["id"] for x in run] for run in passages(said)] == [["l1", "l1b", "l1c"], ["l2"], ["l3", "l3b"]]


def test_somebody_calm_pauses_longer_and_says_the_words_as_fast():
    from flick.voice import SR, rests
    t = np.arange(SR // 2) / SR
    tone, gap = (.3 * np.sin(2 * np.pi * 200 * t)).astype(np.float32), np.zeros(SR // 10, np.float32)
    audio = np.concatenate([tone, gap, tone, gap, tone])
    heard = [{"w": "One,", "start": 0, "end": .5}, {"w": "two.", "start": .6, "end": 1.1}, {"w": "Three.", "start": 1.2, "end": 1.7}]
    more, words = rests(audio, "One, two. Three.", heard, 1.3)
    assert len(audio) / SR + .5 < len(more) / SR <= 3 / 1.3 + .05
    comma, stop = words[1]["start"] - words[0]["end"], words[2]["start"] - words[1]["end"]
    assert .25 < comma < stop < .65 and abs((words[1]["end"] - words[1]["start"]) - .5) < .002
    assert np.abs(more[int((words[1]["end"] + .05) * SR):int((words[2]["start"] - .05) * SR)]).max() < .01
    assert rests(audio, "One, two. Three.", heard, 5)[0] is audio


def test_the_voice_one_chooses_by_ear_is_the_one_that_tells_the_film(tmp_path, monkeypatch):
    import soundfile as sf
    from flick import cast, voice
    monkeypatch.setattr(voice, "MODELS", tmp_path)
    heard, sr = sf.read(voice.sample(cast.TELLER))
    real, _ = sf.read(voice.person(cast.TELLER))
    assert sr == voice.SR and len(heard) == len(real) and np.corrcoef(heard, real)[0, 1] > .99
    assert (voice.PEOPLE / cast.TELLER / "calm.txt").read_text().strip()
