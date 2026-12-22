"""The writers' room: what happens before and after a draft.

  own_script  somebody brought their own words; they are kept exactly, and code makes sure of it
  pitch       what is funny, what is true, who wants what and what the viewer does, settled before a line is written
  read        people who have never seen the script say where they stopped caring

A model that writes a script in one go writes the average of all scripts. Deciding the parts first is what makes one worth watching, and
each part is something code can check is there.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

# ---------------------------------------------------------------- their script, their words

CUE = re.compile(r"^\s*(?:[-•]\s*)?\**([A-Za-z][\w .'’&-]{0,28}?)\**\s*(?:[(\[]([^)\]]{1,60})[)\]])?\s*\**\s*[:：]\s*\**\s*(\S.*)$")
NAME = re.compile(r"^\s*\**([A-Z][A-Z0-9 .'’-]{1,28})\**\s*(?:\(([^)]{1,60})\))?\s*$")  # a name alone on its line, as in a film script
LABELS = set("""title format length duration seconds style look mood tone setting scene shot location place time music sfx sound visual visuals camera action note notes topic idea brief
    characters character cast voice aspect ratio audience goal plot summary logline hook hint example script dialogue dialog story genre theme ending twist warning ps int ext text caption on-screen
    requirements rules important language pace fade cut step""".split())
OFFERED = re.compile(r"\b(?:(?:(?:use|using|read|follow|film|animate|make|with)\b[^.\n:]{0,20}\b(?:this|these|my|the following)|here(?:'s| is)|this is|below is|i wrote)\b[^.\n:]{0,30}\b(?:script|narration|voice-?over|dialogue|monologue|poem|lines)|word[- ]for[- ]word|verbatim|exact(?:ly)? (?:these|this|my|the) (?:words|script|lines|text)|my (?:own )?(?:script|narration|voice-?over))\b", re.I)
REWORK = re.compile(r"\b(?:improve|rewrite|re-write|punch(?:ing)? up|polish|fix|make (?:it|this|my script|the script) (?:better|funnier|shorter|longer|scarier)|based on|inspired by|turn (?:it|this) into|expand|shorten)\b", re.I)
NOT_YET = re.compile(r"\b(?:write|make|create|generate|give|need|want)\b[^.\n]{0,30}\ba (?:\w+ ){0,3}script\b", re.I)  # asking for one, not bringing one
MOST = 24  # words in one breath


@dataclass
class Script:
    lines: list[tuple[str, str]] = field(default_factory=list)  # who, and exactly what
    notes: list[str] = field(default_factory=list)              # everything that is not spoken

    @property
    def words(self) -> int:
        return sum(len(text.split()) for _, text in self.lines)


def own_script(brief: str, sure: bool = False) -> Script | None:
    """The script inside a message, if there is one to be filmed as it stands. sure: they said it is one."""
    rows, found, who = brief.replace("\r", "").split("\n"), Script(), None
    cues = 0
    for row in rows:
        row = row.strip()
        cue, name = CUE.match(row), NAME.match(row)
        if not row:
            who = None
        elif cue and cue[1].strip().lower().split()[0] not in LABELS and len(cue[1].split()) <= 3 and not cue[3].startswith("//"):
            cues += 1
            say(found, cue[1], cue[3], cue[2])
            who = None
        elif name and name[1].lower().split()[0] not in LABELS:
            who = name[1].strip()
            cues += 1
            if name[2]:
                found.notes.append(f"{who}: {name[2]}")
        elif who and not re.match(r"^[\[(*]", row):
            say(found, who, row, None)
        else:
            found.notes.append(row)
    speech = found.words / max(1, len(brief.split()))
    asked_to_change = REWORK.search(" ".join(found.notes))
    if cues >= 3 and len(found.lines) >= 3 and speech > .4 and (sure or not asked_to_change):
        return found
    if sure or (OFFERED.search(brief) and not REWORK.search(brief) and not NOT_YET.search(brief)):
        return narration(brief, sure)
    return None


def say(script: Script, who: str, text: str, how: str | None) -> None:
    who = who.strip(" *")
    if how:
        script.notes.append(f"{who}: {how}")
    for aside in re.findall(r"\(([^)]{1,60})\)", text):  # (laughing) is how, not what
        script.notes.append(f"{who}, at \"{text[:40]}\": {aside}")
    text = re.sub(r"\s+", " ", re.sub(r"\([^)]{1,60}\)|\*+", " ", text)).strip().strip("“”\"").strip()
    script.lines += [(who, piece) for piece in breaths(text)]


def narration(brief: str, sure: bool) -> Script | None:
    """Plain prose to be read out: what follows the words that offered it."""
    offer = OFFERED.search(brief)
    before, body = "", brief
    if offer:
        rest = brief[offer.end():]
        cut = re.search(r":\s*|\n\s*", rest)
        if cut:
            before, body = brief[:offer.end() + cut.start()], rest[cut.end():]
        elif not sure:
            return None
    script = Script(notes=[before] if before.strip() else [])
    for row in body.split("\n"):
        row = row.strip()
        if re.fullmatch(r"[\[(].*[\])]", row):
            script.notes.append(row)
        elif row:
            say(script, "Narrator", row, None)
    return script if script.words >= (3 if sure else 20) else None


def breaths(text: str) -> list[str]:
    """Long speeches in pieces a voice can say and a caption can hold. Joined again they are the same words."""
    out: list[str] = []
    for part in re.split(r"(?<=[.!?…])\s+", text):
        while len(part.split()) > MOST:
            words = part.split()
            at = next((i for i in range(MOST, MOST // 3, -1) if words[i - 1][-1] in ",;:—–-"), MOST)
            out.append(" ".join(words[:at]))
            part = " ".join(words[at:])
        if out and len((out[-1] + " " + part).split()) <= 12 and len(part.split()) < 4:
            out[-1] += " " + part  # "No. Never." is one breath
        elif part:
            out.append(part)
    return out


def keep_words(play: dict, script: Script) -> dict:
    """Put their words back, all of them and in their order, whatever came back from the writer."""
    wanted = {f"l{i:02d}": text for i, (_, text) in enumerate(script.lines, 1)}
    who = {f"l{i:02d}": name for i, (name, _) in enumerate(script.lines, 1)}
    people = {str(c.get("name", k)).lower(): k for k, c in play["characters"].items()} | {k.lower(): k for k in play["characters"]}
    for name in dict.fromkeys(who.values()):
        if name.lower() not in people:
            key = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_") or "narrator"
            play["characters"][key] = {"name": name, "role": "speaks", "voice": {}}
            people[name.lower()] = key
    place, feeling = {}, {}
    for s, shot in enumerate(play["shots"]):
        for beat in shot["beats"]:
            if "line" in beat and beat["line"].get("id") in wanted:
                place.setdefault(beat["line"]["id"], s)
                feeling.setdefault(beat["line"]["id"], beat["line"])
    order, at = {}, 0
    for key in wanted:  # a line stays in the shot it was given, unless that would put it before the one it follows
        at = max(at, place.get(key, at))
        order[key] = at
    for s, shot in enumerate(play["shots"]):
        mine = [k for k in wanted if order[k] == s]
        beats = []
        for beat in shot["beats"]:
            if "line" not in beat:
                beats.append(beat)
            elif mine:
                beats.append({"line": line_of(mine.pop(0), wanted, who, people, feeling)})
        shot["beats"] = beats + [{"line": line_of(k, wanted, who, people, feeling)} for k in mine] or [{"hold": 1.0}]
    return {**play, "own": True}


def line_of(key, wanted, who, people, feeling) -> dict:
    old = {k: v for k, v in (feeling.get(key) or {}).items() if k in ("emotion", "after")}
    return {"emotion": "neutral", **old, "id": key, "speaker": people[who[key].lower()], "text": wanted[key]}


def own_task(script: Script) -> str:
    said = "\n".join(f"l{i:02d} {who}: {text}" for i, (who, text) in enumerate(script.lines, 1))
    notes = "\n".join(script.notes) or "(none)"
    return f"""# Task
