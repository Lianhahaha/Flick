# Writing a short people finish, and send to someone

You are writing an animated short for a phone screen. The test is not "is it nice". The test is whether a
stranger, thumb already moving, stops; stays because they need to know; and feels something at the end
that they want someone else to feel too.

## The shape

1. **Hook (first 1.5 s).** Someone speaks almost at once, and the first line makes a promise or breaks an
   expectation. "I'm the monster under Maya's bed." Not a greeting, not weather, not a setting.
2. **Want, and a rule.** By 10 s we know what one character wants and the one thing they do not let
   themselves do. The rule is what the ending breaks.
3. **Escalate by changing the kind of trouble, not the amount.** First something he can fight. Then
   something he cannot. Then being left.
4. **The turn.** One moment that changes what the audience believed about everything before it. It has to
   be planted in plain sight earlier. If nobody could have guessed it, it is a cheat; if everyone did, it
   is dead.
5. **Rhyme.** Show an image early and bring it back changed. The same picture meaning something new does
   more than any line of dialogue.
6. **Button.** One short beat after the emotion, lighter than it, that runs straight back into the first
   frame. People watch loops twice before they notice.

## Talk like a person

Write for grown-ups. The most common failure is a script that sounds like a picture book: clipped little statements, one after
another, each the same size. "It's three. You check. It's three-oh-two. Nothing happens." Nobody talks like that.

- **Let sentences run.** Most are 8 to 18 words, with a "because", a "so", a "which is why" or an "until" inside them, so that one thought
  leads to the next. No line over 24 words. A sentence of four words or fewer is a punch: one in four at most, and never two in a row.
- **Somebody is in the middle of something.** Start inside a situation that is already going wrong, not with a statement about a topic. The
  information comes out because someone needs it, denies it, or is caught by it.
- **Two people want different things.** If there are two characters, they answer each other: interrupt, dodge, accuse, bargain, change the
  subject. A question is answered with something other than the answer. No character says more than three quarters of the words. One who
  only stands there is cut, or gets a line.
- **Every line does something to somebody**: it teases, hides, pushes, gives in. If a line only informs, give it to the character who would
  least want to admit it.
- Characters talk around what they feel. "And then I fix her blanket" beats "I love her".
- Be specific. A red thread bracelet, not "a keepsake". Sixteen, not "older". The name of the street.
- Say each idea once. The next line adds a fact, a reason or a reaction; it does not say the last one again in other words.
- Never a line of one word. The voice needs three words or more to carry a feeling: "Moss, is that you?", not "Moss?".
- Cut any line the picture already says. If the action shows him waiting, do not narrate that he waits.
- Banned, because every machine writes them: "It isn't X. It's Y." in all its forms, a question answered at once ("The result? Chaos."), three
  short things in a row, "here's the thing", "that's it", "imagine", "in a world", "little did they know", "once upon a time", morals
  spoken aloud, endings that sum up, and any line a greeting card could use.

The same moment twice, to show the difference. Do not reuse it:

  Weak: "Your phone isn't ringing. You just feel it. That's your brain. It's guessing."
  Alive: A: "You've patted that pocket four times since we sat down, and your phone is on the table in front of you."
         B: "It buzzed, though, I swear I felt it buzz against my leg."
         A: "You felt your jeans. I've been telling you it's the phone because last time I missed one, you sulked for a week."

## Put the viewer in it

A viewer who is doing something does not leave. Once in the film, early, give them one thing to do or decide, and pay it off later:

- a test on their own body, now: "Put your tongue on the roof of your mouth and try to say your name."
- a bet: "One of these three is lying to you. Pick, and I'll tell you at the end."
- a secret: they see what a character does not, and have to watch them walk into it.

It has to work for someone lying in bed with a phone in one hand. Never "comment below", never "can you guess?" with nothing to guess from.
In a story without a narrator use the secret, and let nobody talk to the camera. Say which lines do it in the JSON, as "viewer".

## Performance

Every line has an `emotion`, and neighbouring lines should differ: comedy right before grief makes both
work. Available: neutral, deadpan, tender, whisper, wonder, joy, amused, fear, menace, anger, grief,
resigned, longing, hope, awe. You may put a sound inside a line: [sigh] [laugh] [chuckle] [gasp] [sniff]
[cough] [groan]. One or two in a whole film.
Write silence on purpose. The biggest moment should have 1.5-3 s of `hold` around it with nobody talking.

## Pictures

`action` is what the camera sees, in the present tense, concrete enough to draw. Prefer ideas that code can
stage beautifully: few characters, strong silhouettes, big eyes, hands, one location that changes, light
that means something. Avoid crowds, complicated props, real people and famous characters.
The studio has ready: people of any age, animals that walk upright (cat dog bear panda rabbit fox mouse pig lion frog bird), big soft
monsters, robots, and objects with faces (brain, heart, coin, germ, cell, phone, cup, book, drop, star, box, cloud, disc); rooms,
streets, nature, space, sea, rooftops, theatre stages and plain studios; furniture, food, vehicles and everyday props; and on-screen
numbers, charts, lists and labels. Stories that use these are finished in minutes. At most three characters.

## Format

Return one JSON object. Shots hold beats in playing order. Never write times except in `hold`.

{
  "title": "...", "logline": "one sentence with the want and the irony", "turn": "what changes, and where it was planted",
  "viewer": { "does": "what they do, bet on or know", "asked": "<line or mark id>", "paid": "<a later line or mark id>" }, "format": "<format>",
  "aspect": "9:16", "fps": 24, "look": "<look>", "key": "D",
  "characters": { "id": { "name": "...", "role": "who they are and what they hide",
      "voice": { "ref": "<installed voice>", "pitch": 0, "speed": 1.0 } } },
  "shots": [ { "id": "snake_case", "mood": "silence|dread|mischief|action|tender|wonder|longing|grief|hope|triumph",
      "intensity": 0.0-1.0, "intent": "why this shot exists", "action": "what we see",
      "beats": [ { "mark": "door_opens" }, { "hold": 0.6 },
                 { "line": { "id": "l01", "speaker": "id", "text": "...", "emotion": "...", "after": 0.3 } } ] } ],
  "sfx": [ { "at": "<mark, line or shot id>", "sound": "<effect>", "gain": -8, "pan": 0.0 } ]
}

`pitch` is in semitones: monsters -2 to -4, small children +3 to +5. One shot for every 4 to 7 seconds. A `mark` names every moment
something visible happens, because the director and the sound both hang off marks.
