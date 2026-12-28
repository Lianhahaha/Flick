"""World stories: one person tells us, fast and plainly, about a place with one impossible rule.

The writer writes what is heard and what is seen, and nothing else: whole thoughts, the way somebody talks, with "//" in them wherever the
picture changes. Code turns that into a screenplay, so the model spends its words on the story. How well it is told is counted here where it can be counted, and heard by a stranger where it cannot.
"""

from __future__ import annotations

import json
import re

from flick import cast, study, voice
from flick.screenplay import CLICHES, EMOTIONS, MOODS, Note, content, sentences, spoken

NAME = "world"
PACE = 4.4       # words a second while somebody is telling: about 250 a minute with the breaths, somebody who cannot wait to tell you, as in the shorts people finish
EASY = 2.75      # and 165 a minute, when the brief asks for a calm teller
SLOW = r"(?:calm(?:ly)?|slow(?:ly|er)?|unhurried|relaxed|gent(?:le|ly)|soft(?:ly)?)"
CALMLY = re.compile(rf"\b{SLOW}\b[^.\n]{{0,16}}\b(?:voice|narrat\w*|pace|telling|teller|storytell\w*)\b|\b(?:tell|told|speaks?|talks?|narrat\w*|read|voice|pace)\b[^.\n]{{0,16}}\b{SLOW}\b|\bbedtime\b", re.I)
BREATH = 0.12    # seconds added between two lines, on top of the pause the teller makes
REST = 0.3       # and before a new part of the story, or after a line that turns it: time to take it in
PARTS = ("rule", "life", "me", "change", "look", "truth", "choice", "after")
CLIMB = ("world", "want", "secret", "try", "low", "turn", "silence", "door")
SHAPES = ("rule", "climb")
NUMBER = re.compile(r"\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|dozen)\b", re.I)
VAGUE = re.compile(r"\b(?:something strange|something was wrong|some kind of|strange things|everything changed|weird stuff|a feeling that|for some reason|mysterious|nothing would ever be|never be the same|secrets?\b.{0,12}\bkept)\b", re.I)
WINKS = re.compile(r"\b(?:literally|basically|let me explain|trust me|you guessed it|believe me|spoiler|crazy, right|turns out)\b", re.I)


CUT = "//"       # in a line: the picture changes here, and the voice goes straight on
# What people say on the way to what they mean. A few of these are a person; none is a summary, and one in every line is an act.
HUMAN = re.compile(r"\b(?:I mean|anyway|well|okay|actually|honestly|to be fair|apparently|obviously|sort of|kind of|you know|I suppose|I guess|I think|I thought|I swear|I don't know|no idea|just|even|look|listen|right\?|not that|mind you|of course|weirdly|probably|or something|the thing is|don't ask|ask anyone|no, wait|wait, no|and I'm like|I'm not (?:kidding|joking|exaggerating|proud|complaining)|which (?:I|is|was|you|she|he|they)|no, \w+|I'd like (?:that|it)|never mind|as it happens|for some reason|ask me|the bit)\b", re.I)
CONTRACTED = re.compile(r"\b\w+['’](?:s|t|re|ve|ll|d|m)\b", re.I)


GIVEN = re.compile(r"(?:^|(?<=[.,:;!?\n\"'“‘]))\s*in (?:this|my|our) (?:world|town|city|village|country|school|street|house|family|kingdom|land|island|place)\b[^.!?\n\"]*", re.I)


def given(brief: str) -> str:
    """The first line of the film, when the owner has already said it: "In this town, nobody may ...". Often it is only the start of one."""
    m = GIVEN.search(brief)
    return " ".join(m[0].split()).strip(" ,;:'’”") if m else ""


def beats(brief: str) -> str:
    """How a film grows out of such a line; after Mr Boozy's `skills/in-this-world`."""
    line = given(brief)
    return f"""
**The first line is given:** {line!r}. The film opens with these words, exactly, then a comma or whatever finishes the sentence, and the shape is "rule". If it stops halfway, finish it: one impossible thing about everybody that we can see.
- The next sentence makes it personal: the rule already has, or is after, somebody I love.
- Then how people live with it, in three examples, the third one funny or mine; and why it is worst for me.
- **Between 55 and 80 % of the film: the rule was never what everybody believed**, and the first line means something else now. The truth is as easy to say as the rule, somebody says it in plain words, and it explains everything that happened before it: go through the moments one by one, and none of them may break the rule. After it comes a choice that costs something, what it won, seen large, and a quiet last line of under 25 words.
""" if line else ""


def speed(options: dict) -> tuple[float, float | None]:
    """Words a second, and seconds for a picture: what the brief asks for, or else what was studied, or else how these films are told."""
    if options.get("calm"):
        return EASY, 2.0
    return study.told_like(options, PACE)