The person who ordered this film wrote the script. You do not write or improve a word of it. Here are the lines, in order:

{said}

What else they said about it:
{notes}

Turn it into the screenplay JSON: one line beat for each line above, with the same id, the same words and the same order, the right speaker and the
emotion the words ask for. You add what we see: shots, actions, marks, holds, moods, sound effects, and a fitting voice for everybody. The length is whatever
their words need. Leave out "viewer", "learn" and "running". Use their title if they gave one. Return only the JSON."""


# ---------------------------------------------------------------- the pitch

def pitch_task(brief: str, facts: bool) -> str:
    truth = """Look things up first. Then write down four true things about this that made you say "wait, really?", each with its source. Prefer the thing that
explains something the viewer has already noticed about their own life, and the detail only somebody who works with it knows."""
    if not facts:
        truth = """First write down four true, precise things about the world this happens in: how the job is really done, what it smells like, the rule everybody there knows,
the small thing that goes wrong every week. Only what you are sure of. A film about a lighthouse keeper is better for knowing how the lamp is cleaned."""
    return f"""# Before you write: the room
Brief: {brief!r}

Do not write the script yet. {truth}

Then pitch three films that have nothing in common with each other. Skip the first idea that came to mind; everybody had that one. The brief wins: whatever it asks for
(a tone, a person, an ending, a joke or no jokes) all three pitches do. Where it says nothing, the film is fun, it lets the viewer play along, it puts them inside a place, and
they come out knowing something. Keep each field under 25 words. For each pitch:

