import shutil
import subprocess

import numpy as np
import pytest

from flick import study

needs_ffmpeg = pytest.mark.skipif(not shutil.which("ffmpeg"), reason="needs ffmpeg")


def picture(seed, w=360, h=640):
    small = np.random.default_rng(seed).integers(20, 235, (20, 12, 3), dtype=np.uint8)
    return small.repeat(32, 0).repeat(30, 1)[:h, :w]


@needs_ffmpeg
def test_cuts_and_camera_moves_are_seen(tmp_path):
    fps, film = 24, []
    for shot, how in enumerate(("still", "push in", "pan")):
        big = np.kron(picture(shot), np.ones((2, 2, 1), np.uint8))
        for i in range(36):
            u = i / 36
            w, h, x = (360, 640, 180) if how == "still" else (int(360 * (1 - .3 * u)) // 2 * 2, int(640 * (1 - .3 * u)) // 2 * 2, 180) if how == "push in" else (360, 640, int(180 + 120 * u))
            top, left = (1280 - h) // 2, x if how == "pan" else (720 - w) // 2
            part = big[top:top + h, left:left + w]
            film.append(part[np.linspace(0, h - 1, 320).astype(int)][:, np.linspace(0, w - 1, 180).astype(int)])
    raw = np.stack(film).tobytes()
    out = tmp_path / "a.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "180x320", "-r", str(fps), "-i", "-", "-pix_fmt", "yuv420p", str(out)], input=raw, check=True)
    found = study.study(out, "Test")
    assert [round(s["at"], 1) for s in found["each"]] == [0, 1.5, 3.0]
    assert [s["move"] for s in found["each"]] == ["still", "push in", "pan"]
    assert "words" not in found and "| Test |" in study.table([found])


def test_what_videos_share_is_the_middle_of_them():
    one = {"seconds": 60, "shot": 1.2, "first_ten": 7, "moving": .8, "moves": {"still": 1, "pan": 2}, "words_a_minute": 250}
    both = study.shared([one, {**one, "shot": 1.6, "words_a_minute": 270}])
    assert both["shot"] == 1.4 and both["words_a_minute"] == 260 and both["moves"]["pan"] == 4


def test_a_missing_file_is_said_plainly():
    with pytest.raises(ValueError, match="no video at"):
        study.look_at("/nowhere/x.mp4")


def test_a_studied_pace_is_followed_within_reason():
    from flick import tale
    assert study.told_like({}, 3.9) == (3.9, None)
    assert study.told_like({"study": {"words_a_minute": 400, "shot": .4}}, 3.9) == (4.3, 1.1)
    raw = {"characters": {"a": {"name": "A", "teller": True}}, "lines": [{"text": "In my town nobody sleeps.", "see": "a town"}]}
    play = tale.compile_play(raw, {"study": {"words_a_minute": 200, "shot": 2}})
    assert play["picture"] == 2 and play["shots"][0]["beats"][0]["line"]["pace"] == 3.33