def pitch_task(brief: str) -> str:
    return f"""# First, the idea
The brief: {brief!r}
{beats(brief)}
Do not write the story yet. Think of five stories: two of "shape" "rule" (a place with one impossible rule) and three of "shape" "climb" (somebody underrated, or in far over their head,
who wants one exact thing). The brief wins: whatever it asks for, all five do, and if it clearly wants one shape, all five have it. They have nothing in common with each other or with
the example, and nothing from any film, game, book or channel that exists. Skip the first two that come to mind; everybody had those (no memories being sold, no stolen time, no colours or emotions that are forbidden, no clones,
no masks). A good one makes you ask "but then how do they..." and you want to know. For each one, under 25 words a field. In a climb, "rule" is the first line (how this world works, and at once why I am the wrong person for it),
"cost" is what they lose if they fail, "life" is the three moments of the climb, each a place, a person in the way and what goes wrong there, "loophole" is what we know about the hero or the thing and nobody else does, "change" is the moment they can no longer
hide or wait, "disaster" is the plan falling apart one by one, "truth" is why the one who laughed made it possible, "choice" is the bargain that saves them, "last" is the line that lets something bigger in.
- "shape": "rule" or "climb".
- "rule": the first line of the film, said by somebody who lives there. Under 14 words, main clause first, every word a child knows.
- "cost": what happens if you break it, as a picture: large, physical, dangerous, and it can reach everybody.
- "life": three practical, absurd things that follow from it, each about a different part of life (school, shops, sleep, love, the law, animals, old people).
- "thing": the huge or odd thing we see in the middle of it, how big it is and what it does.
- "teller": name, age, small job, what they are proud of, what they are sore about, what they are wrong about, and the one person or thing they stand to lose.
- "engine": the trouble that goes on making jokes by itself until it is solved, and the two people in it who cannot get away from each other.
- "loophole": something about the rule that everybody knows, said early as a joke, that nobody has ever thought of using. It is a weakness of the teller.
- "change": what happens last night that has never happened before: the rule takes, or is about to take, the one they stand to lose.
- "disaster": the moment it goes wrong for the whole place, because of what the teller did, as a picture with a hundred people in it.
- "truth": what the rule is really for. A stranger could have guessed it from two of the things in "life". Name the two.
- "choice": how the teller uses the loophole on purpose to put it right, step by step, and what it costs them. It could only work in this place.
- "last": the last line, an early joke or the first line turned round.
- "under": the true thing about real people it is about, in five words. It is never said in the film.
- "retell": how a twelve-year-old tells it to a friend, under 20 words, with the reason why it came right in it.
**Simple enough to be told properly.** One rule, one thing wanted, one thing in the way, and one other person who matters. There is time for three moments. If the retelling needs a second reason, an exception to the rule or a machine that has to be
explained, take that out of the idea now; what is left gets the time to be funny and to hurt.
Then choose with a cold eye: the one with the clearest rule, the most to lose, the biggest pictures, an engine that could run for an hour and a truth that hurts a little. If a bored teenager would not say "wait, WHAT?" at the rule, it is not that one. Return JSON: {{"ideas": [...], "best": <0 to 4>, "why": "..."}}"""


def choose(found) -> dict | None:
    ideas = [x for x in (found.get("ideas") if isinstance(found, dict) else None) or [] if isinstance(x, dict)]
    if not ideas:
        return None
    best = found.get("best")
    return min(enumerate(ideas), key=lambda x: (sum(not x[1].get(k) for k in ("rule", "cost", "life", "change", "truth", "last", "loophole")) + (len(str(x[1].get("rule") or "").split()) > 16), x[0] != best))[1]


def pitches(found) -> list[dict]:
    """Every idea that could be told, the writer's favourite first."""
    first = choose(found)
    return [first, *(x for x in found["ideas"] if isinstance(x, dict) and x is not first and x.get("rule"))][:5] if first and first.get("rule") else []


def tell_task(idea, brief: str, words: int) -> str:
    """Before there is a script somebody tells it. A form to fill in makes everybody sum up."""
    talk = "two talks, of six to twelve lines each," if shape_of(idea) == "climb" else "one talk, of six to ten lines,"
    return f"""# Now tell it
{json.dumps(idea, ensure_ascii=False)}

No script yet, and no JSON. You are the teller. It is over, you are sitting in a kitchen, and a friend who has never been to this place has just said "wait, what happened?". Write down what you say, word for word, like a recording that was
typed out: about {round(words * .9)} to {round(words * 1.1)} words, because that is all the time there is. The brief, which wins over everything: {brief!r}
{beats(brief)}
There is far more in the idea than fits. **Choose three moments, four at most, and be in each of them for twenty to forty seconds.** Everything else is half a sentence on the way or it is gone, however good it was. Nobody tells a friend
"plan one, plan two, plan three"; they tell the one that went wrong, from the beginning: what I had in my hand, what I thought would happen, what he said, what I said, what my stomach did. Change the idea where a simpler road leads to the same end.
- One new fact at a time, and a bit of life around it before the next one. A sentence with three facts in it is a summary with commas. If something takes explaining, it is out.
- A stranger still gets everything they need, once, in passing: how it works here and what it does to me, what I want and what happens if I do not get it, and at the end exactly how it came right.
- Where two people have it out, I stop telling and we hear them: {talk} written as NAME: what they say. They want opposite things and neither says so.
- One moment is not funny. I nearly do not tell it.
- It sounds like me and nobody else: what I am proud of, what I am sore about, what I cannot leave alone. I correct myself, I get sidetracked for five words, I play something down.

First name the moments, one line each. Then a line with only ---, and then the telling."""