- "situation": somebody wants something small and ordinary, badly, in a place where they can't have it. It has to go wrong by itself: each thing they do to fix it makes it worse.
  The smaller the thing and the more seriously they take it, the funnier. If you could swap in another topic and the situation still works, it is the wrong situation.
- "people": three to six humans (unless the brief asks for animals or objects), different ages and jobs. Each wants something another one's plan ruins. Each has one habit of talking that is theirs alone (one exaggerates and one corrects; one is
  polite when furious; one answers a question nobody asked) and words from their own trade. Cover the names, and you still know who is speaking.
- "places": three or more real places the story moves through, at least one outside; what is in each one that the scene can use.
- "true": which of the true things the story cannot happen without. It comes out because somebody uses it as a weapon, an excuse or a confession, never as a lesson.
- "game": what the viewer does. Something their body does now, a bet with sides to pick, or a secret they know before the characters do. Where it starts, where it is
  mentioned again, and how it pays out. It is the same thing the film is about, not a quiz stuck onto it.
- "plants": two things that look like jokes or furniture when they appear and turn out to matter. One is a running joke: seen twice, and the third time it means the opposite.
- "turn": what the viewer believed, and what is so instead.
- "teller": the hero who tells it, in the first person, and the first two sentences they say: where we are, who they are, what is wrong. Plain and gripping,
  like "In Harrowgate there is one bakery, and my grandpa and I live above it. Every night at nine, somebody tries to steal our oven."
- "fight": who fights whom and why, where, and the named powers or techniques each one has (qi, cultivation, a flying sword, lightning, fire, a shield of light), unless the brief rules it out.
- "first": the first thing said, 20 words or fewer: the teller's opening. "last": the last thing said or seen.
- "retell": how somebody tells it to a friend, 20 words or fewer. If that sentence is dull, so is the film.

Return JSON: {{"true": [{{"fact": "...", "source": "<url, or 'known'>"}}], "pitches": [{{"title": "...", "situation": "...", "people": [{{"name": "...", "is": "...", "wants": "...", "talks": "..."}}], "places": ["..."],
"true": "...", "game": {{"does": "...", "starts": "...", "again": "...", "pays": "..."}}, "plants": [{{"plant": "...", "payoff": "..."}}], "teller": "...", "fight": "...", "turn": "...", "first": "...", "last": "...", "retell": "..."}}],
"best": <0, 1 or 2>, "why": "why a tired stranger finishes this one"}}"""


def gaps(pitch: dict) -> list[str]:
    """What a pitch has not decided yet."""
    if not isinstance(pitch, dict):
        return ["not a pitch"]
    out = [f"no {k}" for k in ("situation", "true", "turn", "first", "last", "retell") if not str(pitch.get(k) or "").strip()]
    people = [p for p in pitch.get("people") or [] if isinstance(p, dict)]
    if len(people) < 2:
        out.append("one person has nobody to argue with")
    if any(not p.get("wants") or not p.get("talks") for p in people):
        out.append("somebody has no want, or no way of talking")
    if len({str(p.get("wants")).lower() for p in people}) < len(people):
        out.append("two people want the same thing")
    game = pitch.get("game") if isinstance(pitch.get("game"), dict) else {}
    out += [f"the game has no '{k}'" for k in ("does", "starts", "pays") if not game.get(k)]
    if len(pitch.get("plants") or []) < 2:
        out.append("fewer than two plants")
    if len(str(pitch.get("retell") or "").split()) > 24:
        out.append("it takes too long to retell")
    if len(str(pitch.get("first") or "").split()) > 18:
        out.append("the first line is too long")
    return out


def choose(room: dict) -> dict | None:
    """The most finished pitch; between equals, the one the writer believes in."""
    pitches = [p for p in (room.get("pitches") if isinstance(room, dict) else None) or [] if isinstance(p, dict)]
    if not pitches:
        return None
    best = room.get("best")
    return min(enumerate(pitches), key=lambda x: (len(gaps(x[1])), x[0] != best))[1]


# ---------------------------------------------------------------- the table read

def read_task(script: str, brief: str) -> str:
    return f"""A script is being read aloud for the first time. The film was ordered with these words: {brief!r}

