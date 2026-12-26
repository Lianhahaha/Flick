import gzip
import json

from flick import assets, director, staging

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
