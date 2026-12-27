# Every number from the video

All measured with the tools in `tools/` (picture: `measure_vertical.py`, speech: faster-whisper word times, story:
`story_check.py`) or read from the example's own files and logs. Views as of December 2026.

## The five references

| video | channel | views (5 Dec) | length | words | words/s | words per sentence | short sentences (≤ 5 words) | name line at | first turn at |
|---|---|---|---|---|---|---|---|---|---|
| huss | A | 60.0 M | 73 s | 270 | 3.71 | 9.6 | 32 % | – | 66.2 s (91 %) |
| fear | B | 10.1 M | 170 s | 703 | 4.14 | 10.7 | 36 % | 21.4 s (13 %) | 51.6 s (30 %) |
| guardian | C | 8.4 M | 142 s | 503 | 3.55 | 14.4 | 14 % | 11.3 s (8 %) | 15.5 s (11 %) |
| itws | D | 4.3 M* | 222 s | 971 | 4.38 | 25.6 | 18 % | – | 32.0 s (14 %) |
| train | E | 3.7 M | 131 s | 385 | 2.95 | 8.6 | 20 % | 31.5 s (24 %) | 38.5 s (29 %) |
| **together** | | **86.5 M** | **738 s = 22,261 frames** | | | | | | |

\* its 25 Nov count (the page could not be read on 5 Dec).

| video | cuts / min | median shot | static / drift / moving shots | shots where something moves | mean luma | saturation | dark frames (luma < 0.06) |
|---|---|---|---|---|---|---|---|
| huss | 34.0 | 1.43 s | 9 / 48 / 43 % | 91 % | 0.49 | 0.34 | 0 % |
| fear | 57.3 | 0.83 s | 0 / 8 / 92 % | 100 % | 0.52 | 0.40 | 0 % |
| guardian | 40.4 | 1.30 s | 2 / 33 / 65 % | 98 % | 0.43 | 0.60 | 0 % |
| itws | 34.8 | 1.23 s | 2 / 18 / 79 % | 98 % | 0.31 | 0.53 | 1.3 % |
| train | 26.6 | 2.10 s | 0 / 22 / 78 % | 100 % | 0.51 | 0.37 | 0 % |

Sound (two of the five): ~5 onsets per second, 71 % of cuts have a sound within 100 ms, posted at −14.7 and −20.7 LUFS.

## The channels (latest 30 posts each)

| channel | posts read | median views | titles that start with "In this world/town" |
|---|---|---|---|
| E | 30 | 2.05 M | 30 / 30 (30 posts in 19 days) |
| A | 16 | 1.30 M | 3 / 16 |
| D | 13 | 0.45 M | 0 / 13 |
| C | 30 | 0.04 M | 0 / 30 |
| B | 30 | 0.03 M | 4 / 30 |

## The example, "The Hunting Card"

| | |
|---|---|
| story | 448 words, 2:20 spoken (140.0 s), first person, present tense |
| beats (story_check.py) | hook 0 % · you see 7 % · but 26 % · turn 34 % · escalation 51 % · twist 77 % · payoff 82 % · end 96 % |
| shots | 84 (one per phrase), 35.1 cuts per minute, median shot 1.67 s, longest 4.13 s |
| camera | static 10 % · slow drift 41 % · moving 49 % of shots – something moves in 9 of 10 |
| light | mean luma 0.31 (same as itws), saturation 0.61, dark frames 1.1 % (≈ 1.5 s, the shot under the bed at 3 a.m.) |
| people | 9 (Leo, little Leo, Dad, Mom, sister, Grandma, Mia, the neighbor, an old man) – `lib/cast.py` |
| monsters | 4 (Skinwalker, SCP-173, Krampus, Bloody Mary's hand) – `lib/monsters.py` |
| places | 5 (Leo's house with two floors, the town, the school, a bathroom, Grandma's room) – `lib/sets.py` |
| faces | 23 expressions, drawn with signed-distance math, per character skin and marks – `lib/faces.py` |
| bodies | R6: six rounded blocks with real joint pivots like Roblox Motor6D; 1 Blender unit = 1 stud, Leo is 5.2 studs |
| light | a stud room is ~3x real metres, so lamps need ~10x real wattage: bedside lamp 600 W, ceiling 1600 W, fill 1200 W |
| the claw pose | 6 torso bends × 7 arm angles = 42 poses tried; kept: the claws reach the target, the feet stay on the snow |
| final render | 4,200 frames, 1080×1920, 30 fps, 32 samples, motion blur; about 5 hours on a 2016 graphics card (GTX 1050 Ti) |
| checks | every shot on one sheet (first / middle / last frame): 5 mistakes found – camera inside a porch post, inside the stairs, the monster floating, a hand through a door, two eyes exactly behind each other – plus a lock that turned around the door hinge |
| mix | −14 LUFS |