{script}

Three people at the table have never seen it, and each says what they really think.
- MARA, who does this for a living, knows the subject. She hears what is wrong, vague or something everybody knows already.
- DEV is nineteen and has his thumb on the screen. He says the exact line where he would have scrolled on.
- DEV also says every line he could not follow on first hearing: a name nobody introduced, a thing nobody explained, a joke that needs the script.
- JO writes comedy. Jo marks where they laughed out loud, where a joke is only shaped like a joke, and which line could be said by the other character without anybody noticing.

Nobody is polite, and nobody praises. Judge the words that are there. If the film was ordered to be sad, quiet or serious, a missing joke is not a fault.
Return JSON: {{"about": "<what the film says, in one sentence, as Dev would tell a friend>", "answer": "<if the order asks a question or a how-to: the answer this script gives, in your own plain words, or null if nobody really says it>", "left": "<line id where Dev left, or null>", "laughs": ["<line ids>"], "learned": "<what you know now that you did not, or null>",
"lost": ["<ids of lines Dev could not follow>"], "notes": [{{"line": "<line id>", "who": "Mara|Dev|Jo", "says": "what is wrong with it, in one sentence"}}]}}
At most eight notes, the worst first."""


def punch_task(read: dict, faults: list[str]) -> str:
    heard = ""
    if read:
        notes = "\n".join(f"- {n.get('line')}: {n.get('who')}: {n.get('says')}" for n in (read.get("notes") or [])[:8] if isinstance(n, dict)) or "- (no notes on single lines)"
        missing = "" if read.get("answer") else "If the film was ordered as a question, NOBODY COULD SAY THE ANSWER after hearing it. That comes first: rewrite the line in 'plain' so that it says why, in everyday words.\n"
        heard = f"""The script was read aloud by three people who had never seen it.

Dev thinks it says this: {read.get('about') or '(he could not say)'} If that is not it, one line has to say it straight.
{missing}{f"He would have left at {read['left']}. What stands just before that is where it went slack." if read.get("left") else "He stayed to the end."}
{f"He could not follow {', '.join(map(str, read['lost']))}: those come first. Introduce, explain or cut, so a stranger understands each one on first hearing. " if read.get("lost") else ""}They laughed at: {', '.join(map(str, read.get('laughs') or [])) or 'nothing'}. They learned: {read.get('learned') or 'nothing'}.
{notes}
"""
    counted = ("Counted in the script:\n" + "\n".join(f"- {x}" for x in faults) + "\n") if faults else ""
    return f"""{heard}{counted}
You wrote it, so you know what each line was for. For every note, do not repair the words: find what the character is trying to get from the other one at that moment, and let them
try it another way. The surprising word goes last. Leave alone what they laughed at. Cut a line rather than explain it. Return JSON with only the changes:
{{"lines": {{"<line id>": {{"text": "...", "emotion": "..."}}}}, "cut": ["<line ids>"], "add": [{{"after": "<line id>", "line": {{"id": "<new id>", "speaker": "...", "text": "...", "emotion": "..."}}}}],
"shots": {{"<shot id>": {{"action": "..."}}}}, "title": "<only if you have a better one>", "viewer": {{...}}, "running": [...], "learn": [...], "plain": "<line id>"}}
Leave out every key that stays as it is. No sentence over 24 words."""
