"""Sounds nobody had to ask for.

A writer names the sounds that matter. A place also makes noise by itself, and a listener believes a sneeze they hear on the word "sneezed".
This reads what is said and what is shown, and puts the plain sounds where they belong: on the word, on the cut, and underneath.
Only for told films: in a played scene the silence is directed.
"""

from __future__ import annotations

import re

# What is said or seen, and what it sounds like. The first match wins, so the exact ones come first.
HEARD = [(re.compile(rf"\b(?:{words})\b", re.I), sound, gain) for words, sound, gain in (
    (r"sneez\w+", "sneeze", -3), (r"snor\w+|fell asleep|(?:sleeps|slept) through", "snore", -3), (r"bark(?:s|ed|ing)?|dogs?", "bark", -9),
    (r"gallop\w*|hoof\w*|hooves|stamped\w+|(?:horse|deer|cattle|cows?|herd)s? (?:r[au]n\w*|bolt\w*|charg\w+)", "gallop", -5), (r"howl\w*|wolf|wolves", "howl", -8), (r"moos?|mooing|cows?|cattle", "moo", -9), (r"stomp\w*|dinosaurs?|t-?rex", "stomp", -4),
    (r"thunder\w*|lightning", "thunder", -4), (r"explo\w+|crash\w*|collaps\w+|smash\w*", "impact", -3), (r"shatter\w*|broken glass", "glass", -5),
    (r"earthquake|rumbl\w+|shak(?:es|ing)|shook|trembl\w+", "rumble", -5), (r"bells?|rang|rings? out", "bell", -9), (r"foghorn|ship'?s? horn|ferry", "horn", -10),
    (r"splash\w*|div(?:es|ed)|falls? in(?:to)? the (?:water|sea|river)", "splash", -5), (r"the (?:sea|ocean|tide|water) (?:\w+ )?(?:follow\w*|dropp\w+|stood|r[io]s\w+|sat|settl\w+|came)|waves?|flood\w*", "wave", 0),
    (r"tugg\w*|slack|taut|ropes? (?:whipp\w+|jerk\w+|tighten\w*)", "rope", 0), (r"snapp\w+|snaps", "snap", -4), (r"swords?|slash\w*|blades?", "slash", -5), (r"zapp?\w*|electric\w*|laser\w*", "zap", -7),
    (r"cheer\w*|applau\w+|clapp\w+", "cheer", -7), (r"gasp\w*|everyone (?:stared|looked|stopped|froze)", "gasp", -7), (r"left the ground|sh(?:oots?|ot) up\w*|lifted", "slide_up", -9),
    (r"roar\w*|growl\w*", "roar", -5), (r"flames?|on fire|burn(?:s|ed|ing)", "fire", -7), (r"coins?|paid|pays|costs?|money", "coin", -11), (r"slam\w*", "slam", -4), (r"doors?", "door_close", -8),
    (r"heartbeat|heart (?:beat|pound|stopp)\w*", "heartbeat", -4), (r"clocks?|tick(?:s|ed|ing)?|o'clock", "tick", -6), (r"climb\w*|ladder|rungs?|stairs|r[au]n(?:s|ning)?|walk\w*|march\w*", "step", -3),
    (r"hums?|humm\w+", "hum", -9), (r"opened|opens|creak\w*", "creak_soft", -5), (r"boats?|landed|lands|dropp?\w*|fell|falls", "thump_soft", -5),
    (r"grabb\w*|grabs|flew|flies|rose|throws?|threw|swing\w*|jump\w*", "whoosh", -8), (r"glow\w*|sparkl\w*|magic\w*", "shimmer", -13), (r"gulls?|birds?|hens?|pigeons?", "birds", -10),
    (r"crowd|holders|everybody|townsfolk|people", "crowd", -6), (r"papers?|coat|glove|letter|pages?", "rustle", -2), (r"jokes?|tiny|small", "pop", -5),
)]
PLACES = [(re.compile(rf"\b(?:{words})\b", re.I), sound, gain) for words, sound, gain in (
    (r"rain\w*|storm\w*|monsoon", "rain", -34), (r"harbou?rs?|sea|ocean|beach|pier|docks?|island|coast|river", "sea", -27), (r"hum(?:s|ming)", "hum", -29),
    (r"cold wind|windy|cliffs?|mountains?|high above|roofs?|desert|snow\w*|sky", "wind", -28), (r"fire|forge|lava|volcan\w+|furnace", "fire", -29), (r"night|forest|woods|swamp|graveyard|fields?", "night", -36),
    (r"town|village|market|street|square|city|school", "town", -31),
)]
AGAIN = 9.0  # seconds before the same sound may come back by itself