def draft_task(idea, brief: str, words: int, told: bool = False) -> str:
    climb = shape_of(idea) == "climb"
    parts = CLIMB if climb else PARTS
    talk = """In this climb a third to a half of the lines are said out loud in the scene: at least two exchanges of six to twelve lines where two people want opposite things and the telling stops.
  The teller speaks in the scene too ("who": the teller's own id)."""
    before = "That is the film. Now put it into lines, in those words: what was good because it was said that way stays that way. Mend only what a stranger would trip over, what the pictures say already, and what the points below ask for. Do not add events." if told else json.dumps(idea, ensure_ascii=False)
    return f"""# Now write it
{before}

Write the whole film in the voice and the shape of the guide: about {words} words in {round(words / (13 if climb else 17))} to {round(words / (9 if climb else 12))} lines. There is only room for what matters: take the idea's three or four best
moments and tell each of them properly, as it felt to be there, and leave the rest of the idea out. First hear this person: how they start a sentence, what they cannot stop mentioning, what they play down. Then let them talk to one friend
who has asked "wait, what happened?". A list of short facts is a summary, and a summary is a failed film. The brief again, which wins over everything: {brief!r}
{beats(brief)}
Return only this JSON:
{{"shape": "{'climb' if climb else 'rule'}", "title": "2 to 5 words", "logline": "one sentence", "turn": "what we believed, and what is so instead",
 "post": {{"title": "...", "about": "...", "tags": ["...", "..."]}},
 "characters": {{"<id>": {{"name": "...", "is": "girl|boy|woman|man|creature|thing", "role": "who they are, age, job", "looks": "body, hair, clothes, one colour, one thing nobody else has", "wants": "what they are after, in every scene they are in", "talks": "how their lines sound, and the one thing only they would say", "voice": {{"ref": "<a voice>", "pitch": 0}}, "teller": true}}, ...}},
 "places": {{"<id>": "what it looks like, its colours, its huge or odd thing with size and parts, who is there"}},
 "returns": "the small thing that comes back three times: where it is a passing joke, where it is in the way, where it matters",
 "still": "the one place where it stops being funny, and the thing we see there",
 "lines": [{{"id": "l01", "part": "{'|'.join(parts)}", "text": "... // ... // ...", "emotion": "...", "see": ["...", "...", "..."], "place": "<place id>", "outside": true, "twist": false, "mood": "...", "sfx": "..."}}]{', "next": "what walks in at the last line, and what the next film would be about, one sentence"' if climb else ''}}}
- post: what stands under the film when it is posted. title: the impossible rule as a plain claim, 3 to 7 words, then one emoji; it makes somebody ask how, and gives nothing away. about: two short
  sentences, the second a question people will want to argue about in the comments. tags: 5 to 8 plain words somebody would search for, no names of games, brands or channels.
- characters: the teller first, then everybody named or seen close (three to six people). "is" says what we see and hear: the voice, the looks and every "he" or "she" agree with it. A girl or a woman has a voice marked f, a boy or a man one
  marked m; a child is cast from the voices that are children or teenagers. "looks" says it so that nobody has to guess: the hair (how long, how it is worn), the clothes. Everybody who speaks has their own voice.
- A line is one whole thought, one to four sentences, 8 to 40 words, said in one go. "{CUT}" inside it is where the picture changes while the voice goes on: every 4 to 8 words, each time something new is said, where a person would half pause, never inside a name or between
  "the" and its word. A short line has none. Now and then a line is just three words, because something has to land; two of those in a row are a list.
- "see": one picture for each piece between the "{CUT}", in order: who is there, what they do on these words, and anything the world counts (a price, how many are left). In every place one small joke that no line mentions: a sign, a list, a receipt.
- "who": "<id>" on a line that somebody else, or the teller, says out loud in the scene. Every other line is told by the teller. Never put told words and spoken words in the same line. {talk if climb else 'Once, at the moment that matters most, the telling stops and two people talk to each other for six to ten lines; elsewhere somebody may say a line or two.'}
- A sound a person makes, inside the text where they would make it: [sigh] [chuckle] [laugh] [gasp] [sniff] [groan] [clear throat]. Two to five in the whole film, each where the feeling is too big or too small for a word.
- "twist": true on the four to seven lines that turn the story, never more than 20 seconds (about 75 words) apart. The first comes in the first 15 seconds.
- "emotion" is how the voice says this line, one of: {', '.join(sorted(EMOTIONS))}. The words already sound like it when they are read flat: somebody scared starts again and loses the end of the sentence, somebody
  proud adds a detail nobody asked for, somebody sad talks about a thing. The teller has a stake in this: proud, sore, playful, worried, and hardly ever neutral; really moved, scared or angry in the second half. Change it whenever the thought changes.
- "mood" is the music, one of: {', '.join(sorted(MOODS))}. Give it only on the line where it changes, four to six times in the film. The first half is mischief or wonder.
- "sfx": only where the picture shows the thing that makes the noise, at that moment: a word from the list of effects, on a quarter of the lines or so. Nothing is added by itself, so a door, a splash or
  running feet that matter are named here; a listener who cannot see where a sound comes from takes it for a mistake. "hold": seconds of silence after a line, at most twice, 0.4 to 1.0, where the film needs to stop."""


# ---------------------------------------------------------------- into a screenplay

def recap(play: dict) -> str:
    """What happened last time, for a writer who was not there: who they are, where it is, how it ended and what is still open."""
    people = {k: {x: c[x] for x in ("name", "role", "wants", "talks", "voice", "narrator") if c.get(x)} for k, c in play["characters"].items()}
    lines = told(play)
    text = lambda some: "\n".join(f"{'' if x.get('over') else str(play['characters'][x['speaker']].get('name') or x['speaker']) + ': '}{x['text']}" for x in some)
    return f"""# This is the next part of a story people already follow
Last part: "{play.get('title')}". {play.get('logline') or ''}
Everything that was said in it:
{text(lines)}
{'Still open: ' + play['next'] if play.get('next') else ''}
The people, with their ids and voices: {json.dumps(people, ensure_ascii=False)}
The places, with their ids: {json.dumps(play.get('places') or {}, ensure_ascii=False)}
- Whoever comes back keeps their id, their name, their voice and their way of talking, and so does every place. The same teller tells it. Add one new person or one new place at most.
- What was won, lost, owed or broken stays so. Bring back one joke from last time, meaning something else.
- Somebody who never saw the last part understands this one: the first line says how this world works, the second where we stand now. Then straight into what was left open. It is a story of its own, with its own turn.
- "shape" is "{shape_of(play)}" again."""


def shape_of(found) -> str:
    """A place with a rule, or somebody on their way up. What is not said is a rule: that is what films were before."""
    return found["shape"] if isinstance(found, dict) and found.get("shape") in SHAPES else "rule"


