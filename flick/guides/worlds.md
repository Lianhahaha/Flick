## Big worlds, crowds and things you build

### The set "land": a whole town, or the wild, with a street that runs away from us
{"kind": "land", "light": "day", "ground": "grass", "town": {...}, "trees": {...}, "hills": "hills", "water": "none", "props": [...]}
- The camera at the front looks down a street that runs from z = 13 to about z = -60, 8 m wide, houses on both sides facing it. Round x = 0, z = 0
  is a paved square 14 m across, kept empty: play there. A house is 6 m wide and 4 to 10 m high; a person is 1.7 m.
- ground: {grounds}. base: endless | island (a disc in the sea) | floating (a disc of rock in the sky), with "radius" (62).
- town: {"houses": 46, "style": "mixed" or one of {houses}, or a list, "floors": [1, 3], "path": a ground, "street": width, "plaza": radius}, or false for none.
  "signs": ["BAKERY", "BANK OF NAPS"] are the shops round the square; they are read, so make them count.
- trees: {"kind": {trees}, "count": 70, "size": 1} or false. hills: hills | mountains | dunes | skyline | none. water: none | lake | river (crosses
  the street at z = -34) | sea (behind the town). clouds: a number.
- "keep": [[x, z, radius]] leaves a place free for a landmark. The end of the street, [0, -60], is where one is seen from everywhere.
- colors: {ground path water hills cliff trees, buildings [list], roofs [list], awnings [list]}. Give each world its own four or five colours.
- Every light works. At "night" the windows and street lamps are lit.

### The set "hall": a big room, a station, a tunnel, a library
{"kind": "hall", "width": 11, "length": 30, "height": 7, "wall": a surface, "floor": a surface, "columns": true, "windows": false, "shelves": false}
surfaces: {surfaces}. colors {wall floor trim ceiling}. A narrow long one is a tunnel; one with shelves is a library.

### The prop "crowd": people who are there
{"id": "town", "kind": "crowd", "at": [x, z], "count": 40, "area": [width, depth], "mood": "neutral", "doing": "stand", "face": "camera"}
- Up to 200 people, all dressed differently. "ring": radius (with "deep") puts them in a circle, "gap": radius leaves the middle free. "pale": true is
  the undead. colors {tops [list]} puts them all in uniform.
- In a shot, cue them like an actor: "props": {"town": [{"doing": "cheer", "mood": "joy"}, {"at": "l04+0.3", "doing": "panic", "mood": "fear"}]}
- doing: {doing}. face: "camera", an actor, a prop, degrees or [x, z]. mood: any mood.
- They have to go round your actors: put the crowd behind them, or give it a gap.

### The prop "model": anything you can build from parts
{"id": "lever", "kind": "model", "at": [0, -60], "parts": [
  {"shape": "box", "size": [8, 2, 8], "at": [0, 1, 0], "material": "stone", "color": "#8a8f9c"},
  {"name": "arm", "shape": "cylinder", "size": [0.8, 12, 0.8], "at": [0, 8, 0], "pivot": [0, -6, 0], "turn": [0, 0, 30], "material": "metal"},
  {"on": "arm", "shape": "ball", "size": 2.4, "at": [0, 12, 0], "color": "#e0322f"} ]}
- size [width, height, depth] or one number, in metres. at is the middle of the part. turn [x, y, z] in degrees. shapes: {shapes}.
- material: {materials}. "text": "words|second line" with "ink" is painted on the front of any part (a panel is a flat board).
- A rope, wire, chain, beam or ray: {"shape": "rope", "from": [x, y, z], "to": [x, y, z], "size": 0.08 thick, "sag": 1}. Many that meet: "fan": {"count": 60, "radius": 14, "top": 5}
  puts their lower ends in a ring round "from", and their upper ends round "to". Put one wherever the script ties, holds, hangs or pulls something.
- "on": the name of an earlier part: it moves with that one, and "at" is measured from that one's pivot. "pivot": where it turns, from its own middle.
- "repeat": {"count": 9, "step": [0, 1, 0], "turn": 10}; "circle": {"count": 12, "radius": 4, "up": true for a wheel}. "spin": [x, y, z] degrees a second;
  "swing": {"axis": "z", "by": 20, "every": 2}.
- In a shot, move the named parts: "props": {"lever": [{"at": "pulls", "over": 0.6, "parts": {"arm": {"turn": [0, 0, -60]}}}]}. turn and move are measured
  from rest; size and show work too; "bounce": true lands with a spring.
- **Every film in a big world gets at least one landmark that no other film has**: the thing its strange rule is about. 8 to 25 parts, 10 to 40 m
  high, readable as a silhouette. Small models are fine too: an odd machine on a table, a sandwich, a key as large as a door.

### Cameras for it
- size "aerial" takes in 42 m from side to side, from above; "across": metres says how much, in any size. Aim it at a point: "on": [0, 6, -20]. Height 12 to 40.
- To show how big something is, stand a person in front of it: "on": [0, 5, -4], "across": 9, "height": "worm".
