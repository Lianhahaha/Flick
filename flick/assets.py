"""The shelf of ready-made 3D models: what is on it, and what of it a film can use.

There are far more models than a director should read about. So the script is searched for what it talks about,
and only what fits is shown; anything else can still be looked up by name.
"""

from __future__ import annotations

import json
import math
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path

HOME = Path(__file__).resolve().parent / "stage/assets"
# What people say, and what the models are called.
ALSO = {
    "sofa": "couch", "settee": "couch", "cab": "taxi car", "automobile": "car", "vehicle": "car truck cart", "traffic": "car trafficlight streetlight", "refrigerator": "fridge", "cooker": "stove oven", "wardrobe": "cabinet", "cupboard": "cabinet",
    "kitchen": "kitchen fridge stove oven pan pot sink", "cook": "kitchen pan pot stove knife", "soup": "pot bowl cauldron ladle spoon", "restaurant": "table chair menu plate food stove", "bakery": "bread bun oven crate", "bathroom": "bathroom", "bedroom": "bed lamp drawer night stand",
    "library": "bookshelf book shelf scroll", "school": "book shelf chair table", "office": "computer desk chair cabinet", "study": "book desk lamp", "home": "couch table lamp houseplant door", "house": "cottage house building modern", "flat": "couch bed tower block", "apartment": "tower block couch",
    "shop": "modern market stand shelf crate", "store": "modern shelf crate", "market": "market stand crate cart food", "city": "building car streetlight tower block", "town": "building cottage market well", "village": "cottage inn mill well fence", "street": "streetlight car bench hydrant sign",
    "forest": "tree pine bush log stump mushroom", "wood": "tree pine log", "woods": "tree pine log", "garden": "flower bush fence plant grass", "park": "tree bench bush", "farm": "cow hay barn crop fence wheat donkey", "field": "wheat corn grass flower", "desert": "cactus rock palm", "jungle": "palm bamboo plant",
    "mountain": "mountain rock hill pine", "winter": "snow", "snow": "snow", "autumn": "autumn", "beach": "palm boat dock", "harbour": "boat ship dock crate barrel", "harbor": "boat ship dock crate barrel", "sea": "boat ship fish shark whale", "ocean": "ship fish shark whale", "fishing": "rod boat dock lure fish", "pirate": "ship treasure chest barrel skull",
    "castle": "castle tower wall banner torch", "king": "crown throne castle banner", "queen": "crown throne castle banner", "knight": "sword shield banner armor", "battle": "sword shield axe bow catapult", "fight": "sword shield axe hammer", "war": "tank catapult sword", "dungeon": "torch chest wall barrel chain", "prison": "wall gate torch",
    "witch": "potion cauldron candle pumpkin", "wizard": "staff wand potion spellbook scroll", "magic": "potion crystal staff wand spellbook", "treasure": "chest coin gold crown gem", "money": "coin gold", "gold": "gold coin", "jewel": "crystal ring necklace", "graveyard": "grave coffin crypt fence skull", "cemetery": "grave coffin crypt fence", "ghost": "grave candle pumpkin", "death": "grave coffin scythe skull",
    "space": "spaceship lander rock basemodule solarpanel", "moon": "lander basemodule spacetruck rock", "mars": "lander basemodule spacetruck", "rocket": "spaceship lander", "robot": "robot mech", "machine": "robot computer turret pipe", "future": "neon robot spaceship computer", "cyberpunk": "neon robot antenna", "roof": "antenna ac pipe",
    "camp": "tent bonfire backpack log", "camping": "tent bonfire backpack log", "fire": "bonfire torch candle", "doctor": "first aid kit bandages", "hospital": "first aid bed", "garbage": "trashcan trash dumpster", "rubbish": "trashcan trash dumpster", "bin": "trashcan trash", "dinosaur": "trex stegosaurus triceratops velociraptor", "dog": "husky shiba", "puppy": "shiba", "bull": "bull cow",
    "breakfast": "egg bread mug plate", "dinner": "plate food table", "drink": "mug bottle cup", "tea": "mug table", "letter": "scroll parchment", "map": "parchment scroll", "clock": "", "tower": "tower bell", "church": "church bell", "army": "banner sword tent", "plant": "houseplant plant flower",
}
COLOURS = {"red", "blue", "green", "yellow", "white", "brown", "color"}
IDLE = set("a an and are as at be been but by can did do does down for from get go had has have he her him his how i if in into is it its just like me more my no not of off on one or our out over she so some that the their them then there they this to too two up us was we were what when where who why will with you your it's all any back big small very thing things way time man people little large long short double single high low top new old half tall first next last night day corner decorated broken destroyed open closed straight wide side inside dead cable post".split())


@lru_cache(1)
def index() -> dict:
    path = HOME / "index.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"packs": {}, "assets": {}}


def exists(name) -> bool:
    return isinstance(name, str) and name in index()["assets"]


def parts(name: str) -> list[str]:
    """The parts that a cue can move, as the stage names them."""
    out: list[str] = []
    for part, *_ in index()["assets"][name]["parts"]:
        out.append(part if part not in out else next(f"{part}_{n}" for n in range(2, 99) if f"{part}_{n}" not in out))
    return out