def compile_play(tale: dict, options: dict) -> dict:
    """A tale is a list of thoughts; a screenplay is shots with beats. Every piece of a thought is a shot of its own, and `of` ties them together: they are recorded in one breath."""
    if not isinstance(tale, dict) or not isinstance(tale.get("lines"), list) or not isinstance(tale.get("characters"), dict) or not tale["characters"]:
        return {}
    pace, picture = speed(options)
    chars = {k: dict(c) if isinstance(c, dict) else {"name": k} for k, c in tale["characters"].items()}
    teller = next((k for k, c in chars.items() if c.get("teller") or c.get("narrator")), next(iter(chars)))
    for k, c in chars.items():
        c.pop("teller", None)
        c.pop("narrator", None)
        c["role"] = ", ".join(str(x) for x in (c.get("role"), c.pop("looks", None)) if x)
    chars[teller]["narrator"] = True
    shots, sfx, mood, since, place, outside = [], [], None, 99, None, False
    for i, x in enumerate(y for y in tale["lines"] if isinstance(y, dict) and str(y.get("text") or "").strip()):
        n = i + 1
        want = x.get("mood") if x.get("mood") in MOODS else None
        if want and want != mood and since >= 3:  # music that changes at every sentence is noise
            mood, since = want, 0
        mood, since = mood or "mischief", since + 1
        if x.get("place") and x["place"] != place:
            place, outside = x["place"], bool(x.get("outside"))
        outside = bool(x["outside"]) if "outside" in x else outside
        said, see = pieces(str(x["text"])), x.get("see")
        see = [str(v) for v in see if v] if isinstance(see, list) else [str(see or "")]
        for k, text in enumerate(said):
            tag = f"{n:02d}{'abcdefgh'[k] if k else ''}"
            line = {"id": f"l{tag}", "speaker": x["who"] if x.get("who") in chars else teller, "text": text, "emotion": x["emotion"] if x.get("emotion") in EMOTIONS else "neutral", "after": BREATH if k == len(said) - 1 else 0, "pace": round(pace, 2)}
            if k:
                line["of"] = f"l{n:02d}"
            if x.get("who") not in chars:
                line["over"] = True
            shots.append({"id": f"s{tag}", "place": str(place or "here"), "outside": outside, "part": x.get("part"), "twist": bool(x.get("twist")) and not k, "mood": mood, "action": (see or [""])[min(k, len(see) - 1)] if see else "", "beats": [{"line": line}]})
        hold = x.get("hold")
        if isinstance(hold, (int, float)) and hold > 0:
            shots[-1]["beats"].append({"hold": min(float(hold), 1.2)})
        if x.get("sfx"):
            sfx.append({"at": f"s{n:02d}", "sound": str(x["sfx"])})
    turned = False
    for shot, following in zip(shots, shots[1:]):
        line, turned = shot["beats"][0]["line"], shot["twist"] or (turned and bool(shot["beats"][0]["line"].get("of")))
        if not following["beats"][0]["line"].get("of") and (turned or shot["part"] != following["part"]):
            line["after"] = REST
    if shots:
        shots[-1]["beats"].append({"hold": 0.7})
    return {"title": tale.get("title"), "logline": tale.get("logline"), **({"post": post} if (post := posting(tale.get("post"))) else {}), "turn": tale.get("turn"), "shape": shape_of(tale), **({"next": " ".join(tale["next"].split())[:300]} if isinstance(tale.get("next"), str) and tale["next"].strip() else {}), "format": NAME, "aspect": options.get("aspect", "9:16"), "look": options.get("look"), "fps": 30, **({"picture": picture} if picture else {}),
            "places": tale.get("places") if isinstance(tale.get("places"), dict) else {}, "characters": chars, "shots": shots, "sfx": sfx[:24]}


def posting(raw) -> dict:
    """The words that go under a film, cleaned: they end up in a page and on other people's sites."""
    if not isinstance(raw, dict):
        return {}
    line = lambda v, most: " ".join(str(v or "").split())[:most] if isinstance(v, str) else ""
    tags = [t for t in (re.sub(r"[^\w]", "", str(x)) for x in raw.get("tags") or [] if isinstance(x, str)) if t] if isinstance(raw.get("tags"), list) else []
    out = {"title": line(raw.get("title"), 90), "about": line(raw.get("about"), 500), "tags": [t[:40] for t in dict.fromkeys(tags)][:8]}
    return {k: v for k, v in out.items() if v}


def told(play: dict) -> list[dict]:
    return [b["line"] for s in play["shots"] for b in s["beats"] if "line" in b]


def pieces(text: str) -> list[str]:
    """A thought cut where its pictures change. A piece without two words in it belongs to its neighbour."""
    out: list[str] = []
    for part in (" ".join(x.strip().strip("|").split()) for x in text.split(CUT)):
        if out and (len(spoken(out[-1]).split()) < 2 or len(spoken(part).split()) < 2):
            out[-1] = f"{out[-1]} {part}".strip()
        elif part:
            out.append(part)
    return out[:7] + ([] if len(out) < 8 else [" ".join(out[7:])])


def spread(text: str, count: int) -> list[str]:
    """New words for a thought that already has its pictures: as many pieces as there were, cut at a pause if there is one near."""
    parts = pieces(text)
    if len(parts) == count:
        return parts
    words, out = " ".join(parts).split(), []
    for n in range(count, 1, -1):
        want = len(words) / n
        at = min(range(1, len(words) - n + 2), key=lambda i: abs(i - want) - (2.5 if words[i - 1][-1] in ",;:.!?" else 0)) if len(words) > n else 1
        out.append(" ".join(words[:at]))
        words = words[at:]
    return [x for x in [*out, " ".join(words)] if x] if len(" ".join(parts).split()) >= count * 2 else []


def thoughts(play: dict, mark: str = " ") -> list[dict]:
    """The lines as they are said, with the pieces of each put together again; `ids` are the lines it is made of."""
    out: list[dict] = []
    for x in told(play):
        if x.get("of") and out and out[-1]["id"] == x["of"]:
            out[-1] = {**out[-1], "text": out[-1]["text"] + mark + x["text"], "ids": [*out[-1]["ids"], x["id"]]}
        else:
            out.append({**x, "ids": [x["id"]]})
    return out


