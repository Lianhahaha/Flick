"""The voices a film can be cast from, and what each one sounds like, so the writer casts by ear and not by name."""

from __future__ import annotations

# Kokoro v1.0, English. a = American, b = British; f = female, m = male. The notes are what a casting director would write down.
VOICES = {
    "af_heart": "warm, open, early thirties; the friend who tells you the truth kindly",
    "af_bella": "bright and quick, twenties; excitable, a little too loud at parties",
    "af_nicole": "soft, close and breathy; secrets, night-time, tenderness",
    "af_sarah": "clear and grounded, forties; a nurse, a manager, a mother who has seen it all",
    "af_sky": "light and young, late teens; eager, quick to laugh, quick to worry",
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


def menu() -> str:
    """The voice list as the writer reads it."""
    return "\n".join(f"- {ref}: {note}" for ref, note in VOICES.items())


def name(ref: str) -> str:
    return ref.split("_")[1].capitalize()


def wish(ref: str | None) -> str:
    """What the writer is told when the person has already picked who tells it."""
    return f"\nThe person has already cast the narrator: {ref} ({VOICES[ref]}). Write the narrator as somebody who sounds like that, and give this voice to nobody else." if ref else ""


def narrate(play: dict, ref: str | None) -> dict:
    """Whoever tells the film gets the voice that was picked, as it was heard; anybody else who had it takes the narrator's old one."""
    people = play.get("characters") or {}
    if not ref or not people:
        return play
    said = [line.get("speaker") for shot in play.get("shots", []) for line in shot.get("lines", [])]
    teller = next((k for k, c in people.items() if c.get("narrator")), None) or max(people, key=said.count)
    old = (people[teller].get("voice") or {}).get("ref")
    if old != ref:
        spare = old or next(v for v in VOICES if v != ref and v[:2] == ref[:2])
        for c in people.values():
            if (c.get("voice") or {}).get("ref") == ref:
                c["voice"]["ref"] = spare
    people[teller]["voice"] = {"ref": ref}
    return play
