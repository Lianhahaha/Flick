import gzip
import json

import numpy as np
import pytest

from flick import assets, director, score, staging

PLAY = {"title": "x", "logline": "x", "aspect": "9:16", "characters": {"mia": {"name": "Mia"}}, "shots": [{"id": "s1", "place": "a graveyard at night", "action": "Mia opens a treasure chest", "beats": [{"hold": 2.0}]}]}


def plan(*props, cue=None):
    return {"cast": {"mia": {}}, "sets": {"yard": {"kind": "studio", "props": list(props)}}, "shots": {"s1": {"set": "yard", "actors": {"mia": {"pos": [0, 0]}}, "camera": {"on": "mia"}, **({"props": cue} if cue else {})}}}


def wrong(p):
    return [str(n) for n in staging.validate(p, PLAY) if n.level == "error"]


def test_every_model_on_the_shelf_is_where_the_index_says():
    data, size = assets.index(), {}
    for p in data["packs"]:
        size[p] = len(gzip.decompress((assets.HOME / f"{p}.bin.gz").read_bytes()))
        assert data["packs"][p]["by"] and data["packs"][p]["from"].startswith("https://")
    end = dict.fromkeys(size, 0)
    for name, a in data["assets"].items():
        assert a["at"] == end[a["pack"]] and 0 < a["tall"] < 120, name
        assert name not in staging.WORDS["props"], f"{name} would hide one of the stage's own props"
        if a.get("moves"):
            end[a["pack"]] += a["bytes"]
            continue
        for _, points, corners, *_ in a["parts"]:
            for n in (points * 6, points * 3, points * 4, corners * (2 if points < 65536 else 4)):
                end[a["pack"]] += -(-n // 4) * 4
    assert end == size and len(data["assets"]) > 1300


def test_the_shelf_is_searched_by_what_people_say():
    assert "car_taxi" in assets.find("a yellow taxi")
    assert any("couch" in n for n in assets.find("sofa"))
    assert {"husky", "shiba_inu"} <= set(assets.find("two dogs"))
    assert assets.find("qwertz") == []


def test_the_director_sees_what_fits_the_story_and_not_the_whole_shelf():
    text = assets.shelf(PLAY)
    assert "chest" in text and "grave" in text and "lid" in text and len(text) < 4000
    assert text in director.staging_guide(PLAY)


def test_a_model_is_a_prop_like_any_other():
    assert wrong(plan({"id": "c", "kind": "chest", "at": [1, 0]}, {"id": "w", "kind": "pine_tree_1", "at": [0, -9], "count": 30, "area": [30, 10]}, cue={"c": [{"parts": {"lid": {"turn": [-60, 0, 0]}}}]})) == []


def test_a_wrong_name_comes_back_with_what_is_near():
    assert "car_taxi" in wrong(plan({"id": "t", "kind": "taxi", "at": [1, 0]}))[0]
    assert "no part named 'door'" in wrong(plan({"id": "c", "kind": "chest", "at": [1, 0]}, cue={"c": [{"parts": {"door": {"turn": [0, 9, 0]}}}]}))[0]


def test_the_list_of_packs_matches_what_was_packed():
    listed = json.loads((assets.HOME.parents[2] / "scripts/asset_packs.json").read_text(encoding="utf-8"))
    assert [p["name"] for p in listed] == list(assets.index()["packs"])


def test_an_animal_goes_looks_and_acts_and_a_thing_does_not():
    horse, taxi = {"id": "h", "kind": "horse", "at": [1, 0]}, {"id": "t", "kind": "car_taxi", "at": [3, 0]}
    assert wrong(plan(horse, cue={"h": [{"walk": [3, 0]}, {"at": 1, "run": [[4, 0], [6, 3]], "over": 1, "look": "mia"}, {"at": 1.5, "do": "kick", "face": "mia"}]})) == []
    assert "cannot 'dance'; it can: idle" in wrong(plan(horse, cue={"h": [{"do": "dance"}]}))[0]
    assert "cannot fly" in wrong(plan(horse, cue={"h": [{"fly": [0, 0, 0]}]}))[0]
    assert "path of such points" in wrong(plan(horse, cue={"h": [{"walk": 3}]}))[0]
    assert "'bob' is not an actor" in wrong(plan(horse, cue={"h": [{"look": "bob"}]}))[0]
    assert "use 'move'" in wrong(plan(taxi, cue={"t": [{"run": [0, 0]}]}))[0]
    assert "cannot 'eat'" in wrong(plan(taxi, cue={"t": [{"do": "eat"}]}))[0]
    assert wrong(plan(taxi, cue={"t": [{"do": ["shake", "glow"]}]})) == []


def test_the_director_reads_what_an_animal_can_do():
    text = assets.described(["horse", "cow", "chest"])
    assert text.count("alive: look, low, walk, run") == 1 and "horse 2.2; cow" in text and "lid" in text


def bones_of(name, clip):
    """Where every bone is in every picture of a clip, read back from the packed file: (seconds, pictures x bones x 4 x 4)."""
    a = assets.index()["assets"][name]
    raw = gzip.decompress((assets.HOME / f"{a['pack']}.bin.gz").read_bytes())[a["at"]:][:a["bytes"]]
    n = int.from_bytes(raw[:4], "little")
    meta, at = json.loads(raw[4:4 + n]), 4 + n
    for size in (*(meta["points"] * k for k in (6, 3, 4, 4, 4)), meta["corners"] * (2 if meta["points"] < 65536 else 4), len(meta["bones"]) * 64):
        at += -(-size // 4) * 4
    for c, (seconds, table) in meta["clips"].items():
        frames = max(r for *_, r in table)
        rest = np.repeat(np.array(meta["rest"])[None], frames, 0)
        for bone, kind, rows in table:
            wide = 4 if kind == "q" else 3
            size = rows * wide * (2 if kind == "q" else 4)
            got = np.frombuffer(raw, "<i2" if kind == "q" else "<f4", rows * wide, at).reshape(rows, wide) / (32767 if kind == "q" else 1)
            rest[:, bone, {"t": slice(0, 3), "q": slice(3, 7), "s": slice(7, 10)}[kind]] = got
            at += -(-size // 4) * 4
        if c == clip:
            break
    x, y, z, w = np.moveaxis(rest[..., 3:7] / np.linalg.norm(rest[..., 3:7], axis=-1, keepdims=True), -1, 0)
    out = np.zeros((*rest.shape[:2], 4, 4))
    out[..., :3, :3] = np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1).reshape(*rest.shape[:2], 3, 3) * rest[..., None, 7:10]
    out[..., :3, 3], out[..., 3, 3] = rest[..., :3], 1
    for b, up in enumerate(meta["parent"]):
        if up >= 0:
            out[:, b] = out[:, up] @ out[:, b]
    return a, seconds, out


@pytest.mark.parametrize("name", ["horse", "wolf", "shiba_inu", "trex", "triceratops"])
def test_a_foot_that_is_down_stays_where_it_is(name):
    a, seconds, world = bones_of(name, "walk")
    feet = world[:, :, :3, 3] * a["tall"] / a["size"][1]
    pace, dt = a["pace"]["walk"], seconds / (len(feet) - 1)
    held = 0
    for b in range(feet.shape[1]):
        p = feet[:, b]
        lift = np.ptp(p[:, 1])
        if p[:, 1].min() > .12 * a["tall"] or lift < .03 * a["tall"]:
            continue  # not a foot
        down = p[:-1, 1] < p[:, 1].min() + .06 * lift
        drift = np.abs(np.diff(p[:, 2]) / dt + pace)[down]
        held += np.median(drift) < .12 * pace
    assert held >= 2


def test_a_step_ends_where_it_began():
    for name in ("husky", "velociraptor", "horse"):
        for clip in ("walk", "run"):
            a, _, world = bones_of(name, clip)
            assert np.abs(world[0, :, :3, 3] - world[-1, :, :3, 3]).max() < .02 * a["size"][1], (name, clip)


@pytest.mark.parametrize("name", ["gallop", "stomp", "howl", "moo"])
def test_the_animals_sound_right_whatever_the_dice_say(name):
    for seed in range(12):
        x = score.fx(name, np.random.default_rng(seed))
        assert np.isfinite(x).all() and .9 < np.abs(x).max() <= 1 and len(x) > score.SR


def test_a_bowed_head_is_not_filmed_from_above():
    p = plan()
    p["shots"]["s1"] |= {"actors": {"mia": {"pos": [0, 0], "look": "down"}}, "camera": [{"on": "mia", "size": "close", "height": "high"}]}
    assert any("picture of hair" in str(n) for n in staging.lint(p, PLAY))
    p["shots"]["s1"]["camera"][0]["height"] = "low"
    assert not any("picture of hair" in str(n) for n in staging.lint(p, PLAY))


def test_a_cat_is_an_animal():
    p = plan()
    p["cast"] = {"mia": {"kind": "cat"}}
    assert 'species "cat"' in wrong(p)[0]
    p["cast"] = {"mia": {"kind": "animal", "species": "cat"}}
    assert wrong(p) == []
