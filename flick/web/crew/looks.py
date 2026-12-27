"""Renders the small pictures in the Look menu: one person, one street, every look. Run it after the stage changes."""

import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from PIL import Image  # noqa: E402

from flick import produce, staging  # noqa: E402
from flick.web.room import LOOKS  # noqa: E402

OUT = Path(__file__).resolve().parents[1] / "app/looks"
PLAN = {"cast": {"a": {"kind": "person", "age": "teen", "hair": "short", "sleeves": "short", "colors": {"hair": "#7a3b22", "top": "#e0a81f", "bottom": "#2f3440"}}},
        "sets": {"t": {"kind": "town", "light": "day", "signs": ["MARKET", "BAKERY", "BOOKS", "POST", "TOYS"]}},
        "shots": {"s": {"set": "t", "camera": [{"on": "a", "size": "medium", "angle": 16, "move": "static"}], "actors": {"a": [{"pos": [0, 0], "face": "camera", "mood": "joy", "do": {"name": "wave", "hold": True}}]}}}}
PLAY = {"title": "Look", "logline": "x", "aspect": "1:1", "fps": 24, "key": "D", "characters": {"a": {"name": "A", "voice": {"ref": "am_michael"}}},
        "shots": [{"id": "s", "mood": "wonder", "action": "Waves.", "beats": [{"hold": 1.5}, {"line": {"id": "l", "speaker": "a", "text": "Hello.", "emotion": "joy"}}]}]}

OUT.mkdir(exist_ok=True)
for look in sys.argv[1:] or LOOKS:
    with tempfile.TemporaryDirectory() as d:
        film = Path(d)
        (film / "screenplay.json").write_text(json.dumps({**PLAY, "look": look}))
        (film / "staging.json").write_text(json.dumps(PLAN))
        (film / "scene.js").write_text(staging.SCENE)
        produce.animatic(film)
        produce.stills(film, [1.08])
        shot = Image.open(next((film / "build/stills").glob("*.jpg")))
        w, h = shot.size
        shot.crop((int(w * .05), int(h * .02), int(w * .95), int(h * .70))).resize((360, 272), Image.Resampling.LANCZOS).save(OUT / f"{look}.webp", quality=86)
        print(look)