def moves(name) -> list[str]:
    """What an animal or a robot of the shelf can do by itself; nothing for a thing."""
    return (index()["assets"].get(name) or {}).get("moves", []) if isinstance(name, str) else []


def ways(name: str) -> list[str]:
    """The cues that take it somewhere."""
    can = moves(name)
    return [w for w in ("walk", "run", "swim", "fly") if w in can] or (["walk"] if can else [])  # what only hops goes by "walk" too


def stem(word: str) -> str:
    for end, cut in (("ies", "y"), ("ves", "f"), ("ches", "ch"), ("shes", "sh"), ("xes", "x"), ("s", "")):
        if word.endswith(end) and len(word) > len(end) + 2 and not word.endswith("ss"):
            return word[:-len(end)] + cut
    return word


def tokens(text: str) -> list[str]:
    return [stem(w) for w in re.findall(r"[a-z]+", text.lower()) if len(w) > 1 and w not in IDLE]


@lru_cache(1)
def catalogue() -> tuple[dict[str, set[str]], dict[str, set[str]], Counter]:
    data = index()
    names = {k: set(tokens(k.replace("_", " "))) | {stem(k.replace("_", ""))} for k in data["assets"]}
    about = {p: set(tokens(x.get("about", ""))) | {p} for p, x in data["packs"].items()}
    return names, about, Counter(w for ws in names.values() for w in ws)


def find(text, limit: int = 24) -> list[str]:
    """The models that fit these words best. What is asked for by its own name comes before what only belongs to the place."""
    names, about, often = catalogue()
    wanted: dict[str, float] = {}
    said = Counter(tokens(text if isinstance(text, str) else " ".join(map(str, text))))
    for w, n in said.items():
        if w in COLOURS and len(said) > 1:
            continue
        weight = 1 + math.log(n)
        wanted[w] = max(wanted.get(w, 0), 3 * weight)
        for other in tokens(ALSO.get(w, "")):
            wanted[other] = max(wanted.get(other, 0), 1.6 * weight)
    scores = {}
    for name, words in names.items():
        hits = words & wanted.keys()
        score = sum(wanted[w] / (1 + .15 * math.log(often[w])) for w in hits)
        if score:
            score += .3 * len(about[index()["assets"][name]["pack"]] & wanted.keys()) - .12 * len(words)
            scores[name] = score
    kinds: Counter = Counter()  # ten pines are one idea: the first of a kind counts whole, the next ones less
    ranked = []
    for name in sorted(scores, key=lambda k: (-scores[k], k)):
        kind = kind_of(name)
        ranked.append((scores[name] * .62 ** kinds[kind], name))
        kinds[kind] += 1
    return [name for _, name in sorted(ranked, key=lambda x: (-x[0], x[1]))[:limit]]


def kind_of(name: str) -> str:
    words = [w for w in re.sub(r"\d+", "", name).split("_") if len(w) > 1 and w not in COLOURS]
    return "_".join(words[1:3] if words[0] in index()["packs"] and len(words) > 1 else words[:2])


def near(name: str, limit: int = 6) -> list[str]:
    """What somebody may have meant by a name that is not there."""
    return find(str(name).replace("_", " "), limit)


def described(names: list[str]) -> str:
    """One line for each pack: name, height in metres, and what of it moves."""
    data, rows = index(), {}
    for n in names:
        a = data["assets"][n]
        moving = [p for p in parts(n) if p != "body" and not re.search(r"\d\d", p)]
        alive = [m for m in moves(n) if m != "idle"]
        rows.setdefault((a["pack"], ", ".join(alive)), []).append(f"{n} {a['tall']:.2g}" + (f" ({', '.join(moving[:5])})" if moving and not alive else ""))
    return "\n".join(f"- {data['packs'][p]['about']}{f', alive: {can}' if can else ''}: {'; '.join(x)}" for (p, can), x in rows.items())


def words_of(play: dict) -> str:
    """Everything the screenplay says and shows, and once more what it shows: a thing that is seen has to exist."""
    out = [str(play.get("title", "")), str(play.get("logline", ""))]
    for s in play.get("shots") or []:
        out += [str(s.get(k) or "") for k in ("place", "action", "part", "twist", "see", "intent") for _ in range(2)]
        out += [str(b["line"].get("text", "")) for b in s.get("beats") or [] if isinstance(b, dict) and isinstance(b.get("line"), dict)]
    return " ".join(out)


def shelf(play: dict, limit: int = 90) -> str:
    """The part of a director's guide that says which models there are for this story."""
    data = index()
    if not data["assets"]:
        return ""
    chosen: dict[str, None] = {}
    for each in (3, 7):  # a few for everything the story mentions, before many for one of them
        for word in [w for w, _ in Counter(tokens(words_of(play))).most_common() if w not in COLOURS]:
            for name in find(word, each):
                if len(chosen) < limit:
                    chosen[name] = None
    return described(list(chosen))
