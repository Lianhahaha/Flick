"""The blocking plan: who stands where, who looks at whom, what the camera holds.

The director writes it as JSON. Checking it here takes a millisecond; finding
the same mistake by rendering takes seconds, and by looking takes a model call.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from flick import assets
from flick.cast import SEXES
from flick.screenplay import Note, spoken
from flick.timeline import bare, compile_timeline

WORDS = json.loads((Path(__file__).resolve().parent / "stage/library/words.json").read_text(encoding="utf-8"))
SCENE = "import { direct } from '/stage/library/direct.js';\n\nexport default direct();\n"
GAZE = {"camera", "up", "down", "left", "right", "away", "front", "ahead", "back"}


def items(x) -> list:
    return [] if x is None else x if isinstance(x, list) else [x]


KINDS = ("person", "animal", "creature", "robot", "thing", "anomaly")
ODDLY = {"stretch": (0, 4), "jaw": (0, 1), "grin": (-1, 1), "bend": (0, 1)}  # what only an anomaly can do, and how far
THING_DOES = ("shake", "spin", "pop", "float", "bounce", "fall", "drop", "launch", "glow")


def validate(plan: dict, play: dict) -> list[Note]:
    try:
        return check(plan, play)
    except (TypeError, AttributeError, KeyError, ValueError, IndexError) as e:  # a list where an object belongs, and so on
        import traceback
        at = traceback.extract_tb(e.__traceback__)[-1].line
        return [Note("error", "staging", f"something in the plan has the wrong shape ({e}, while reading {at}); compare every entry with the guide")]


def check(plan: dict, play: dict) -> list[Note]:
    """Everything that would stop the film from rendering, in words the director can act on."""
    out: list[Note] = []

    def err(where, message):
        out.append(Note("error", where, message))

    if not isinstance(plan, dict):
        return [Note("error", "staging", "must be a JSON object")]
    for key in ("cast", "sets", "shots"):
        if not isinstance(plan.get(key), dict) or not plan[key]:
            err("staging", f"'{key}' must be an object with at least one entry")
    if out:
        return out
    ids = [s["id"] for s in play["shots"]]
    inside = {s["id"]: {b["mark"] for b in s["beats"] if "mark" in b} | {b["line"]["id"] for b in s["beats"] if "line" in b} for s in play["shots"]}
    names = set(ids) | set().union(*inside.values())
    words = {b["line"]["id"]: {bare(w) for w in spoken(b["line"]["text"]).split()} for s in play["shots"] for b in s["beats"] if "line" in b}
    times = names | {f"{n}.end" for n in names} | {"start", "end"}

    def check_time(where, value):
        if value is None or isinstance(value, (int, float)):
            return
        name = re.sub(r"\s*[+-]\s*\d*\.?\d+$", "", str(value)).strip()
        line, _, said = name.partition(":")
        if said and line in words:
            if bare(said) not in words[line]:
                err(where, f"the word '{said}' is not in {line}")
        elif name not in times:
            err(where, f"no mark, line or shot called '{name}'")

    def word(where, kind, value):
        if value is not None and value not in WORDS[kind]:
            err(where, f"'{value}' is not one of the {kind}: {', '.join(WORDS[kind])}")

    def check_model(where, parts):
        if not items(parts):
            err(where, "a model needs 'parts'")
        named = set()
        for n, part in enumerate(items(parts)):
            if not isinstance(part, dict):
                err(where, f"part {n + 1} must be an object")
                continue
            word(f"{where} part {n + 1}", "shapes", part.get("shape"))
            word(f"{where} part {n + 1}", "materials", part.get("material"))
            if part.get("shape") == "rope" and not (isinstance(part.get("to"), list) and (isinstance(part.get("from"), list) or part.get("fan"))):
                err(where, f"part {n + 1}: a rope needs 'from' and 'to', two points [x, y, z]")
            if part.get("on") and part["on"] not in named:
                err(where, f"part {n + 1} is on '{part['on']}', which must be the name of a part before it")
            if part.get("name"):
                named.add(part["name"])

    def check_land(where, s):
        town, trees = s.get("town"), s.get("trees")
        word(where, "grounds", s.get("ground"))
        if isinstance(town, dict):
            word(where, "grounds", town.get("path"))
            for style in items(town.get("style")):
                if style != "mixed":
                    word(where, "houses", style)
        word(where, "trees", trees.get("kind") if isinstance(trees, dict) else trees or None)
        for key, ok in (("base", ("endless", "island", "floating")), ("hills", ("hills", "mountains", "dunes", "skyline", "none")), ("water", ("none", "lake", "river", "sea"))):
            if s.get(key) is not None and s[key] not in ok:
                err(where, f"{key} '{s[key]}' is not one of: {', '.join(ok)}")

    for sid in ids:
        if sid not in plan["shots"]:
            err(sid, "this shot of the screenplay has no staging")
    for sid in plan["shots"]:
        if sid not in ids:
            err(sid, f"is not a shot in the screenplay; those are: {', '.join(ids)}")
    for who, c in plan["cast"].items():
        if isinstance(c, dict) and c.get("is") is not None and c["is"] not in SEXES:
            err(f"cast.{who}", f"'is' says '{c['is']}'; it is one of {', '.join(SEXES)}")
        if isinstance(c, dict) and c.get("kind", "person") not in KINDS:
            err(f"cast.{who}", f"'{c['kind']}' is not a kind of actor: {', '.join(KINDS)}; a cat is kind \"animal\" with species \"cat\", a cup is kind \"thing\" with shape \"cup\"")
        if isinstance(c, dict) and c.get("kind") == "anomaly":
            word(f"cast.{who}", "forms", c.get("form"))
    for name, s in plan["sets"].items():
        word(f"sets.{name}", "sets", s.get("kind"))
        word(f"sets.{name}", "lights", s.get("light"))
        if s.get("kind") == "land":
            check_land(f"sets.{name}", s)
        if s.get("kind") == "hall":
            for key in ("wall", "floor"):
                word(f"sets.{name}", "surfaces", s.get(key))
            word(f"sets.{name}", "backs", s.get("back"))
        seen = set()
        for p in items(s.get("props")):
            if not p.get("build") and not assets.exists(p.get("kind")):
                like = assets.near(p.get("kind")) if p.get("kind") not in WORDS["props"] else []
                if like:
                    err(f"sets.{name}.{p.get('id')}", f"there is no model '{p.get('kind')}'; near it are: {', '.join(like)}")
                else:
                    word(f"sets.{name}.{p.get('id')}", "props", p.get("kind"))
            if p.get("repeat") and p.get("kind") != "model" and not isinstance(p["repeat"], dict):
                err(f"sets.{name}.{p.get('id')}", "'repeat' is {\"count\": 5, \"step\": [x, z]}")
            if not p.get("id") or p["id"] in seen:
                err(f"sets.{name}", f"every prop needs its own id ({p.get('id') or p.get('kind')})")
            seen.add(p.get("id"))
            where = f"sets.{name}.{p.get('id')}"
            word(where, "doing", p.get("doing"))
            if p.get("kind") == "crowd":
                word(where, "moods", p.get("mood"))
            if p.get("kind") == "model":
                check_model(where, p.get("parts"))
            if len(items(p.get("at"))) not in (2, 3):
                err(f"sets.{name}.{p.get('id')}", "'at' is [x, z] or [x, y, z]")
    def check_life(where, kind, c, target):
        """An animal goes, looks and acts by itself; a thing only does what is done to it."""
        can, go = assets.moves(kind), [w for w in ("walk", "run", "swim", "fly") if w in c]
        for d in items(c.get("do")):
            if d not in THING_DOES and d not in can:
                err(where, f"a {kind} cannot '{d}'; it can: {', '.join([*can, *THING_DOES])}")
        if go and not can:
            err(where, f"a {kind} cannot {go[0]} by itself; use 'move' for a thing" + ("" if assets.exists(kind) else ", or a living model of the shelf"))
        for w in go:
            path = c[w] if isinstance(c[w], list) and c[w] and isinstance(c[w][0], list) else [c[w]]
            if not all(isinstance(p, list) and len(p) in (2, 3) and all(isinstance(x, (int, float)) for x in p) for p in path):
                err(where, f"'{w}' is where it goes, [x, z], or a path of such points")
            if w in ("swim", "fly") and w not in can and can:
                err(where, f"a {kind} cannot {w}; it can: {', '.join(assets.ways(kind))}")
        if can:
            target(where, c.get("look") if c.get("look") != "ahead" else None)
            target(where, c.get("face"))
            for key in ("until", "over"):
                if isinstance(c.get(key), str):
                    check_time(where, c[key])

    current = next(iter(plan["sets"]))
    for sid in ids:
        shot = plan["shots"].get(sid)
        if not isinstance(shot, dict):
            continue
        current = shot.get("set") or current
        if current not in plan["sets"]:
            err(sid, f"no set called '{current}'; there are: {', '.join(plan['sets'])}")
            continue
        props = {p.get("id") for p in items(plan["sets"][current].get("props"))}
        cast = shot.get("actors") or {}
        made = {p.get("id"): p for p in items(plan["sets"][current].get("props"))}

        def target(where, value):
            if value is None or isinstance(value, (list, int, float)) or value in GAZE:
                return
            base, _, part = str(value).partition(".")
            if base == "place":
                return
            if part and (made.get(base) or {}).get("kind") == "model" and part not in {q.get("name") for q in items(made[base].get("parts"))}:
                err(where, f"'{base}' has no part named '{part}'")
            if part and assets.exists((made.get(base) or {}).get("kind")) and part not in assets.parts(made[base]["kind"]):
                err(where, f"'{base}' has no part named '{part}'; it has: {', '.join(assets.parts(made[base]['kind']))}")
            if base not in props and base not in cast:
                err(where, f"'{base}' is not an actor in this shot or a prop in set '{current}' (props: {', '.join(sorted(filter(None, props))) or 'none'})")

        for light in items(shot.get("light")):
            if isinstance(light, dict):
                check_time(sid, light.get("at"))
                light = light.get("light")
            word(sid, "lights", light)
        for who, cues in cast.items():
            where = f"{sid}.{who}"
            if who not in plan["cast"]:
                err(where, f"is not in the cast; there are: {', '.join(plan['cast'])}")
            for c in items(cues):
                check_time(where, c.get("at"))
                for key in ("until", "over"):
                    if isinstance(c.get(key), str):
                        check_time(where, c[key])
                odd = [k for k in (*ODDLY, "lean") if c.get(k) is not None]
                if odd and (plan["cast"].get(who) or {}).get("kind") != "anomaly":
                    err(where, f"only an actor of kind \"anomaly\" can {', '.join(odd)}")
                for key in odd:
                    if key == "lean":
                        if c["lean"] not in cast:
                            err(where, f"'lean' is the id of an actor in this shot, not '{c['lean']}'")
                        elif c.get("stretch") is None:
                            err(where, "'lean' needs 'stretch' in the same cue: how many metres of neck")
                    elif isinstance(c[key], bool) or not isinstance(c[key], (int, float)) or not ODDLY[key][0] <= c[key] <= ODDLY[key][1]:
                        err(where, f"'{key}' is a number from {ODDLY[key][0]} to {ODDLY[key][1]}")
                word(where, "poses", c.get("pose"))
                word(where, "moods", c.get("mood"))
                target(where, c.get("look"))
                target(where, c.get("face"))
                for g in items(c.get("do")):
                    word(where, "gestures", g if isinstance(g, str) else g.get("name"))
                    if isinstance(g, dict):
                        target(where, g.get("target"))
                for key in ("pos", "walk", "run", "glide"):
                    if key in c and (not isinstance(c[key], list) or len(c[key]) not in (2, 3)):
                        err(where, f"'{key}' is [x, z] in metres")
        for who, cues in (shot.get("props") or {}).items():
            where = f"{sid}.{who}"
            if who not in props:
                err(where, f"set '{current}' has no prop '{who}'; it has: {', '.join(sorted(filter(None, props))) or 'none'}")
            for c in items(cues):
                check_time(where, c.get("at"))
                held = c.get("held")
                if held and str(held).split(".")[0] not in cast:
                    err(where, f"held by '{held}', who is not in this shot")
                what = made.get(who) or {}
                if what.get("kind") == "crowd":
                    word(where, "doing", c.get("doing"))
                    word(where, "moods", c.get("mood"))
                    target(where, c.get("face"))
                check_life(where, what.get("kind"), c, target)
                if c.get("parts") is not None and not isinstance(c["parts"], dict):
                    err(where, "'parts' in a cue is an object, {\"<part name>\": {\"turn\": [x, y, z], \"move\": [x, y, z]}}")
                    continue
                for part in c.get("parts") or {}:
                    if part not in (assets.parts(what["kind"]) if assets.exists(what.get("kind")) else {q.get("name") for q in items(what.get("parts"))}):
                        err(where, f"'{who}' has no part named '{part}'")
        for c in items(shot.get("camera")):
            where = f"{sid}.camera"
            check_time(where, c.get("at"))
            word(where, "sizes", c.get("size"))
            word(where, "moves", c.get("move"))
            if isinstance(c.get("height"), str):
                word(where, "heights", c["height"])
            target(where, c.get("behind"))
            target(where, c.get("past"))
            if c.get("past") is not None and (not isinstance(c["past"], str) or not isinstance(c.get("on"), str) or c["past"] == c["on"]):
                err(where, "'past' is one actor or prop near the camera, and 'on' is somebody or something else further off")
            if c.get("move") == "rack" and not (c.get("past") or c.get("focus")):
                err(where, "a 'rack' goes from something to something: name what is sharp first in 'past' or 'focus'")
            target(where, c.get("focus"))
            on = c.get("on")
            for x in [on] if on is None or isinstance(on, str) or (isinstance(on, list) and on and isinstance(on[0], (int, float))) else on:
                target(where, x)
        for c in items(shot.get("powers")):
            where = f"{sid}.powers"
            check_time(where, c.get("at"))
            check_time(where, c.get("until"))
            word(where, "powers", c.get("kind"))
            if not (c.get("from") is None and isinstance(c.get("to"), list)) and c.get("from") not in (shot.get("actors") or {}):
                err(where, f"a power comes from an actor in the shot, not '{c.get('from')}'; magic that hangs over a place has no 'from', only 'to': [x, y, z]")
            if isinstance(c.get("to"), str) and c["to"] not in (shot.get("actors") or {}):
                err(where, f"'{c['to']}' is not in the shot; aim at an actor in it, or at [x, y, z]")
        for g in items(shot.get("graphics")):
            where = f"{sid}.graphics"
            check_time(where, g.get("at"))
            check_time(where, g.get("until"))
            word(where, "graphics", g.get("kind"))
            needs = {"title": "text", "number": "value", "list": "items", "bars": "items", "line": "values", "versus": "left", "label": "text", "bubble": "text", "stamp": "text", "source": "text", "ring": "on", "panel": "text", "meter": "value", "shout": "text", "emote": "on"}.get(g.get("kind"))
            if needs and g.get(needs) is None:
                err(where, f"a {g['kind']} needs '{needs}'")
            if g.get("kind") == "emote":
                word(where, "emotes", g.get("name") or "?")
                if g.get("on") not in (shot.get("actors") or {}):
                    err(where, f"an emote goes beside the head of an actor in the shot, not '{g.get('on')}'")
            if g.get("tone") is not None:
                word(where, "tones", g["tone"])
            if g.get("kind") == "meter" and not all(isinstance(g.get(k, 0), (int, float)) for k in ("value", "start", "max")):
                err(where, "a meter's value, start and max are numbers")
            if g.get("kind") == "panel" and not isinstance(g.get("lines", []), list):
                err(where, "a panel's lines are a list")
            if g.get("kind") in ("label", "ring", "bubble") or (g.get("kind") in ("count", "shout") and g.get("on")):
                target(where, g.get("on"))
        for c in items(shot.get("tint")):
            if isinstance(c, dict):
                check_time(f"{sid}.tint", c.get("at"))
                check_time(f"{sid}.tint", c.get("until"))
            if not re.fullmatch(r"#[0-9a-fA-F]{6}", str(c.get("color") if isinstance(c, dict) else c)):
                err(f"{sid}.tint", "a tint is a colour like \"#ff5a4d\", or {color, at, until, amount, beat}")
    return out


SHAPES = "brain|heart|coin|germ|cell|phone|cup|book|star|cloud|egg|drop"
WRITTEN_ON = {"sign", "shop"}
INDOOR = {"room", "studio", "stage", "void"}  # the props that show their text


def role_of(who: str, people: dict) -> dict:
    """The person of the script behind an actor: "pilarTiny" is Pilar, seen small."""
    names = [k for k in people if who == k or who.lower().startswith(k.lower())]
    return people.get(max(names, key=len)) or {} if names else {}


def dress(plan: dict, play: dict) -> dict:
    """Whoever is a girl, a boy, a woman or a man in the script is one in the picture, whatever the director wrote."""
    people = play.get("characters") or {}
    for who, c in (plan.get("cast") or {}).items():
        is_ = role_of(who, people).get("is")
        if isinstance(c, dict) and c.get("kind", "person") == "person" and is_ in SEXES:
            c["is"] = is_
            if is_ in ("girl", "boy") and c.get("age") in (None, "adult", "elder"):
                c["age"] = "teen"
            if SEXES[is_] == "f":
                c.pop("beard", None)
                c.pop("moustache", None)
    return plan


def lint(plan: dict, play: dict) -> list[Note]:
    """What plays, but does not show what was meant. Goes to the director with the first frames."""
    out: list[Note] = []

    def warn(where, message):
        out.append(Note("warn", where, message))

    for who, c in (plan.get("cast") or {}).items():
        role = str(((play.get("characters") or {}).get(who) or {}).get("role", ""))
        is_a = re.match(rf"\W*(?:an?|the)\s+(?:[\w-]+,?\s+){{0,4}}?({SHAPES})\b", role, re.I)
        if is_a and isinstance(c, dict) and c.get("kind") != "thing":
            warn(f"cast.{who}", f"the script says a {is_a[1].lower()}, but this is a {c.get('kind')}; use kind \"thing\" with shape \"{is_a[1].lower()}\"")
        kind = str(((play.get("characters") or {}).get(who) or {}).get("kind", "")).lower()
        if kind == "human" and isinstance(c, dict) and c.get("kind") != "person":
            warn(f"cast.{who}", f"the script says a person, but this is a {c.get('kind')}; use kind \"person\"")
        if isinstance(c, dict) and c.get("kind", "person") == "person" and c.get("is") in ("girl", "woman") and c.get("hair") in ("spiky", "mohawk", "bald") and not re.search(r"spik|mohawk|bald|shav", role, re.I):
            warn(f"cast.{who}", f"is a {c['is']} with {c['hair']} hair, which nobody asked for; long, bob, braids, ponytail, bun or pigtails are read at once")
        if role_of(who, play.get("characters") or {}).get("is") == "anomaly" and isinstance(c, dict) and c.get("kind") != "anomaly":
            warn(f"cast.{who}", "is an anomaly in the script; use kind \"anomaly\" with a form")
        if not any(who in (s.get("actors") or {}) for s in plan.get("shots", {}).values() if isinstance(s, dict)):
            warn(f"cast.{who}", "is never in a shot")
    if any(isinstance(c, dict) and c.get("kind") == "anomaly" for c in (plan.get("cast") or {}).values()):
        seen = [li.get("light") if isinstance(li, dict) else li for s in plan.get("shots", {}).values() if isinstance(s, dict) for li in items(s.get("light"))]
        cues = [c for s in plan.get("shots", {}).values() if isinstance(s, dict) for who, cs in (s.get("actors") or {}).items() if (plan["cast"].get(who) or {}).get("kind") == "anomaly" for c in items(cs) if isinstance(c, dict)]
        if "dread" not in seen:
            warn("shots", "something frightening is in this film and the light never goes; when it stops pretending, use {\"light\": \"dread\", \"flicker\": true}, and keep it for two or three shots")
        if not any((c.get("stretch") or 0) > .5 for c in cues):
            warn("shots", "the anomaly never does what nobody can; let its neck go slowly over to somebody (\"stretch\" with \"lean\") at the worst moment, and hold the picture")
    for name, s in (plan.get("sets") or {}).items():
        for p in items(s.get("props")):
            rings = [q for q in items(p.get("parts")) if isinstance(q, dict) and q.get("material") == "glow" and q.get("shape") in ("ring", "gear")]
            if len(rings) > 1 and re.search(r"circle|rune|magic|spell|seal|sigil|portal", str(p.get("id")), re.I):
                warn(f"sets.{name}.{p.get('id')}", "is magic built out of a model, and it looks like plastic; take it out and use \"powers\": sky for a circle over everything, circle for a small one, with \"to\": [x, 0, z] and \"already\": true to keep it there from shot to shot")
            if p.get("text") and p.get("kind") not in WRITTEN_ON:
                warn(f"sets.{name}.{p.get('id')}", f"a {p.get('kind')} cannot show the text \"{p['text']}\"; put it on a sign, or use a label graphic")
            if p.get("kind") == "sign" and s.get("kind") == "studio" and len(items(p.get("at"))) == 3 and p["at"][1] > 0.6:
                warn(f"sets.{name}.{p.get('id')}", "a sign in mid-air in an empty studio; stand it on the floor, or use a title graphic")
    shots = plan.get("shots") or {}
    where: dict[str, set] = {}
    for sh in play.get("shots") or []:
        set_ = (shots.get(sh.get("id")) or {}).get("set") if isinstance(shots.get(sh.get("id")), dict) else None
        if sh.get("place") and set_:
            where.setdefault(str(set_), set()).add(str(sh["place"]).strip().lower())
            if sh.get("outside") and ((plan.get("sets") or {}).get(set_) or {}).get("kind") in INDOOR:
                warn(sh["id"], f"the script is outside at {sh['place']}, but set '{set_}' is indoors; use town, street, nature, rooftop or sea")
    for name, places in where.items():
        if len(places) > 1:
            warn(f"sets.{name}", f"stands for {len(places)} different places ({', '.join(sorted(places))}); give each place its own set")
    if play.get("format") == "world" and not play.get("own"):
        out += lint_pictures(plan, play)
    for sid, shot in (shots).items():
        if not isinstance(shot, dict):
            continue
        for c in items(shot.get("camera")):
            cues = items((shot.get("actors") or {}).get(c.get("on"))) if isinstance(c, dict) and isinstance(c.get("on"), str) else []
            if c.get("size") in ("close", "face") and c.get("height") in ("high", "bird", "top") and any(isinstance(x, dict) and (x.get("look") == "down" or x.get("mood") == "grief") for x in cues):
                warn(f"{sid}.camera", f"'{c['on']}' has a bowed head and is filmed from above: that is a picture of hair; film a sad face from \"eye\" or \"low\"")
        big = [g for g in items(shot.get("graphics")) if g.get("kind") in ("title", "number", "list", "bars", "line", "versus")]
        if len(big) > 2:
            warn(sid, f"{len(big)} big graphics in one shot; one idea, one graphic")
    return out


FAR, NEAR = {"aerial", "vast"}, {"close", "face", "insert"}


def strangers_first(plan: dict, play: dict) -> tuple[str, str, str] | None:
    """(shot, who is seen, who tells it), if a film shows somebody else's face first. A voice belongs to the first face there is."""
    people = play.get("characters") or {}
    teller = next((k for k, c in people.items() if isinstance(c, dict) and c.get("narrator")), None)
    if not teller:
        return None
    is_teller = lambda who: isinstance(who, str) and role_of(who, people) is people[teller]
    for s in play["shots"]:
        shot = (plan.get("shots") or {}).get(s["id"])
        if not isinstance(shot, dict):
            continue
        actors = [a for a in shot.get("actors") or {} if (plan.get("cast") or {}).get(a, {}).get("kind", "person") == "person"]
        for c in items(shot.get("camera")):
            on = [x for x in items(c.get("on")) if x in actors] if isinstance(c, dict) else []
            if any(map(is_teller, on)):
                return None
            if on and c.get("size") in ("medium", "close", "face", None):
                return s["id"], on[0], str(people[teller].get("name") or teller)
    return None


