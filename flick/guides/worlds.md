## Big worlds, crowds and things you build

Sizes are real: a person is 1.7 m, a door 2.2 m, a house 6 m wide, a bus 12 m, a ship 40 m. People act within 3 m of [0, 0]. The camera stands at +z, so what is behind them is at
-z. A huge thing over a town hangs or stands at z = -30 to -70. Places far from everything (up a ladder, on the moon) are sets of their own: "land" with "base": "floating" and "town": false.

### The set "land": a whole town, or the wild, with a street that runs away from us
{"kind": "land", "light": "day", "ground": "grass", "town": {...}, "trees": {...}, "hills": "hills", "water": "none", "props": [...]}
- The camera at the front looks down a street that runs from z = 13 to about z = -60, 8 m wide, houses on both sides facing it. Round x = 0, z = 0
  is a paved square 14 m across, kept empty: play there. A house is 6 m wide and 4 to 10 m high; a person is 1.7 m.
- ground: {grounds}. base: endless | island (a disc in the sea) | floating (a disc of rock in the sky), with "radius" (62).
- town: {"houses": 46, "style": "mixed" or one of {houses}, or a list, "floors": [1, 3], "path": a ground, "street": width, "plaza": radius}, or false for none.
  "signs": ["BAKERY", "BANK OF NAPS"] are the shops round the square; they are read, so make them count.
- trees: {"kind": {trees}, "count": 70, "size": 1} or false. hills: hills | mountains | dunes | skyline | none. water: none | lake | river (crosses
  the street at z = -34) | sea (behind the town). clouds: 0 to 14, a real sky: 0 clear, 9 usual, 14 heavy.
- The set "void" is black, and black is nothing to look at: use a floating land, a hall or a studio colour.
- "keep": [[x, z, radius]] leaves a place free for a landmark. The end of the street, [0, -60], is where one is seen from everywhere.
- colors: {ground path water hills cliff trees, buildings [list], roofs [list], awnings [list]}. Give each world its own four or five colours, and mix two or three house styles: brick, siding, stone and wood look built; a street of only cottage in one
  cream colour looks unfinished. Bushes, flowers, barrels, fences and stones are put there by themselves.
- Every light works. At "night" the windows and street lamps are lit.

### The set "hall": a big room, a station, a tunnel, a library
{"kind": "hall", "width": 11, "length": 30, "height": 7, "wall": a surface, "floor": a surface, "columns": true, "windows": false, "shelves": false}
surfaces: {surfaces}. colors {wall floor trim ceiling banner}. A narrow long one is a tunnel; one with shelves is a library.
- **"back": what the room is known by**, in the middle of its far wall: {backs} (a round stained window; an arch with a crystal glowing in it; an open doorway with light behind; a furnace), with "glow" its colour. The room is
  then 17 m long, so that it is always in the picture. Give every room of a film another one.
- "torches": true (flames on the walls instead of lamps), "banners": true or [colors], "beams": true (timber under the roof), "rubble": true (stones along the walls). Warm torches against a cold "glow", at "light": "night", is a dungeon;
  wall plaster, floor tiles, a window, shelves and banners is an academy; brick, beams and a furnace is a forge; wood, beams and a door is an inn. Then the props of whoever lives there, and one sign nobody mentions.

### The prop "crowd": people who are there
{"id": "town", "kind": "crowd", "at": [x, z], "count": 40, "area": [width, depth], "mood": "neutral", "doing": "stand", "face": "camera"}
- Up to 200 people, all dressed differently. "ring": radius (with "deep") puts them in a circle, "gap": radius leaves the middle free. "pale": true is
  the undead. colors {tops [list]} puts them all in uniform.
- In a shot, cue them like an actor: "props": {"town": [{"doing": "cheer", "mood": "joy"}, {"at": "l04+0.3", "doing": "panic", "mood": "fear"}]}
- doing: {doing}. face: "camera", an actor, a prop, degrees or [x, z]. mood: any mood.
- They have to go round your actors: put the crowd behind them, or give it a gap.

