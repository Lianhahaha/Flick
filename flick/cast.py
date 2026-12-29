"""The voices a film can be cast from, and what each one sounds like, so the writer casts by ear and not by name."""

from __future__ import annotations

import re

from flick.screenplay import Note

# Kokoro v1.0, English. a = American, b = British; f = female, m = male. The notes are what a casting director would write down.
VOICES = {
    "af_heart": "warm, open, early thirties; the friend who tells you the truth kindly",
    "af_bella": "bright and quick, twenties; excitable, a little too loud at parties",
    "af_nicole": "soft, close and breathy; secrets, night-time, tenderness",
    "af_sarah": "clear and grounded, forties; a nurse, a manager, a mother who has seen it all",
    "af_sky": "a young American woman, about twenty; light, sincere and quick, tells it as if she cannot wait to get to the next bit; made for telling a story",
    "af_nova": "crisp and modern, late twenties; confident, a little sharp",
    "af_alloy": "even and level, thirties; calm under pressure, dry",
    "af_aoede": "smooth and musical; a storyteller, a singer, somebody charming",
    "af_jessica": "casual and chatty, twenties; the coworker with all the gossip",
    "af_kore": "low and steady; serious, thoughtful, few words",
    "af_river": "relaxed and husky; laid-back, amused by everything",
    "am_michael": "warm baritone, forties; a dad, a coach, reassuring",
    "am_adam": "plain and deep, thirties; an ordinary guy who is out of his depth",
    "am_echo": "resonant and round; announcer-ish, a showman",
    "am_eric": "even, professional, thirties; the polite one who is furious inside",
    "am_liam": "young and friendly, early twenties; earnest, a beginner",
    "am_puck": "an American boy of sixteen; quick, playful, mischievous; a trickster, a kid brother",
    "am_onyx": "very deep and dark; menace, authority, the big guy",
    "am_fenrir": "gruff and rough; a worker, a grump, somebody tired",
    "am_santa": "jolly, older, round; a grandfather, a shopkeeper, a softie",
    "bf_emma": "warm British, thirties; sensible, kind, quietly funny",
    "bf_alice": "crisp British; precise, a teacher, a little stern",
    "bf_isabella": "refined British; elegant, posh, rarely impressed",
    "bf_lily": "a British girl of twelve; thoughtful, soft, a little husky, quietly funny",
    "bm_george": "older British gentleman; dignified, slow, wise or pompous",
    "bm_fable": "British storyteller; lively, theatrical, wry",
    "bm_lewis": "deep, gravelly British; weathered, serious, a villain or a veteran",
    "bm_daniel": "calm British, thirties; measured, dry, the reasonable one",
}


TELLER = "af_sky"  # the voice that was made for telling a story fast
# Who somebody is to look at, and which voices that can be. The second letter of a voice says whose it is.
SEXES = {"girl": "f", "woman": "f", "boy": "m", "man": "m"}
KINDS = (*SEXES, "creature", "thing", "anomaly")
YOUNG = {"girl": ("bf_lily", "af_sky", "af_bella"), "boy": ("am_puck", "am_liam")}


def sounds(ref: str | None) -> str | None:
    return ref[1] if ref in VOICES else None


def agree(people: dict, speak=None) -> list[Note]:
    """Does everybody sound like who they are? A boy's face with a girl's voice is the first thing anybody sees."""
    out = []
    for who, c in people.items():
        is_, ref = (c.get("is"), (c.get("voice") or {}).get("ref")) if isinstance(c, dict) else (None, None)
        if speak is not None and who not in speak or is_ not in SEXES or not sounds(ref):
            continue
        if sounds(ref) != SEXES[is_]:
            fit = [v for v in VOICES if v[1] == SEXES[is_]]
            out.append(Note("error", f"characters.{who}", f"is a {is_} and has the voice of a {'woman' if sounds(ref) == 'f' else 'man'} ({ref}); cast one of {', '.join(YOUNG.get(is_, fit))}"))
        elif is_ in YOUNG and ref not in YOUNG[is_]:
            out.append(Note("error" if re.search(r"older|elder|grand|retired|sixties|seventies", VOICES[ref]) else "warn", f"characters.{who}", f"is a {is_} with a grown-up's voice ({ref}); cast one of {', '.join(YOUNG[is_])}"))
    return out


def unsaid(people: dict) -> list[Note]:
    """Whoever is new has to say who they are, or the voice and the figure are guesses."""
    return [Note("error", f"characters.{who}", f"\"is\" has to be one of {', '.join(KINDS)}: it decides the voice and the figure") for who, c in people.items() if isinstance(c, dict) and c.get("is") not in KINDS]


def recast(play: dict) -> dict:
    """The last word, when the writer would not change it: whoever sounds like somebody else gets the nearest voice nobody has yet."""
    people = play.get("characters") or {}
    for note in agree(people):
        if note.level == "error":
            c = people[note.where.partition(".")[2]]
            taken, want = {(x.get("voice") or {}).get("ref") for x in people.values()}, SEXES[c["is"]]
            pool = [*YOUNG.get(c["is"], ()), *sorted((v for v in VOICES if v[1] == want), key=lambda v: v[0] != c["voice"]["ref"][0])]
            c["voice"] = {**c["voice"], "ref": next((v for v in pool if v not in taken), pool[0])}
    return play


def menu() -> str:
    """The voice list as the writer reads it. The ones that were made as people, with five moods each, sound the most like one."""
    from flick.voice import person
    alive = [ref for ref in VOICES if person(ref)]
    return "\n".join(f"- {ref}: {note}{' (sounds most like a real person: ' + ('first choice for the teller, unless the brief or the story clearly wants a man, a child or somebody old)' if ref == TELLER else 'good for the teller and whoever talks the most)') if ref in alive else ''}" for ref, note in sorted(VOICES.items(), key=lambda x: (x[0] != TELLER, x[0] not in alive)))


def name(ref: str) -> str:
    return ref.split("_")[1].capitalize()


def wish(ref: str | None) -> str:
    """What the writer is told when the person has already picked who tells it."""
    return f"\nThe person has already cast the narrator: {ref} ({VOICES[ref]}). Write the narrator as somebody who sounds like that (a {'girl or a woman' if ref[1] == 'f' else 'boy or a man'}), and give this voice to nobody else." if ref else ""


def narrate(play: dict, ref: str | None) -> dict:
    """Whoever tells the film gets the voice that was picked, as it was heard; anybody else who had it takes the narrator's old one."""
    people = play.get("characters") or {}
    if not ref or not people:
        return recast(play)
    said = [line.get("speaker") for shot in play.get("shots", []) for line in shot.get("lines", [])]
    teller = next((k for k, c in people.items() if c.get("narrator")), None) or max(people, key=said.count)
    old = (people[teller].get("voice") or {}).get("ref")
    if old != ref:
        spare = old or next(v for v in VOICES if v != ref and v[:2] == ref[:2])
        for c in people.values():
            if (c.get("voice") or {}).get("ref") == ref:
                c["voice"]["ref"] = spare
    people[teller]["voice"] = {"ref": ref}
    if (is_ := people[teller].get("is")) in SEXES and SEXES[is_] != ref[1]:  # the person chose the voice, so the figure follows it
        people[teller]["is"] = {"girl": "boy", "boy": "girl", "woman": "man", "man": "woman"}[is_]
    return recast(play)
