"""The meter that finds glitching arms."""

from flick.motion import twitches

REST = [0.0, 0.0, 0.0, 1.0]


def frame(t, x, cut=0, roll=REST):
    joints = {j: [x, 0.5, 0.0] for j in ("foreL", "foreR", "handL", "handR", "shinL", "shinR", "footL", "footR")}
    return {"t": t, "shot": "a", "cut": cut, "at": {"nell": joints | {"rollL": roll, "rollR": roll}}}


def test_a_steady_hand_is_not_a_twitch():
    assert twitches([frame(i / 24, i * 0.03) for i in range(10)]) == []


def test_a_jumping_hand_is_found():
    found = twitches([frame(0, 0), frame(1 / 24, 0), frame(2 / 24, 0.3), frame(3 / 24, 0.3)])
    assert found and {"nell"} == {x["who"] for x in found}


def test_a_cut_hides_a_jump():
    assert twitches([frame(0, 0), frame(1 / 24, 0), frame(2 / 24, 0.3, cut=1), frame(3 / 24, 0.3, cut=1)]) == []


def test_an_elbow_that_flips_is_found():
    flipped = [0.0, 1.0, 0.0, 0.0]
    assert "rollL" in {x["joint"] for x in twitches([frame(0, 0), frame(1 / 24, 0), frame(2 / 24, 0, roll=flipped)])}
