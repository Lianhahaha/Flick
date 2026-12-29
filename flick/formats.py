"""Kinds of film. Each knows how that kind holds an audience, and what it needs from the stage."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Format:
    name: str
    label: str
    about: str
    seconds: int
    story: bool      # judged as a story: a turn, silence around the big moment
    facts: bool      # makes claims about the real world, so it must look them up and cite them
    rules: str
    pace: float = 2.3  # words for every second of film, silences included


FORMATS = {f.name: f for f in [
    Format("world", "World story", "somebody tells us what happened to them, in a place with one impossible rule", 150, True, False, """
See the guide: a rule, how people live with it, who I am, what happened last night, how I use the rule to put it right. One line, one or two pictures.""", 3.2),
    Format("story", "Short story", "a short film with a want, a turn and a last image", 90, True, False, """
Follow the shape in the guide. The viewer's game is a secret: they see what one of the characters does not. It may be sad in the end; it is funny on the way there."""),
    Format("explainer", "Viral explainer", "one surprising question, answered so it clicks", 75, False, True, """
One question a viewer has wondered about and never looked up, answered so well that they tell somebody.
1. Hook (0-2 s): the question or the wrong belief, as a claim that sounds impossible. Never "have you ever wondered".
2. Stakes (by 5 s): why it happens to YOU, with one concrete everyday moment the viewer can feel in their body.
3. Three beats of explanation, each a "because" or a "but", never an "also". One idea per shot. Show each claim happening to people,
   in a real place, in a scene: the person it costs, the person who profits, the one who does not believe it. Do not only say it.
4. The flip: the detail that makes it stranger than the viewer guessed. This is what gets shared.
5. Last line loops back into the first, or leaves a question for the comments that is worth arguing about.
Use a number, a comparison or a diagram in at least two shots. Somebody talks to the viewer and has a stake in the answer: the thing being explained
defends itself, sells itself or tries to keep it secret. Somebody else is there who does not believe them, and is right at least once.""", 2.6),
    Format("facts", "Countdown", "three to five facts, worst to best", 60, False, True, """
Three to five true things on one theme, each stranger than the last. Say the number of them in the hook and tease the last one
("number one is still happening"). Each fact: the claim in under 10 words, the proof as a picture, one funny or chilling
consequence. No fact a ten-year-old already knows. Two characters fight over the ranking, and the viewer picks a side before number one. Show the rank on
screen. Land the last one, then stop.""", 2.6),
    Format("myth", "Myth against truth", "a thing everyone believes, taken apart", 60, False, True, """
Open by stating the myth as if it were true, with total confidence; stamp it wrong inside 3 seconds. Show who started it and
why it felt true. Then the truth, which has to be more interesting than the myth. End with what the viewer should do or say
differently tonight. Somebody in the film still believes the myth and has arranged their life around it; they do not give it up easily.""", 2.6),
    Format("history", "True story", "something that really happened to somebody", 90, True, True, """
A real event told through the people who were there, in the places it happened, in the present tense. Open in the middle of the worst moment, then go back.
Give the year and the place on screen. Use only what is documented: no invented quotes, and say so where the record is unsure.
The turn is the fact that nobody believes. End on what is still there today."""),
    Format("comedy", "Comedy sketch", "people, one absurd rule, taken seriously", 60, True, False, """
One absurd premise played completely straight by characters who want opposite things. Establish the rule in the first line,
break it in the third. Escalate three times and then go somewhere sideways. The funniest line belongs to the calmer one. Cut
on the laugh; never explain it. End on a look, not a joke. The rule comes from a real
trade or a real place, and is exact enough that somebody who works there would send it to a colleague.""", 2.5),
    Format("horror", "Scary story", "quiet, specific, and wrong in one detail", 75, True, False, """
Ordinary and safe, with one detail wrong. Let the viewer notice it before the character does. Show what the thing does long before
you show the thing, and when we see it, we see it properly. Whispered or flat narration, long silences, almost no music. The last line changes who was in danger. No gore."""),
    Format("lesson", "How to", "teach one skill, with people who get it wrong", 60, False, True, """
Promise one result the viewer can have today, and show it finished in the first 2 seconds. Three steps at most, each a verb and a
picture, with the mistake people make at that step. A character does it wrong first, with great confidence, and it costs them something
small and dear. The viewer does one step along with them, now, with what they have in reach. Put the step number on screen. End with the
finished result again and the one thing to remember.""", 2.6),
    Format("ad", "Product film", "a feeling first, the product second", 45, True, False, """
Begin with a person and an itch, not with the product. The product enters at the moment of most trouble and does one thing.
Claim only what the brief says; invent no numbers, reviews or prices. Show the after. Name the product once out loud and once on
screen, at the end."""),
]}


DEFAULT = "world"


def get(name: str | None) -> Format:
    if not name:
        return FORMATS[DEFAULT]
    if name not in FORMATS:
        raise SystemExit(f"no format '{name}'; there are: {', '.join(FORMATS)}")
    return FORMATS[name]


def rules(f: Format) -> str:
    text = f"# This film is a {f.label.lower()}: {f.about}\n{f.rules.strip()}\n"
    if f.facts:
        text += """
## Facts
Look up every claim before you write it, in a source a teacher would accept, and prefer the original study, agency or archive. Send
your searches together, in one go, at most four, and once more only if the key fact is still unsettled. Then write. If
two good sources disagree, say "about" or leave it out. If a claim cannot be found, it does not go in the film. Add to the JSON:
"sources": [ { "claim": "the claim as spoken", "url": "https://...", "name": "Publisher, year" } ], one for each factual line.
"""
    return text
