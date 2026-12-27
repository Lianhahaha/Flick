import re

from flick import director, timeline
from flick.llm import ROOT
from flick.looks import DEFAULT, LOOKS, base

STAGE = (ROOT / "flick/stage/styles.js").read_text(encoding="utf-8")


def test_every_style_has_both_its_halves():
    drawn = dict(re.findall(r"(\w+): \{ base: '(\w+)'", STAGE))
    assert drawn == {k: b for k, (_, _, b) in LOOKS.items()} and DEFAULT in LOOKS
    for finish in re.findall(r"finish: '(\w+)'", STAGE):
        assert f"\n  {finish}: `" in STAGE


def test_the_director_hears_which_figures_a_style_has():
    assert "toy world" in director.guide("blocking", "bricks") and "toy world" not in director.guide("blocking", "storybook3d") and "toy world" in director.guide("blocking", "clay") and base("gone") == "soft"


def test_a_style_reaches_the_stage():
    play = {"title": "x", "look": "clay", "shots": [{"id": "s", "beats": [{"hold": 1}]}]}
    assert timeline.compile_timeline(play, {})["look"] == "clay"


def test_what_a_toy_can_wear_everybody_can():
    stage = ROOT / "flick/stage/library"
    worn = re.search(r"  - wear: (.*?)\n(?=  - |- )", (ROOT / "flick/guides/toy.md").read_text(encoding="utf-8"), re.S)[1].replace("(", " ").split()
    soft = (stage / "actor.js").read_text(encoding="utf-8")
    missing = [w for w in worn[:18] if not re.search(rf"\n    {w}: \(\) =>|{w}: '", soft)]
    assert len(worn) >= 18 and not missing, missing