def lint_pictures(plan: dict, play: dict) -> list[Note]:
    """For a film where every line is one picture: is each one different, alive, and big enough to feel?"""
    out: list[Note] = []
    shots, sets = plan.get("shots") or {}, plan.get("sets") or {}
    long = {s["id"]: s["end"] - s["start"] for s in compile_timeline(play)["shots"]}
    before, far, near, still, blank, slow, same = None, 0, 0, [], [], [], []
    order = [s["id"] for s in play["shots"] if isinstance(shots.get(s["id"]), dict)]
    for sid in order:
        shot = shots[sid]
        cams = [c for c in items(shot.get("camera")) if isinstance(c, dict)] or [{}]
        first = cams[0]
        far += any(c.get("size") in FAR or (c.get("across") or 0) >= 14 for c in cams)
        near += any(c.get("size") in NEAR for c in cams)
        look = (shot.get("set"), json.dumps(first.get("on")), first.get("size"), first.get("angle", 0))
        if look == before:
            same.append(sid)
        before = look
        cues = [c for who in (shot.get("actors") or {}).values() for c in items(who) if isinstance(c, dict)]
        moved = any(c.get(k) for c in cues for k in ("walk", "run", "glide", "do")) or bool(shot.get("powers")) or any(isinstance(c, dict) and set(c) - {"at", "pos", "face", "mood", "show"} for who in (shot.get("props") or {}).values() for c in items(who))
        if not moved:
            still.append(sid)
        if shot.get("actors") and not any(c.get("mood") for c in cues):
            blank.append(sid)
        if long.get(sid, 0) > LONG and len(cams) < 2:
            slow.append(sid)
    n = len(order) or 1
    air = [sid for sid in order if any(isinstance(c, dict) and isinstance(c.get("on"), list) and c["on"] and isinstance(c["on"][0], (int, float)) for c in items(shots[sid].get("camera")))]

    def some(ids):
        return ", ".join(ids[:8]) + (f" and {len(ids) - 8} more" if len(ids) > 8 else "")

    def warn(where, message):
        out.append(Note("warn", where, message))
    if early := strangers_first(plan, play):
        warn(early[0], f"the first face we see is {early[1]}, while {early[2]} is telling us this, so everybody will think that the voice is {early[1]}'s; {early[2]} is in the very first picture, large enough to know, and nobody else is seen close before that")
    if len(air) > n * .12:
        warn("camera", f"{len(air)} cameras aim at a point in space ({some(air)}); name what the picture is of: an actor, a prop, \"lever.arm\", a crowd, a list of them, or \"place\"")
    every = [c for sid in order for c in items(shots[sid].get("camera")) if isinstance(c, dict) and not c.get("auto")]
    if len(every) >= 12:
        moves = [c.get("move") or "push" for c in every]
        usual = max(set(moves), key=moves.count)
        if moves.count(usual) > len(moves) * (.7 if usual == "push" else .4):   # closer is how a fast film walks; anything else that often is a tic
            warn("camera", f"{moves.count(usual)} of {len(moves)} cameras do the same thing, a {usual}; choose the move by what the line should feel like: crash or jolt for a laugh, pull for alone, static for the worst news, rack when somebody notices, orbit for a decision")
        if (stuck := moves.count("static")) > max(4, len(moves) * .12):
            warn("camera", f"{stuck} of {len(moves)} cameras do not move; standing still is for the flat joke and the worst news, two to four times in a film, and everywhere else the lens creeps closer")
        level = [c for c in every if c.get("height") in (None, "eye") and not c.get("past") and not c.get("behind")]
        if len(level) > len(every) * .5:
            warn("camera", f"{len(level)} of {len(every)} cameras stand at eye height straight in front; from below for whoever has the power, from above for whoever has lost it, past a shoulder in a talk")
        middle = [c for c in every if c.get("size") in (None, "medium") and not c.get("past")]
        if len(middle) > len(every) * .4:
            warn("camera", f"{len(middle)} of {len(every)} pictures are plain mediums; go close for the feeling, wide for how small they are, past somebody for a talk")
    if same:
        warn("camera", f"the same picture as the shot before in {some(same)}; change size and angle")
    if n >= 10 and far < n * .15:
        warn("camera", f"only {far} of {n} shots show how big this place is; use aerial, vast, or \"across\" 14 or more")
    if n >= 10 and near < n * .2:
        warn("camera", f"only {near} of {n} shots are close; faces and things carry the feeling")
    if len(still) > n * .3:
        warn("motion", f"nothing happens in {some(still)}; somebody does something, or a part of something moves")
    if blank:
        warn("faces", f"nobody was given a mood in {some(blank)}")
    dolls, wrong = [], []
    people = play.get("characters") or {}
    for s in play["shots"]:
        shot, line = shots.get(s["id"]), next((b["line"] for b in s["beats"] if "line" in b), None)
        if not isinstance(shot, dict) or not line:
            continue
        close = {x for c in items(shot.get("camera")) if isinstance(c, dict) and c.get("size") in ("close", "face") for x in items(c.get("on")) if isinstance(x, str)}
        for who, cues in (shot.get("actors") or {}).items():
            moods = [c["mood"] for c in items(cues) if isinstance(c, dict) and c.get("mood")]
            if who in close and moods and set(moods) == {"neutral"}:
                dolls.append(s["id"])
            if moods and line.get("over") and role_of(who, people) is people.get(line["speaker"]) and who in close:
                told = line.get("emotion")
                if (told in GRIM and set(moods) <= GLAD) or (told in GLAD and set(moods) <= GRIM):
                    wrong.append(f"{s['id']} ({moods[0]}, while it is told with {told})")
    if dolls:
        warn("faces", f"a close face with no feeling in {some(dolls)}; what does this person feel at this word?")
    if wrong:
        warn("faces", f"the face and the voice of the teller do not fit in {some(wrong)}; keep it only where the difference is the point, because their lips are saying these words")
    if slow:
        warn("camera", f"one picture for more than three seconds in {some(slow)}; give it a second cue")
    kinds = {p.get("kind") for s in sets.values() for p in items(s.get("props"))}
    if "model" not in kinds:
        warn("sets", "nothing was built for this film; the huge or odd thing the story is about is a \"model\"")
    if "crowd" not in kinds:
        warn("sets", "nobody lives here; put a crowd in the streets")
    if len({s.get("light") for s in sets.values()} | {(x if isinstance(x, str) else x.get("light")) for q in shots.values() if isinstance(q, dict) for x in items(q.get("light"))} - {None}) < 2:
        warn("light", "one light for the whole film; the story has a night in it, or a dusk")
    return out