### Ready-made models: use them first
A list at the end of this guide names the models that fit this story, out of more than a thousand; other names work too, and a wrong one comes back with what is near it. The name is the `kind`:
{"id": "taxi", "kind": "car_taxi", "at": [3, -4], "turn": 90, "color": "#e0322f"}
- They come at their real size; give "height" only to change it. "color" repaints what there is most of: one house gives a street of eight colours.
- Many of one thing, cheaply: "count": 40, "area": [width, depth] strews them round "at" (never within "clear": 3.5 m of the middle, where people act); "repeat": {"count": 6, "step": [2, 0]} puts them in a row. Trees round a field, stones, crates, a fence, a row of shops.
- The parts in brackets move by cues, as those of a model do: "props": {"chest": [{"at": "opens", "over": 0.5, "parts": {"lid": {"turn": [-70, 0, 0]}}}]}.
- **Animals, dinosaurs, fish and robots marked "alive" live.** They breathe and look about by themselves, and go where you send them on feet that hold the ground: "props": {"horse": [{"run": [6, -2]}]}. The cues:
  - "walk", "run", "swim" or "fly": [x, z], or a path of points [[2, 0], [5, -4]] that they follow in a curve; a third number is height, for fish and wings. Leave "over" out and they go at their own speed; with a short "over" a walk becomes a run. In a chase start them outside the picture and let them come in.
  - "look": an actor, a prop, "camera" (the head turns, as far as a neck does); "face": the whole body turns.
  - "do": one of the moves in its list, once ("attack", "jump", "kick", "hit", "die") or for as long as it is told ("eat", "look", "dance"). A herd: "count" or "repeat", and one cue sends them all.
  - Use them for what they do to the story: the dog looks at the liar, the horse runs before anybody hears the noise. Sounds: gallop, stomp, bark, howl, moo, roar.
- **A place looks lived in when it has three layers**: something large behind, something at the height of a person beside, and small things on the ground and on the tables. Ten to twenty of these a set, in groups, not one by one in a line.
- A film whose sets are written as code uses them too: `import { fetchAssets } from '/stage/library/assets.js'`, then `await fetchAssets(['car_taxi'])` before the set is built, then `prop({ kind: 'car_taxi' })`.
- Build with "model" only what no list has: the thing the film's strange rule is about.

### The prop "model": anything you can build from parts
{"id": "lever", "kind": "model", "at": [0, -60], "parts": [
  {"shape": "box", "size": [8, 2, 8], "at": [0, 1, 0], "material": "stone", "color": "#8a8f9c"},
  {"name": "arm", "shape": "cylinder", "size": [0.8, 12, 0.8], "at": [0, 8, 0], "pivot": [0, -6, 0], "turn": [0, 0, 30], "material": "metal"},
  {"on": "arm", "shape": "ball", "size": 2.4, "at": [0, 12, 0], "color": "#e0322f"} ]}
- size [width, height, depth] or one number, in metres. at is the middle of the part. turn [x, y, z] in degrees. shapes: {shapes}.
- material: {materials}. The sea, a wave or a river is "water" (glass is for windows and jars). "text": "words|second line" with "ink" is painted on the front of any part (a panel is a flat board).
- A lit window or an open doorway is a thin box of "glow" in a warm yellow (at most 3 m, 0.06 deep): the studio gives it curtains, a frame and bars by itself, so do not add those.
- A rope, wire, chain, beam or ray: {"shape": "rope", "from": [x, y, z], "to": [x, y, z], "size": 0.08 thick, "sag": 1}. Many that meet: "fan": {"count": 60, "radius": 14, "top": 5}
  puts their lower ends in a ring round "from", and their upper ends round "to". Put one wherever the script ties, holds, hangs or pulls something.
- "on": the name of an earlier part: it moves with that one, and "at" is measured from that one's pivot. "pivot": where it turns, from its own middle.
- "repeat": {"count": 9, "step": [0, 1, 0], "turn": 10}; "circle": {"count": 12, "radius": 4, "up": true for a wheel}. "spin": [x, y, z] degrees a second;
  "swing": {"axis": "z", "by": 20, "every": 2}.
- In a shot, move the named parts: "props": {"lever": [{"at": "pulls", "over": 0.6, "parts": {"arm": {"turn": [0, 0, -60]}}}]}. turn and move are measured
  from rest; size (one number: times as big; [w, h, d]: metres) and show work too; "bounce": true lands with a spring.
- **Every film in a big world gets at least one landmark that no other film has**: the thing its strange rule is about. 8 to 25 parts, 10 to 40 m
  high, readable as a silhouette. Small models are fine too: an odd machine on a table, a sandwich, a key as large as a door.

### Cameras for it
- **Aim at things by name, never at coordinates.** "on": an actor, a prop, a named part of a model ("lever.arm"), a crowd, a list that has to fit in one picture, or "place" (the
  whole set). The stage works out where they are and how far to stand back. A point in space is how you film empty air.
- "on": "place", "size": "aerial" is the opening view of a town: 42 m from side to side, from above; "across": metres says how much, in any size. Height 12 to 40.
- "on": a crowd: `close` or `medium` is the face of one of them, `wide` is all of them.
- **To show how huge something is**: {"on": "rosa", "behind": "moon", "size": "full"} puts the small person in front and the huge thing over them, from below. Use it at
  least twice. Somebody and a thing of their own size: {"on": ["rosa", "chest"], "size": "full"}.
- Nothing thick stands between the camera and the subject: posts, ropes and poles go beside or behind the place where people act.
