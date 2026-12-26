"""Screenplay format, structural validation, and the story linter.

A screenplay is JSON. Shots contain beats in playing order; a beat is one of

  {"line": {"id", "speaker", "text", "emotion", ...}}   someone speaks
  {"hold": 1.2, "note": "..."}                           nobody speaks
  {"mark": "door_opens"}                                 a named instant

Nothing in it is timed by hand except holds. The performance sets the timing,
and picture, music and sound effects all read the timeline that results.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

EMOTIONS = {
    "neutral", "deadpan", "tender", "whisper", "wonder", "joy", "amused",
    "fear", "menace", "anger", "grief", "resigned", "longing", "hope", "awe",
    "excited", "cheerful", "playful", "proud", "smug", "sarcastic", "relief", "nervous", "embarrassed", "shy", "guilty", "pleading", "sad", "bored", "confused", "irritated", "defiant", "disgust", "shock", "panic",
}
MOODS = {
    "silence", "dread", "mischief", "action", "tender", "wonder",
    "longing", "grief", "hope", "triumph",
}
ASPECTS = {"9:16": (1080, 1920), "16:9": (1920, 1080), "1:1": (1080, 1080)}
TAG = re.compile(r"\[[a-z ]+\]")


class ScreenplayError(ValueError):
    """The screenplay cannot be produced as written."""


@dataclass(frozen=True)
class Note:
    level: str  # "error" blocks production, "warn" goes back to the writer
    where: str
    message: str

    def __str__(self) -> str:
        return f"{self.level:5} {self.where}: {self.message}"


def load(path: str | Path) -> dict:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    errors = [n for n in validate(data) if n.level == "error"]
    if errors:
        raise ScreenplayError("\n".join(map(str, errors)))
    return data


def lines(play: dict):
    for shot in play["shots"]:
        for beat in shot["beats"]:
            if "line" in beat:
                yield shot, beat["line"]


def spoken(text: str) -> str:
    """Caption text: what is said, without performance tags such as [sigh]."""
    return re.sub(r"\s+", " ", TAG.sub("", text)).strip()


def validate(play: dict) -> list[Note]:
    """Structural problems. Every error here would break a later stage."""
    out: list[Note] = []

    def err(where, msg):
        out.append(Note("error", where, msg))

    if not isinstance(play, dict):
        return [Note("error", "screenplay", "must be a JSON object")]
    for key in ("title", "logline", "characters", "shots"):
        if not play.get(key):
            err("screenplay", f"missing '{key}'")
    if out:
        return out
    if play.get("aspect", "9:16") not in ASPECTS:
        err("screenplay", f"aspect must be one of {sorted(ASPECTS)}")

    ids: set[str] = set()
    marks: set[str] = set()
    for i, shot in enumerate(play["shots"]):
        where = shot.get("id") or f"shot[{i}]"
        if not shot.get("id"):
            err(where, "missing 'id'")
        elif shot["id"] in ids:
            err(where, "duplicate id")
        ids.add(where)
        if shot.get("mood", "silence") not in MOODS:
            err(where, f"unknown mood '{shot['mood']}'; use {sorted(MOODS)}")
        if not shot.get("beats"):
            err(where, "has no beats")
            continue
        for beat in shot["beats"]:
            kinds = [k for k in ("line", "hold", "mark") if k in beat]
            if len(kinds) != 1:
                err(where, f"a beat needs exactly one of line/hold/mark, got {sorted(beat)}")
            elif kinds[0] == "mark":
                if beat["mark"] in marks:
                    err(where, f"duplicate mark '{beat['mark']}'")
                marks.add(beat["mark"])
            elif kinds[0] == "hold":
                if not isinstance(beat["hold"], (int, float)) or beat["hold"] <= 0:
                    err(where, "hold must be a positive number of seconds")
            else:
                line = beat["line"]
                at = f"{where}/{line.get('id', '?')}"
                if not line.get("id"):
                    err(at, "line needs an 'id'")
                elif line["id"] in ids:
                    err(at, "duplicate id")
                ids.add(line.get("id", ""))
                if line.get("speaker") not in play["characters"]:
                    err(at, f"unknown speaker '{line.get('speaker')}'")
                if not spoken(line.get("text", "")):
                    err(at, "line has no words")
                if line.get("emotion", "neutral") not in EMOTIONS:
                    err(at, f"unknown emotion '{line['emotion']}'; use {sorted(EMOTIONS)}")
    for cue in play.get("sfx", []):
        if cue.get("at") not in marks | ids:
            err("sfx", f"cue '{cue.get('sound')}' is at unknown mark '{cue.get('at')}'")
    from flick.cast import KINDS, VOICES, agree
    out += [n for n in agree(play["characters"]) if n.level == "error"]
    for who, c in play["characters"].items():
        if isinstance(c, dict) and c.get("is") is not None and c["is"] not in KINDS:
            err(f"characters.{who}", f"'is' says '{c['is']}'; it is one of {', '.join(KINDS)}")
        ref = ((c or {}).get("voice") or {}).get("ref") if isinstance(c, dict) else None
        if ref and ref not in VOICES:
            err(f"characters.{who}", f"no voice '{ref}'; cast one of {', '.join(VOICES)}")
    return out


FACTUAL = {"explainer", "facts", "myth", "lesson"}  # judged on being true and clear, not on a turn
CLICHES = (
    "here's the thing", "here's the kicker", "here's the catch", "here's the twist", "here's where it gets", "that's it.", "that's the whole", "picture this", "imagine ", "let's talk about", "game-changer", "changes everything",
    "think again", "plot twist", "the truth is", "spoiler alert", "wait for it", "smash that", "comment below",
    "have you ever wondered", "did you know", "in this video", "let's find out", "buckle up", "mind-blowing",
    "in a world", "little did", "once upon a time", "journey of", "testament to",
    "tapestry", "unlock", "dive into", "the power of", "never give up",
    "believe in yourself", "anything is possible", "heart of gold",
)


# "It isn't slow. You're counting it." in its usual forms. Every model writes it, and readers know it by now.
CONTRAST = re.compile(r"""\b(?:is|are|was|were|do|does|did)(?:n't|\ not)\b[^.!?]{1,45}[.;,!?—-]+\s*(?:it|he|she|they|you|that|this|we|i)(?:'s|'re|'m|\ is|\ are|\ was|\ were|\ just)\b
    |\bnot\ (?:just|only|because)?\ ?[^.!?]{1,35}[.;,—-]+\s*(?:it's|it\ is|but|because)\b""", re.I | re.X)
ANSWERED = re.compile(r"\b(?:the|my|your|and the)\s+\w+\?\s+\w", re.I)  # "The result? Chaos."


def sentences(text: str) -> list[str]:
    return [x for x in re.split(r"(?<=[.!?…])\s+", spoken(text)) if re.search(r"\w", x)]


def talk(play: dict) -> dict:
    """How the dialogue is built, counted. A model asked whether lines sound natural says yes; numbers do not flatter."""
    said = [ln for _, ln in lines(play)]
    long = [len(s.split()) for ln in said for s in sentences(ln["text"])]
    share: dict[str, int] = {}
    for ln in said:
        share[ln["speaker"]] = share.get(ln["speaker"], 0) + len(spoken(ln["text"]).split())
    total = max(1, sum(share.values()))
    runs = best = 0
    for n in long:
        runs = runs + 1 if n <= 4 else 0
        best = max(best, runs)
    return {"words": total, "mean": total / max(1, len(long)), "short": sum(n <= 4 for n in long) / max(1, len(long)), "run": best, "share": {k: v / total for k, v in share.items()},
            "turns": sum(a["speaker"] != b["speaker"] for a, b in zip(said, said[1:]))}


def lint_talk(play: dict) -> list[Note]:
    """The ways a script stops sounding like people."""
    out: list[Note] = []

    def warn(where, msg):
        out.append(Note("warn", where, msg))

    said = [ln for _, ln in lines(play)]
    t = talk(play)
    if len(said) >= 5:
        if t["mean"] < 7:
            warn("dialogue", f"sentences average {t['mean']:.1f} words, which sounds like a picture book; join thoughts with because, so, until, which, and aim for 8 to 14")
        if t["short"] > 0.35:
            warn("dialogue", f"{t['short']:.0%} of the sentences have four words or fewer; one in four is plenty")
        if t["run"] >= 3:
            warn("dialogue", f"{t['run']} tiny sentences in a row; make one sentence of them")
    if len(said) >= 6 and len(play["characters"]) > 1:
        for who in play["characters"]:
            name = str(play["characters"][who].get("name") or who).lower()
            if who not in t["share"] and not any(who.lower() in str(s.get("action")).lower() or name in str(s.get("action")).lower() for s in play["shots"]):
                warn(f"characters.{who}", "never speaks and is never seen; give them something to do, or take them out")
        top = max(t["share"], key=t["share"].get)
        if t["share"][top] > 0.8:
            warn("dialogue", f"{top} says {t['share'][top]:.0%} of the words; it is a lecture until somebody argues back")
        elif t["turns"] < 3:
            warn("dialogue", "the characters hardly answer each other; let them interrupt, dodge and push back")
    if len(said) >= 6 and len(t["share"]) > 1:
        for a, b, c in zip(said, said[1:], said[2:]):
            if a["speaker"] == b["speaker"] == c["speaker"] and not (a.get("over") or b.get("over") or c.get("over")):
                warn(c["id"], f"{c['speaker']} talks three lines running; the other one would have cut in by now")
                break
        nods = [b["id"] for a, b in zip(said, said[1:]) if a["speaker"] != b["speaker"] and NOD.match(spoken(b["text"]))]
        if len(nods) > 1:
            warn(nods[1], "answers by agreeing, again; nobody learns or laughs from a yes. Let them dodge, correct or make it worse")
    also = [ln["id"] for ln in said if ALSO.match(spoken(ln["text"]))]
    if also:
        warn(also[0], "starts with 'and then' or 'also'; what happens next must happen because of, or in spite of, what came before")
    joined = [ln["id"] for ln in said if JOINED.search(spoken(ln["text"]))]
    if len(said) >= 6 and len(joined) > .45 * len(said):
        warn("dialogue", f"{len(joined)} of {len(said)} lines are built with 'because' or a comma and 'so', and it starts to sound like a form; ask, accuse, offer, interrupt, change the subject")
    cites = [ln["id"] for ln in said if CITES.search(spoken(ln["text"]))]
    if cites:
        warn(cites[0], "quotes research out loud; put the study in 'sources' and on screen, and let the character state it as something they know, fear or are caught by")
    if play.get("format") in FACTUAL and play.get("plain") not in {ln["id"] for ln in said}:
        warn("plain", "no line answers the question straight; 'plain' names the one that says it in words a ten-year-old would use, without the metaphor")
    fills = [ln["id"] for ln in said if FILLER.search(spoken(ln["text"]))]
    if len(fills) > 1:
        warn(fills[1], "'listen', 'you know', 'I mean' again; start at the word that matters")
    aim = play.get("aim")
    if aim and t["words"] > 1.2 * aim:
        warn("length", f"{t['words']} words, and the film has room for {aim}; cut the weakest lines whole instead of trimming all of them")
    before = ""
    for ln in said:
        text = spoken(ln["text"])
        if len(text.split()) == 1:
            warn(ln["id"], "one word is too little for a voice to act; give it three or more")
        if CONTRAST.search(text):
            warn(ln["id"], "the 'it isn't X, it's Y' formula; say what it is, with a detail nobody expects")
        if ANSWERED.search(text):
            warn(ln["id"], "a question answered at once; let somebody else answer, or make it a statement")
        new, old = content(text), content(before)
        if len(new) >= 3 and len(new & old) >= max(3, 0.7 * len(new)):
            warn(ln["id"], "says the line before it again in other words; add something new or cut it")
        before = text
    order = {x: i for i, x in enumerate(b.get("mark") or b["line"]["id"] for s in play["shots"] for b in s["beats"] if "mark" in b or "line" in b)}
    waived = play.get("asked_for") or {}
    back = play.get("running")
    if "funny" not in waived and len(said) >= 6:
        seen = [order[x] for x in back if x in order] if isinstance(back, list) else []
        if len(set(seen)) < 2:
            warn("running", "nothing comes back; 'running' names two or three lines or marks where the same small thing returns, changed each time")
        elif max(seen) - min(seen) < 3:
            warn("running", "it comes back too soon to be a surprise; plant it early and pay it late")
    if "learn" not in waived and len(said) >= 6:
        known = [x for x in play.get("learn") or [] if isinstance(x, dict) and x.get("line") in order and x.get("knows")]
        need = 3 if play.get("format") in FACTUAL else 1
        if len(known) < need:
            warn("learn", f"the viewer comes out knowing {len(known)} new things and {need} is the least; 'learn' names the line that tells each one")
    v = play.get("viewer")
    if "viewer" in waived:
        pass
    elif not isinstance(v, dict) or not v.get("does"):
        warn("viewer", "nothing for the viewer to do, bet on or know better; add one thing, and 'viewer' saying where it is asked and paid")
    elif v.get("asked") not in order or v.get("paid") not in order:
        warn("viewer", "'asked' and 'paid' must be ids of lines or marks in this film")
    elif order[v["asked"]] >= order[v["paid"]]:
        warn("viewer", "it is paid off before it is asked; ask early, pay late")
    elif order[v["asked"]] > len(order) * .5:
        warn("viewer", "it is asked in the second half; by then they have gone")
    elif play.get("format") in FACTUAL and len(said) >= 7 and v.get("again") not in order:
        warn("viewer", "asked once and forgotten until the end; mention it again in the middle, in 'again', so that they keep doing it")
    return out


NOD = re.compile(r"(?:yes|yeah|yep|right|exactly|true|of course|sure|okay|ok|correct|indeed|good (?:point|idea)|great|wow|really\?|that's (?:right|true|amazing|incredible))\b", re.I)
ALSO = re.compile(r"(?:and then|also|next|another (?:thing|fact|reason)|fun fact|in fact|basically|so basically)\b", re.I)
JOINED = re.compile(r"\bbecause\b|,\s+so\b", re.I)
CITES = re.compile(r"\b(?:stud(?:y|ies)|research(?:ers)?|scientists?|experts?|experiments?|according to|scholars?|psychologists? (?:say|found|call))\b|\bin robot tests\b", re.I)
FILLER = re.compile(r"(?:^|[.!?,]\s)(?:listen|look|you know|i mean|honestly|well|you see|the thing is)\b", re.I)
SMALL = set("a an and are as at be been but by can did do does for from had has have he her him his i in is it its just me my no not of on or our she so some than that the their them then there they this to up us was we were what when where which who why will with would you your".split())


def content(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z']+", text.lower()) if w not in SMALL and len(w) > 2}


def lint(play: dict) -> list[Note]:
    """Story problems that make viewers leave. Craft rules, not taste."""
    out = validate(play)
    if any(n.level == "error" for n in out):
        return out

    def warn(where, msg):
        out.append(Note("warn", where, msg))

    if play.get("format") == "world" and not play.get("own"):
        from flick import tale
        return out + tale.lint(play)

    said = list(lines(play))
    if not said:
        warn("story", "nobody speaks; make sure the pictures alone carry it")
        return out

    quiet = 0.0
    for beat in play["shots"][0]["beats"]:
        if "line" in beat:
            break
        quiet += beat.get("hold", 0)
    if quiet > 1.5:
        warn("hook", f"{quiet:.1f}s pass before the first word; viewers decide in about 1.5s")
    first = spoken(said[0][1]["text"])
    if len(first.split()) > 16:
        warn("hook", f"first line is {len(first.split())} words; land it in 16 or fewer")

    feelings = [ln.get("emotion", "neutral") for _, ln in said]
    need = min(8, max(4, len(said) // 3))
    if len(said) >= 5 and len(set(feelings)) < need:
        warn("performance", f"only {len(set(feelings))} emotions across {len(said)} lines; use {need} or more, so the voices change colour")
    for a, b, c in zip(feelings, feelings[1:], feelings[2:]):
        if a == b == c:
            warn("performance", f"three lines in a row are '{a}'; change the colour of one")
            break
    moods = [s.get("mood", "silence") for s in play["shots"]]
    if len(moods) >= 4 and len(set(moods)) < 3:
        warn("music", "the mood barely changes; the story needs a turn the score can play")
    factual = play.get("format") in FACTUAL
    if factual and not play.get("sources"):
        warn("facts", "no 'sources'; every factual line needs one the viewer could check")
    if not factual and not any(b.get("hold", 0) >= 1.2 for s in play["shots"][1:] for b in s["beats"]):
        warn("rhythm", "no hold of 1.2s or longer; the big moment needs silence around it")

    for shot, line in said:
        text = spoken(line["text"])
        if max(map(lambda s: len(s.split()), sentences(text)), default=0) > 24:
            warn(line["id"], "a sentence of more than 24 words; split it")
        for phrase in CLICHES:
            if phrase in text.lower():
                warn(line["id"], f"stock phrase '{phrase}'; say something only this story could say")
    if play.get("own"):
        return [n for n in out if n.level == "error"]  # their script is not ours to mark
    for shot in play["shots"]:
        if not shot.get("action"):
            warn(shot["id"], "no 'action'; write what we SEE, not just what we hear")
        if not shot.get("intent"):
            warn(shot["id"], "no 'intent'; if you cannot say why the shot exists, cut it")
    if not factual and not play.get("turn"):
        warn("story", "no 'turn'; name the moment that changes what the audience believed")
    return out + lint_talk(play) + lint_world(play)


POWERS = r"\b(aura|qi|chi|blast|beam|shield|sword|lightning|fire|flame|shockwave|wave of|energy|technique|spirit|glow)"
HUMAN = {"human", "person", "people", "man", "woman", "child", "kid", "teen", "elder"}


def lint_world(play: dict) -> list[Note]:
    """The defaults: a cast of people, many places, scenes played out and not told. The brief can rule each one out in 'asked_for'."""
    out: list[Note] = []
    waived = play.get("asked_for") or {}

    def warn(where, msg):
        out.append(Note("warn", where, msg))

    said = list(lines(play))
    words: dict[str, int] = {}
    told = 0
    for _, ln in said:
        n = len(spoken(ln["text"]).split())
        if ln.get("over"):
            told += n
            continue
        words[ln["speaker"]] = words.get(ln["speaker"], 0) + n
    total = sum(words.values()) or 1
    chars = play["characters"]
    if "cast" not in waived:
        if len(words) < 3:
            warn("cast", f"{len(words)} people speak in the scenes; a story needs three or more, each wanting something different")
        top, most = max(words.items(), key=lambda kv: kv[1], default=("", 0))
        if len(words) >= 2 and most > .45 * total:
            warn(top, f"has {most * 100 // total}% of the words in the scenes; the others answer back, interrupt, and win some")
    if "narrator" not in waived and said:
        tellers = [w for w, c in chars.items() if isinstance(c, dict) and c.get("narrator")]
        share = told / (told + total)
        if len(tellers) != 1:
            warn("narrator", "the hero tells the story: one character has \"narrator\": true, and their narrated lines have \"over\": true")
        elif not said[0][1].get("over") and not (len(said) > 1 and said[1][1].get("over")):
            warn("narrator", "the storyteller opens the film: where we are, who they are, what is wrong")
        elif share < .2:
            warn("narrator", f"the storyteller has {share:.0%} of the words; they carry us between scenes and say what the hero feels, about a third")
        elif share > .55:
            warn("narrator", f"the storyteller has {share:.0%} of the words, and is retelling what the scenes should show; give the scenes more")
        if tellers:
            name = str(chars[tellers[0]].get("name") or tellers[0]).lower().split()[0]
            opening = " ".join(spoken(ln["text"]).lower() for _, ln in [x for x in said if x[1].get("over")][:2])
            if name not in opening and not re.search(r"\b(i'm|i am|my name)\b", opening):
                warn("narrator", "the storyteller says who they are in their first two lines")
        if tellers and any(ln.get("over") and ln["speaker"] != tellers[0] for _, ln in said):
            warn("narrator", "only the storyteller speaks over the picture")
    if "fight" not in waived and len(play["shots"]) >= 5 and not any(s.get("fight") for s in play["shots"]):
        warn("fight", "no fight; the story builds to a fight or a showdown, marked with \"fight\": true, each beat a mark the stage can show")
    elif "fight" not in waived and "powers" not in waived and not re.search(POWERS, " ".join(str(s.get("action", "")) for s in play["shots"] if s.get("fight")), re.I):
        warn("fight", "the fight has no powers; give the fighters named techniques the stage can show: an aura, a qi blast, a beam, a shield, a flying sword, lightning, fire, a shockwave")
    if "human" not in waived:
        for who, c in chars.items():
            kind = str((c or {}).get("kind", "human")).lower() if isinstance(c, dict) else "human"
            if kind not in HUMAN:
                warn(f"characters.{who}", f"is a {kind}; the cast is people unless the brief asks for {kind}s")
    if "places" not in waived and len(play["shots"]) >= 5:
        places = {str(s.get("place", "")).strip().lower() for s in play["shots"]} - {""}
        if len(places) < 3:
            warn("places", f"{len(places)} places; the story moves through three or more, give every shot a 'place'")
        elif not any(s.get("outside") for s in play["shots"]):
            warn("places", "every place is indoors; take at least one scene outside: a street, a park, a roof, a shore")
    if "detail" not in waived:
        scenes: list[list] = []
        for shot in play["shots"]:
            place = str(shot.get("place", "")).strip().lower()
            talk_ = [b["line"] for b in shot["beats"] if "line" in b and not b["line"].get("over")]
            if scenes and (not place or place == scenes[-1][0]):
                scenes[-1][1].extend(talk_)
            else:
                scenes.append([place, list(talk_)])
        for place, talk_ in scenes:
            if place and 0 < len(talk_) < 4:
                warn("scene", f"the scene at {place} has {len(talk_)} lines; play it out (four to ten exchanges that turn something) or merge it into another")
            elif place and len({ln["speaker"] for ln in talk_}) == 1 and len(talk_) > 1:
                warn("scene", f"at {place} one person talks alone; somebody answers back")
    scene_lines = [x for x in said if not x[1].get("over")]
    if "detail" not in waived and len(scene_lines) >= 4:
        turns = sum(a[1]["speaker"] != b[1]["speaker"] for a, b in zip(scene_lines, scene_lines[1:]))
        if turns < .6 * (len(scene_lines) - 1):
            warn("dialogue", "too few exchanges; people talk to each other, line for line, instead of taking turns at speeches")
    voices: dict[tuple, str] = {}
    for who in words:
        v = (chars.get(who) or {}).get("voice") or {}
        key = (v.get("ref"), round(float(v.get("pitch", 0)) / 2))
        if key[0] and key in voices:
            warn(f"characters.{who}", f"sounds the same as {voices[key]}; cast another voice")
        voices.setdefault(key, who)
    return out