def longest(said: list[dict]) -> int:
    """The most lines in a row that people say to each other without the teller coming in, with at least two of them talking."""
    best, run = 0, []
    for x in [*said, {"over": True}]:
        if x.get("over"):
            best, run = max(best, len(run) if len(set(run)) > 1 else 0), []
        else:
            run.append(x["speaker"])
    return best


# ---------------------------------------------------------------- what can be counted

# Innocent words that speech recognisers turn into something else.
MISHEARD = re.compile(r"\b(?:snigger\w*|niggl\w*|niggard\w*|chink\w*|rapeseed|cockerel|titter\w*)\b", re.I)


def lint(play: dict) -> list[Note]:
    out: list[Note] = []

    def warn(where, msg):
        out.append(Note("warn", where, msg))

    said = thoughts(play)
    if not said:
        return out
    texts = {x["id"]: spoken(x["text"]) for x in said}
    size = {k: len(t.split()) for k, t in texts.items()}
    words = sum(size.values())
    aim = play.get("aim")
    if aim and words > aim * 1.15:
        warn("length", f"{words} words for a film of about {aim}; take out a whole moment or a whole exchange, and never the words that make it sound like somebody")
    if aim and words < aim * .8:
        warn("detail", f"{words} words for a film of about {aim}; there is room for {aim - words} more. No new events: take the moment that matters and stay in it, what was said, what it looked like, what you thought")
    first, climb = said[0], play.get("shape") == "climb"
    part = {b["line"]["id"]: s.get("part") for s in play["shots"] for b in s["beats"] if "line" in b}
    plain = lambda t: " ".join(re.findall(r"[\w']+", t.lower().replace("’", "'")))
    start = len(spoken(told(play)[0]["text"]).split())
    if start > (22 if climb else 18):
        warn(first["id"], f"the first picture takes {start} words; what is odd about this place is said in {20 if climb else 16} or fewer, and then a \"{CUT}\"")
    if "?" in texts[first["id"]] or re.match(r"(?:hi|hello|hey|welcome|so|imagine)\b", texts[first["id"]], re.I):
        warn(first["id"], "opens with a question or a greeting; the first words are the rule")
    if (line := play.get("given")) and plain(line) not in plain(texts[first["id"]])[:len(plain(line)) + 12]:
        warn(first["id"], f"the film has to open with the line that was given: {line!r}")
    if line and (known := next((sum(list(size.values())[:i]) / words for i, x in enumerate(said) if part.get(x["id"]) == "truth"), None)) is not None and not .5 <= known <= .85:
        warn("twist", f"we learn what the rule really is after {known:.0%} of the film; between 55 and 80 % it is a surprise and there is still time for what it costs")
    out += lint_voice(play, said, texts, size)
    for k, t in texts.items():
        if m := MISHEARD.search(t):
            warn(k, f"'{m[0]}' is written down as a slur or a crude word by automatic captions, and films get flagged for it; use another word")
        if size[k] > 48:
            warn(k, f"{size[k]} words in one breath; make it two lines")
        for phrase in CLICHES:
            if phrase in t.lower() and phrase != "imagine ":
                warn(k, f"stock phrase '{phrase}'; say what happens instead")
        for m in (VAGUE.search(t), WINKS.search(t)):
            if m and m[0].lower() != "turns out":
                warn(k, f"'{m[0]}' says nothing; name the exact thing")
    if sum("turns out" in t.lower() for t in texts.values()) > 1:
        warn("voice", "'turns out' more than once")
    for x in told(play):
        if (n := len(spoken(x["text"]).split())) > 12:
            warn(x["id"], f"{n} words over one picture; put a \"{CUT}\" where the next thing is seen, and say in \"see\" what that is")
    starts = [t.split()[0].lower().strip(",.'\"") for t in texts.values()]
    for i in range(len(starts) - 2):
        if starts[i] == starts[i + 1] == starts[i + 2]:
            warn(said[i + 2]["id"], f"three lines in a row start with '{starts[i]}'")
            break
    often = max(set(starts) - {"i", "the", "my"}, key=starts.count, default=None)
    if often and starts.count(often) > max(4, len(starts) // 10):
        warn("rhythm", f"{starts.count(often)} lines start with '{often}'; begin some of them with the person or the thing")
    chars = play["characters"]
    teller = next((k for k, c in chars.items() if c.get("narrator")), None)
    name = str(chars.get(teller, {}).get("name") or teller).split()[0].lower()
    at = next((i for i, x in enumerate(said) if name in texts[x["id"]].lower() and re.search(r"\b(?:my name|i'm|i am|call me|calls me)\b", texts[x["id"]], re.I)), None)
    if not climb and (at is None or at > len(said) * .5):
        warn("teller", f"we never learn who is telling this; about a third of the way in: \"My name is {name.title()}...\", with an age and a job")
    aloud = [x for x in said if not x.get("over")]
    share = sum(size[x["id"]] for x in aloud) / max(1, words)
    if len(aloud) < 2:
        warn("aloud", "nobody in the story says anything out loud; stop telling at the moment that matters most, and let two people have it out for six to ten lines")
    elif climb and share < .18:
        warn("aloud", f"only {share:.0%} of the words are said by people in the scene; a climb is a third to a half talk. Play the arguments and the bargains instead of telling about them")
    elif longest(said) < 4:
        warn("aloud", f"nobody has a real exchange; {'twice' if climb else 'once'} in the film, six to ten lines go back and forth without the teller, each an answer to the one before")
    elif share > (.62 if climb else .45):
        warn("aloud", f"{share:.0%} of the words are dialogue; the teller carries it, and the talks are where it matters")
    for x in aloud:
        if size[x["id"]] > 26:
            warn(x["id"], f"{size[x['id']]} words without being interrupted; the other one cuts in")
    if sum(bool(NUMBER.search(t)) for t in texts.values()) < max(3, words // 90):
        warn("exact", "hardly any numbers; how many, how old, how long, how much, and never round")
    named = [c for k, c in chars.items() if k != teller and str(c.get("name") or "").split() and any(re.search(rf"\b{re.escape(str(c['name']).split()[-1])}\b", t, re.I) for t in texts.values())]
    if len(named) < (1 if climb else 2):
        warn("people", "nobody in this place has a name; give two or three of them a name, a job and one absurd line")
    last, early = texts[said[-1]["id"]], " ".join(texts[x["id"]] for x in said[:max(4, len(said) * 2 // 5)])
    if not play.get("next") and not content(last) & content(early):
        warn(said[-1]["id"], "the last line brings nothing back; end on the first line or an early joke, meaning something else now")
    telling = [texts[x["id"]] for x in said if x.get("over")]
    joined = sum(bool(re.search(r"\b(?:because|so|but|until|when|if|then|which|after|before|while|except|the moment|meanwhile|now)\b", t, re.I)) for t in telling)
    if joined < len(telling) * .5:
        warn("clarity", f"only {joined} of {len(telling)} told lines are joined to another by because, so, but, until, when or if; a listener hears a list, not a story")
    flat = [x["id"] for x in said if x["emotion"] in ("neutral", "deadpan")]
    if len(flat) > len(said) * .3:
        warn("performance", f"{len(flat)} of {len(said)} lines are neutral or deadpan ({', '.join(flat[:6])}); a voice with no feeling in it is a machine reading. What does this person feel as they say it?")
    if len({x["emotion"] for x in said}) < 7:
        warn("performance", f"only {len({x['emotion'] for x in said})} emotions in {len(said)} lines; the voice should change with every thought, seven or more")
    for a, b, c, d in zip(said, said[1:], said[2:], said[3:]):
        if a["emotion"] == b["emotion"] == c["emotion"] == d["emotion"]:
            warn("performance", f"four lines in a row are '{a['emotion']}' ({a['id']} to {d['id']})")
            break
    # A turn often enough that nobody has time to leave.
    count, last, wait, turns = 0, 0, [], 0
    for s in play["shots"]:
        k = next((b["line"]["id"] for b in s["beats"] if "line" in b and not b["line"].get("of")), None)
        if s.get("twist"):
            wait, last, turns = [*wait, (count - last, k)], count, turns + 1
        count += size.get(k, 0)
    wait.append((count - last, said[-1]["id"]))
    if not turns:
        warn("turns", "no line turns the story; mark four to seven with \"twist\": true, and if there are none, that is what is wrong with it")
    elif max(wait)[0] > 95:
        warn("turns", f"{max(wait)[0] / (told(play)[0].get('pace') or PACE):.0f} seconds without a turn before {max(wait)[1]}; something we believed stops being true at least every 20 seconds")
    blind = [s["id"] for s in play["shots"] if len(s.get("action", "").split()) < 5]
    if blind:
        warn("pictures", f"{len(blind)} lines have no picture ({', '.join(blind[:4])}); say in 'see' who is there and what happens")
    if len({s["place"] for s in play["shots"]}) < 2:
        warn("places", "it all happens in one place; go somewhere else at least once")
    out += cast.agree(chars, {x["speaker"] for x in said})
    voices: dict = {}
    for who in {x["speaker"] for x in said}:
        v = chars[who].get("voice") or {}
        key = (v.get("ref"), round(voice.tuning(v) / 2))   # a person's voice is not tuned a little up or down to make another person
        if key in voices and key[0]:
            warn(f"characters.{who}", f"sounds the same as {voices[key]}; cast another voice")
        voices[key] = who
    return out


def lint_voice(play: dict, said: list[dict], texts: dict, size: dict) -> list[Note]:
    """Is this somebody talking, or a summary with full stops? Counted over what the teller tells; people in a scene may be as short as they like."""
    out: list[Note] = []
    telling = [x for x in said if x.get("over")]
    if len(telling) < 4:
        return out
    long = [len(s.split()) for x in telling for s in sentences(texts[x["id"]])]
    words = sum(size[x["id"]] for x in telling)
    mean, stubs = sum(long) / max(1, len(long)), sum(n <= 6 for n in long) / max(1, len(long))
    if mean < 9.5 or stubs > .4:
        out.append(Note("warn", "summary", f"the telling is a list of facts: {mean:.1f} words a sentence, {stubs:.0%} of them six words or fewer. Nobody talks like that. Tell fewer things, and tell each one the way it is told to a friend: "
                        "\"so I did this, because of that, and you know what he said?\", 10 to 25 words, and only then a short one"))
    clipped = [x["id"] for x in telling if size[x["id"]] <= 5]
    for a, b in zip(telling, telling[1:]):
        if a["id"] in clipped and b["id"] in clipped:
            out.append(Note("warn", b["id"], "two tiny told lines in a row; make one thought of them, or let only the second one be short"))
            break
    everything = " ".join(texts.values())
    if len(CONTRACTED.findall(everything)) < sum(size.values()) / 28:
        out.append(Note("warn", "voice", "it is written, not said: people say didn't, I'd, it's, he'd, that's"))
    human = [x["id"] for x in telling if HUMAN.search(texts[x["id"]])]
    if len(human) < words / 80:
        out.append(Note("warn", "voice", "nothing in it is only this person's: let them correct themselves, get sidetracked for five words, admit something, play something down (\"which, to be fair\", \"I mean\", \"no, wait\")"))
    sounds = sum(x["text"].count("[") for x in said)
    if sounds > max(3, sum(size.values()) // 55):
        out.append(Note("warn", "voice", f"{sounds} sighs, laughs and gasps; keep the two to five that say more than a word would"))
    return out


# ---------------------------------------------------------------- what a stranger hears

def aloud(play: dict) -> str:
    return "\n".join(f"{x['id']}{'' if x.get('over') else ' ' + str(play['characters'][x['speaker']].get('name')) + ', out loud'}: {x['text']}" for x in thoughts(play))


def marked(play: dict) -> str:
    """The same for whoever writes on it: with the feeling, and with the cuts in the words."""
    return "\n".join(f"{x['id']}{'' if x.get('over') else ' ' + str(play['characters'][x['speaker']].get('name')) + ', out loud'} ({x.get('emotion')}): {x['text']}" for x in thoughts(play, f" {CUT} "))


def read_task(play: dict, brief: str) -> str:
    return f"""You are scrolling. A short film starts, and somebody tells you this, quickly, one time:

{aloud(play)}

You are fifteen, you have seen everything, and you are not polite. The film was ordered with: {brief!r}. Answer from what is there. Return JSON:
{{"rule": "the rule of this place in your own words, or null if you are not sure", "story": "what happened and why, as you would tell a friend, in two sentences", "guess": "<line id where you already knew how it ends, or null>",
"left": "<line id where you would have scrolled on, or null>", "laughed": ["<line ids>"], "lost": [{{"line": "<line id>", "ask": "what you did not get, as a question"}}], "flat": [{{"line": "<line id>", "why": "sounds written or summed up and not said, repeats, explains the joke, does not follow from the rule, or anybody could have said it"}}],
"felt": "<the line where you felt something, or null>", "missing": "the one thing you wanted to see or know and never got"}}
Hold every event against the rule as it was first said: where the world does the opposite, or something works that should not, that goes first in "lost". So does the last third, if nobody ever says in plain words why the rule was really there.
At most six in "lost" and "flat" together, the worst first."""


def mend_task(play: dict, heard: dict, faults: list[str]) -> str:
    said = ""
    if isinstance(heard, dict) and heard:
        row = lambda k, a, b: "\n".join(f"- {x.get(a)}: {x.get(b)}" for x in heard.get(k) or [] if isinstance(x, dict))
        said = f"""A fifteen-year-old who had never heard it listened once.
The rule, they say, is: {heard.get('rule') or '(they could not say)'}
The story, they say, is: {heard.get('story') or '(they could not say)'}
{'They guessed the end at ' + str(heard['guess']) + '.' if heard.get('guess') else 'They did not guess the end.'} {'They would have left at ' + str(heard['left']) + '.' if heard.get('left') else 'They stayed.'}
They laughed at: {', '.join(map(str, heard.get('laughed') or [])) or 'nothing'}. They felt something at: {heard.get('felt') or 'nothing'}. They missed: {heard.get('missing')}
They did not understand:
{row('lost', 'line', 'ask') or '- (nothing)'}
Flat:
{row('flat', 'line', 'why') or '- (nothing)'}
"""
    counted = "Counted:\n" + "\n".join(f"- {x}" for x in faults) + "\n" if faults else ""
    return f"""{said}{counted}
If they could not say the rule or the story, that comes first: say it straighter and earlier. Where they were lost, put in the missing fact, in passing, the way one says it. Where it is flat, do not polish the words:
find a stranger, more exact fact, or say what it was like to be there. If it is a summary, drop an event and give its words to the one before. If the end was guessed, plant less or turn it once more. Leave alone what they laughed at or felt. The reader wrote no lines for you; do not quote them.
Return the whole film again as the same JSON, with every line, changed or not."""


# ---------------------------------------------------------------- the dull lines

def liven_task(play: dict, guide_text: str) -> str:
    """Somebody else's eyes on every line: which of them could anybody have said, and what would this person say instead?"""
    who = "\n".join(f"- {c.get('name') or k}{' (tells it)' if c.get('narrator') else ''}: {c.get('role')}. Wants: {c.get('wants') or '?'}. Talks: {c.get('talks') or '?'}" for k, c in play["characters"].items())
    n = len(thoughts(play))
    return f"""{guide_text}

# Your job
You are brought in the night before filming, when a script is clear and in order and still a little dull. You did not write it. The people:
{who}

The script (a line without a name is told by the teller; "{CUT}" is where the picture changes while the voice goes on, and stays where it is unless the words move):
{marked(play)}

First read it from the top as if this person sat across from you. Where do they stop talking and start reading out? Then go through it line by line. A line is dull when it only reports, when it is clipped like a headline, when somebody else in the film could have said it, when it says a feeling out loud, when it explains a joke, when its best word is in the middle,
or when the answer in a talk is the one we expected. Take the {max(6, n // 4)} to {max(9, n * 2 // 5)} dullest. For each, write three tries that are not alike: one with what the teller makes of the fact (proud, sore, wrong,
lying a little), one with a stranger and more exact thing, one that comes from the side. Then choose, or keep the old one if it was better after all. Leave the rest alone.
- The story stays: the same facts in the same order, everything a later line needs is still said, and nobody new. A stranger still follows it on one hearing, so a line that explains the rule, the want or
  the plan stays as clear as it was. No line gets more than ten words longer, and none gets shorter just to sound clever. Lines that follow each other still follow each other.
- Look at the talks as a whole: if two people simply agree or inform each other, turn the lines so that both want something and neither gets it yet.
- If nothing small comes back three times, make something that is already there come back. If there is no place where it stops being funny, make one, out of a thing that is already there.
Return JSON: {{"lines": {{"<line id>": {{"dull": "why, in a few words", "tries": ["...", "...", "..."], "text": "the one you chose, with as many {CUT} as before", "emotion": "one of: {', '.join(sorted(EMOTIONS))}", "see": "only if the first picture of the line has to change"}}}}}}"""


def taste_task(play: dict, pairs: dict) -> str:
    """Old and new next to each other, in no order that gives away which is which."""
    rows = "\n".join(f"{k}\n  A: {a}\n  B: {b}" for k, (a, b) in pairs.items())
    return f"""A short film. This is what is said in it, in order, and for some lines there are two versions:

{aloud(play)}

{rows}

You are choosing for people who scroll past most things. For each of these lines: which version would make you look up, smile, or feel something, and still be understood on one hearing after the line before it?
Longer is not better, and clever is not better than true. Return JSON: {{"<line id>": "A" or "B", ...}}, every line id above."""


def liven(play: dict, notes, reader=None) -> tuple[dict, int, int]:
    """The play with its dull lines said better: (play, how many were taken, how many were offered). What is spoken by whom never changes."""
    offered = notes.get("lines") if isinstance(notes, dict) and isinstance(notes.get("lines"), dict) else {}
    old, said = {x["id"]: x for x in thoughts(play)}, lambda text: " ".join(pieces(text))
    new = {k: {**v, "parts": parts} for k, v in offered.items() if k in old and isinstance(v, dict) and isinstance(v.get("text"), str) and said(v["text"]) and said(v["text"]) != old[k]["text"]
           and len(v["text"].split()) <= len(old[k]["text"].split()) + 12 and (parts := spread(v["text"], len(old[k]["ids"])))}
    if new and reader:
        letter = {k: "BA"[i % 2] for i, k in enumerate(new)}  # the new one is A as often as it is B
        pairs = {k: (said(v["text"]), old[k]["text"])[::1 if letter[k] == "A" else -1] for k, v in new.items()}
        liked = reader(taste_task(play, pairs))
        new = {k: v for k, v in new.items() if isinstance(liked, dict) and str(liked.get(k)).strip().upper()[:1] == letter[k]}
    out = {**play, "shots": [dict(s) for s in play["shots"]]}
    for s in out["shots"]:
        beats = []
        for b in s["beats"]:
            v = new.get(b["line"].get("of") or b["line"]["id"]) if "line" in b else None
            if v:
                at = old[b["line"].get("of") or b["line"]["id"]]["ids"].index(b["line"]["id"])
                b = {**b, "line": {**b["line"], "text": v["parts"][at], **({"emotion": v["emotion"]} if v.get("emotion") in EMOTIONS else {})}}
                if not at and isinstance(v.get("see"), str) and len(v["see"].split()) > 4:
                    s["action"] = v["see"].strip()
            beats.append(b)
        s["beats"] = beats
    return out, len(new), len(offered)


def write(s, answer, guide_text: str, rules: str, brief: str, options: dict, log, stage, reader=None, check=None, doctor=None) -> dict:
    """Idea, draft, a cold read and one mending, of which the better is kept. Then the doctor, who has not seen it before, goes for the dull lines."""
    aim = round(options["seconds"] * speed(options)[0] * .97)

    def built(raw):
        play = compile_play(raw, options)
        return {**play, "aim": aim, **({"given": line} if (line := given(brief)) else {})} if play else {}

    def broken(play):
        return ["it is not the JSON asked for: title, characters, places, lines"] if not play else [str(n) for n in [*check(play), *cast.unsaid(play["characters"])] if n.level == "error"]

    def first():
        idea = options.get("idea")  # somebody has already heard the pitches and chosen
        if idea:
            s.send(f"{guide_text}\n\n{rules}\n\nRead this and keep it in mind. Reply with: ready.")
        else:
            idea = choose(answer(s, f"{guide_text}\n\n{rules}\n\n{pitch_task(brief)}"))
        if idea:
            log(f"  the idea: {idea.get('rule')} ({idea.get('retell')})")
        heard = str(s.send(tell_task(idea, brief, aim)) or "")
        log(f"  told once, freely: {len(heard.partition('---')[2].split()) or len(heard.split())} words")
        play = built(answer(s, draft_task(idea, brief, aim, told=len(heard.split()) > aim / 3)))
        if play and not broken(play) and (long := sum(len(spoken(x["text"]).split()) for x in told(play))) > aim * 1.25:
            log(f"  {long} words for {aim}; the writer takes something out")
            shorter = built(answer(s, f"That is {long} words, and there is time for {aim}. Take out {long - aim} words: a whole moment, a whole exchange, or what we would not miss. Do not squeeze the sentences that stay; how they are said is the film. Return the complete JSON again."))
            play = play if broken(shorter) else shorter
        for _ in range(2):
            wrong = broken(play)
            if not wrong:
                break
            log(f"  {len(wrong)} mistakes in the script; sending it back")
            play = built(answer(s, "Fix these and return the complete JSON again:\n" + "\n".join(wrong)))
        return play

    play = stage("write", first)
    if broken(play):
        return play

    def table():
        heard = reader(read_task(play, brief)) if reader else {}
        heard = heard if isinstance(heard, dict) else {}
        faults = [str(n) for n in lint(play)]
        if heard:
            log(f"  told to a stranger: {len(heard.get('laughed') or [])} laughs, lost {len(heard.get('lost') or [])} times, {len(heard.get('flat') or [])} flat lines" + (f", left at {heard['left']}" if heard.get("left") else ", stayed to the end"))
        if not faults and not (heard.get("lost") or heard.get("flat") or heard.get("left")):
            return play
        new = built(answer(s, mend_task(play, heard, faults)))
        words = lambda p: sum(len(spoken(x["text"]).split()) for x in told(p))
        if broken(new) or len(lint(new)) > len(faults) + 2 or words(new) > max(aim * 1.2, words(play)):
            log("  the second draft is no better; keeping the first")
            return play
        log(f"  second draft: {len(faults)} things counted before, {len(lint(new))} now")
        return new

    def edited():
        play = table()
        if not doctor:
            return play
        try:
            new, taken, offered = liven(play, doctor(play), reader)
        except (ValueError, KeyError, TypeError) as e:  # a clear script is not lost because somebody mumbled
            log(f"  nobody looked for dull lines this time ({str(e)[:80]})")
            return play
        if wrong := broken(new) or [str(n) for n in lint(new)][:3] * (len(lint(new)) > len(lint(play)) + 2):
            log(f"  the livelier lines broke something ({'; '.join(wrong)[:200]}); keeping the script as it was")
            return play
        log(f"  {taken} of {offered} dull lines said better" + (", each chosen without knowing which was new" if reader else ""))
        return new
    return stage("edit", edited) if reader else edited()
