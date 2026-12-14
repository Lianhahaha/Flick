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


def test_every_mood_can_be_played():
    for mood in score.MOODS:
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