def on_word(line: dict, hit: re.Match) -> float:
    """When the matched word is said, from the letters before it."""
    words = line.get("words") or []
    n = len(line["text"][: hit.start()].split())
    return line["start"] + (words[min(n, len(words) - 1)]["start"] if words else 0)


def add(play: dict, clock: dict) -> dict:
    """The timeline with its own noises in it. The writer's are never moved; next to one, only a sound that is on a word is added."""
    if play.get("format") != "world":
        return clock
    from flick import score  # it needs the clock as well
    lines = {x["shot"]: x for x in clock["lines"]}
    shots = {s["id"]: s for s in clock["shots"]}
    at_line = {x["id"]: x["shot"] for x in clock["lines"]}
    cues = [dict(c) for c in clock["sfx"]]
    taken = {at_line.get(c["at"], c["at"]) for c in cues}
    played = [(score.closest(c.get("sound")), shots[s]["start"]) for c in cues if (s := at_line.get(c["at"], c["at"])) in shots]

    def free(sound, t):
        return all(sound != x or abs(t - y) >= AGAIN for x, y in played)

    def put(shot, sound, t, gain):
        for n in range(3 if sound == "step" else 1):  # nobody walks one step
            cues.append({"at": shot["id"], "sound": sound, "offset": round(t - shot["start"] + n * .27, 3), "gain": gain - n, "pan": round(.25 * (-1) ** len(cues), 2)})
        played.append((sound, t))

    before = None
    for s in play["shots"]:
        shot, line = shots[s["id"]], lines.get(s["id"])
        if before and s.get("mood") == "action" != before.get("mood"):  # the floor goes away, and we hear it coming
            put(shot, "riser", max(0, shot["start"] - 1.5), -8)
            put(shot, "impact", shot["start"], -5)
        elif before and s.get("mood") == "dread" != before.get("mood"):
            put(shot, "sting", shot["start"], -9)
        elif before and s.get("place") != before.get("place") and free("whoosh", shot["start"]):
            put(shot, "whoosh", max(0, shot["start"] - .4), -14)
        before = s
        found = [(on_word(line, m), sound, gain) for rx, sound, gain in HEARD if line and (m := rx.search(line["text"]))]
        found += [] if s["id"] in taken else [(shot["start"] + .12, sound, gain - 2) for rx, sound, gain in HEARD if rx.search(str(s.get("action") or ""))]
        for t, sound, gain in found:
            if free(sound, t):
                put(shot, sound, t, gain)
                break

    beds = []
    for s in play["shots"]:
        look = f"{s.get('place')} {(play.get('places') or {}).get(s.get('place'), '')}"
        name, gain = next(((sound, gain) for rx, sound, gain in PLACES if rx.search(look)), (None, 0)) if s.get("outside") else (None, 0)
        if beds and beds[-1]["sound"] == name and beds[-1]["end"] == shots[s["id"]]["start"]:
            beds[-1]["end"] = shots[s["id"]]["end"]
        elif name:
            beds.append({"sound": name, "gain": gain, "start": shots[s["id"]]["start"], "end": shots[s["id"]]["end"]})
    return {**clock, "sfx": cues, "beds": beds}