GLAD = {"joy", "excited", "cheerful", "playful", "amused", "proud", "smug", "relief", "hope"}
GRIM = {"fear", "panic", "grief", "sad", "shock", "anger", "longing", "nervous", "guilty"}
LONG = 3.0     # seconds one picture may last in a told film
PICTURE = 2.0  # what it is cut down to: long enough to see what is in it
JOIN = {"and", "but", "so", "because", "until", "when", "while", "then", "or", "with", "for", "in", "on", "to"}
CLOSER = {"wide": "medium", "full": "medium", "medium": "close", "close": "medium", "face": "medium", "insert": "medium", "vast": "full", "aerial": "full"}


def keep_cutting(plan: dict, play: dict) -> dict:
    """In a told film a picture that would stay too long gets a second one, on a word: somebody's reaction, or the same thing closer.

    Only where the director left one camera on a long line. What is added is marked "auto", and made again every time the plan changes."""
    if play.get("format") != "world" or not isinstance(plan.get("shots"), dict):
        return plan
    clock = compile_timeline(play)
    lines = {x["shot"]: x for x in clock["lines"]}
    side, made, most = 1, 0, float(play.get("picture") or PICTURE)
    for s in clock["shots"]:
        shot, line = plan["shots"].get(s["id"]), lines.get(s["id"])
        if not isinstance(shot, dict) or not line:
            continue
        cams = [c for c in items(shot.get("camera")) if isinstance(c, dict) and not c.get("auto")]
        if cams:
            shot["camera"] = cams if len(cams) > 1 else cams[0]
        length = s["end"] - s["start"]
        if len(cams) != 1 or length <= LONG * most / PICTURE or cams[0].get("move") == "static":
            continue
        words, seen, at = line["words"], set(), []
        for i, w in enumerate(words):
            t, name = line["start"] + w["start"] - s["start"], bare(w["w"])
            if name and name not in seen and .75 <= t <= length - .8:
                at.append((t, name, i and (words[i - 1]["w"][-1] in ",;:.!?" or name in JOIN)))
            seen.add(name)
        first, people = cams[0], [a for a in shot.get("actors") or {}]
        on = first.get("on") if first.get("on") is not None else (people[0] if people else None)
        last, extra = 0.0, []
        for n in range(1, max(2, round(length / most))):
            want = length * n / max(2, round(length / most))
            free = [x for x in at if x[0] - last >= .75]
            if not free:
                break
            t, name, _ = min(free, key=lambda x: abs(x[0] - want) - (.35 if x[2] else 0))
            others = [a for a in people if a != on and a not in items(on)]
            cue = {"at": f"{line['id']}:{name}", "move": "push", "auto": True}
            size = first.get("size") or "medium"
            shoulder = n % 2 and others and isinstance(on, str) and on in people and size in ("close", "face", "medium")
            if n % 2 and isinstance(on, str) and on in people:
                cue |= {"on": others[0], "size": "close"} if others and size in ("close", "face", "medium") else {"on": on, "size": CLOSER.get(size, "close")}
            elif n % 2 and people:
                cue |= {"on": people[0], "size": "medium"}
            else:
                cue |= {k: v for k, v in first.items() if k in ("on", "size", "across", "height")}
                if cue.get("across"):
                    cue["across"] = round(cue["across"] * .6, 1)
            if cue.get("on") == on and first.get("height") in ("top", "bird", "high"):
                cue["height"] = first["height"]  # somebody lying down is only seen from above
            cue["angle"] = round((first.get("angle") if isinstance(first.get("angle"), (int, float)) else 0) + 26 * side)
            if shoulder:  # the one who listens, seen past the one who talks; the stage gives it up where there is no room
                cue["past"] = on
            elif made % 2 and "height" not in cue:
                cue |= {"height": "low", **({"move": "drift"} if made % 6 == 5 else {})}
            made += 1
            side, last = -side, t
            extra.append(cue)
        if extra:
            shot["camera"] = [first, *extra]
    return plan


def merge(plan: dict, change: dict) -> dict:
    """Take a partial plan from the director. Named entries are replaced whole; null removes one."""
    out = {**plan}
    for key, value in change.items():
        if key in ("cast", "sets", "shots") and isinstance(value, dict):
            out[key] = {k: v for k, v in {**plan.get(key, {}), **value}.items() if v is not None}
        else:
            out[key] = value
    return out
