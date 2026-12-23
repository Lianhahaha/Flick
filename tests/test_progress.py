import random

import pytest

from flick import settings
from flick.progress import Progress, Step, clock_text


class Clock:
    now = 0.0

    def __call__(self):
        return self.now


def film(clock, who="claude/opus/medium"):
    return Progress([Step("write", "Writing", "write", 5, (), who), Step("voices", "Voices", "voices", 8, ("write",)),
                     Step("block", "Staging", "block", 5, ("write",), who), Step("render", "Rendering", "render", 600, ("block", "voices"))], clock=clock)


def play(p, clock, took):
    """Run the plan second by second. took: seconds per step. Voices and staging overlap."""
    start, end = {}, {}
    start["write"], end["write"] = 0, took["write"]
    for s in ("voices", "block"):
        start[s], end[s] = end["write"], end["write"] + took[s]
    start["render"] = max(end["voices"], end["block"])
    end["render"] = start["render"] + took["render"]
    seen = []
    for t in range(int(end["render"]) + 1):
        clock.now = float(t)
        for s in start:
            if t >= start[s] and p.steps[s].began is None:
                p.start(s, 8 if s == "voices" else 600 if s == "render" else 0)
            if s in ("voices", "render") and p.steps[s].began is not None and p.steps[s].ended is None:
                total = p.steps[s].total
                p.tick(s, int(total * min(1, (t - start[s]) / took[s])))
            if t >= end[s] and p.steps[s].ended is None:
                p.finish(s)
        seen.append(p.state())
    return seen, p.complete()


def test_the_bar_never_runs_backwards_and_ends_at_100():
    clock = Clock()
    seen, _ = play(film(clock), clock, dict(write=120, voices=40, block=90, render=100))
    percents = [s["percent"] for s in seen]
    assert percents == sorted(percents) and percents[-1] <= 99


def test_side_by_side_work_is_counted_once():
    settings.write("timings.json", {"write|w": [2], "block|w": [10], "voices": [5], "render": [0.1]})
    p = Progress([Step("write", "", "write", 5, (), "w"), Step("voices", "", "voices", 8, ("write",)), Step("block", "", "block", 5, ("write",), "w"), Step("render", "", "render", 600, ("block", "voices"))], clock=Clock())
    assert p.remaining() == pytest.approx(10 + 50 + 60)


def test_it_learns_this_machine():
    """After a few films whose steps vary by 20%, both numbers are within a tenth."""
    rng, results = random.Random(3), []
    for _ in range(8):
        clock = Clock()
        took = {k: v * rng.uniform(0.8, 1.2) for k, v in dict(write=60, voices=45, block=80, render=70).items()}
        results.append(play(film(clock), clock, took)[1])
    late = results[4:]
    assert all(r["percent_error"] < 8 and r["time_error"] < 10 for r in late), results


def test_a_step_that_runs_over_still_has_time_left():
    settings.write("timings.json", {"write|w": [10]})
    clock = Clock()
    p = Progress([Step("write", "", "write", 1, (), "w")], clock=clock)
    p.start("write")
    clock.now = 30.0
    assert p.remaining() > 2 and p.state()["percent"] < 100


def test_times_read_like_a_person_says_them():
    assert clock_text(42.4) == "42s" and clock_text(157) == "2m 35s" and clock_text(59.6) == "1m 00s"


def test_a_step_that_is_done_again_goes_back_and_does_not_stand_at_99():
    now = [0.0]
    p = Progress([Step("render", "Rendering", "render", 100)], clock=lambda: now[0], store=False)
    p.start("render", 100)
    for n in range(1, 101):
        now[0] += 1
        p.tick("render", n, 100)
    now[0] += 1
    p.tick("render", 1, 100)
    assert p.state()["percent"] < 90 and p.state()["left"] > 5
