#!/usr/bin/env python3
"""Turn folders of CC0 glTF models into Flick's asset library.

    python -I scripts/pack_assets.py scripts/asset_packs.json --root <where the packs were downloaded to> --out flick/stage/assets

Every pack becomes one small file: positions, normals and a colour for every point, with its picture baked in, so the stage needs neither
textures nor a glTF loader. index.json says what there is, how tall it is in metres, and which of its parts can move.
Only reads: nothing in a pack is run.
"""

from __future__ import annotations

import argparse
import base64
import gzip
import io
import json
import re
import struct
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pack_creatures import pack_creature  # noqa: E402

KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
# Materials an exporter left grey, by what they are called: their colour, and whether they shine.
DYE = [(r"red", (222, 50, 52), 0), (r"cyan", (40, 200, 224), 0), (r"green", (62, 190, 92), 0), (r"magenta", (222, 62, 178), 0), (r"yellow", (250, 200, 48), 0), (r"fire", (255, 138, 36), 1),
       (r"light", (255, 232, 184), 1), (r"signs", (255, 70, 160), 1), (r"glass|mirror", (206, 230, 238), 0)]
MOST = 24000  # points in one model; what is heavier slows every frame it is in


class Model:
    """A glTF file, opened."""

    def __init__(self, path: Path, light: float = 1):
        self.light = light  # below 1 makes a pack that is darker than the others brighter
        raw, self.folder, self.chunk = path.read_bytes(), path.parent, b""
        if raw[:4] == b"glTF":
            at, self.g = 12, {}
            while at < len(raw):
                size, kind = struct.unpack_from("<II", raw, at)
                body = raw[at + 8:at + 8 + size]
                if kind == 0x4E4F534A:
                    self.g = json.loads(body)
                elif kind == 0x004E4942:
                    self.chunk = body
                at += 8 + size
        else:
            self.g = json.loads(raw)
        self.buffers = [self.uri(b["uri"]) if "uri" in b else self.chunk for b in self.g.get("buffers", [])]
        self.pictures: dict[int, np.ndarray] = {}

    def uri(self, uri: str) -> bytes:
        if uri.startswith("data:"):
            return base64.b64decode(uri.split(",", 1)[1])
        path = (self.folder / uri.replace("%20", " ")).resolve()
        if self.folder.resolve() not in path.parents:
            raise ValueError("a model points outside its folder")
        return path.read_bytes()

    def view(self, n: int) -> tuple[bytes, dict]:
        v = self.g["bufferViews"][n]
        start = v.get("byteOffset", 0)
        return self.buffers[v["buffer"]][start:start + v["byteLength"]], v

    def read(self, n: int) -> np.ndarray:
        a = self.g["accessors"][n]
        kind, wide = np.dtype(KIND[a["componentType"]]), WIDE[a["type"]]
        if "bufferView" not in a:
            return np.zeros((a["count"], wide), np.float32)
        raw, v = self.view(a["bufferView"])
        step, at = v.get("byteStride") or kind.itemsize * wide, a.get("byteOffset", 0)
        out = np.ndarray((a["count"], wide), kind, raw, at, (step, kind.itemsize)).copy()
        return out.astype(np.float32) / np.iinfo(kind).max if a.get("normalized") else out

    def picture(self, texture: int) -> np.ndarray:
        if texture not in self.pictures:
            image = self.g["images"][self.g["textures"][texture]["source"]]
            raw = self.uri(image["uri"]) if "uri" in image else self.view(image["bufferView"])[0]
            self.pictures[texture] = np.asarray(Image.open(io.BytesIO(raw)).convert("RGB"))
        return self.pictures[texture]

    def colours(self, p: dict, count: int) -> tuple[np.ndarray, bool]:
        """What colour every point has, 0-255 as a screen shows it, and whether it shines by itself."""
        m = self.g.get("materials", [{}])[p.get("material", 0)] if self.g.get("materials") else {}
        pbr = m.get("pbrMetallicRoughness", {})
        base = np.array(pbr.get("baseColorFactor", [1, 1, 1, 1])[:3], np.float64)
        rgb = np.tile(np.where(base <= .0031308, base * 12.92, 1.055 * np.maximum(base, 1e-9) ** (1 / 2.4) - .055), (count, 1))
        tex, uv = pbr.get("baseColorTexture"), p["attributes"].get("TEXCOORD_0")
        if tex and uv is not None:
            pic, at = self.picture(tex["index"]), self.read(uv)
            h, w = pic.shape[:2]
            rgb *= pic[np.clip((at[:, 1] % 1 * h).astype(int), 0, h - 1), np.clip((at[:, 0] % 1 * w).astype(int), 0, w - 1)] / 255
        glow = max(m.get("emissiveFactor", [0]) or [0]) > .3
        if not tex and np.allclose(base, .8, atol=.01):
            for rule, colour, shines in DYE:
                if re.search(rule, str(m.get("name")).lower()):
                    rgb[:], glow = np.array(colour) / 255, bool(shines)
                    break
        return np.clip(np.round(rgb ** self.light * 255), 0, 255).astype(np.uint8), glow

    def place(self, node: dict) -> np.ndarray:
        if "matrix" in node:
            return np.array(node["matrix"], np.float64).reshape(4, 4).T
        x, y, z, w = node.get("rotation", [0, 0, 0, 1])
        r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        out = np.eye(4)
        out[:3, :3] = r * np.array(node.get("scale", [1, 1, 1]))
        out[:3, 3] = node.get("translation", [0, 0, 0])
        return out

    def parts(self) -> list[dict]:
        """Every node with a mesh, where it is in the world, and the point it turns round."""
        nodes, found = self.g.get("nodes", []), []
        called = [str(m.get("name")).lower() for m in self.g.get("materials") or []]
        full = any("liquid" in c for c in called)  # the glass of a full bottle would hide what is in it

        def walk(i: int, above: np.ndarray):
            node = nodes[i]
            here = above @ self.place(node)
            if "mesh" in node:
                rows = []
                for p in self.g["meshes"][node["mesh"]]["primitives"]:
                    if p.get("mode", 4) != 4 or "POSITION" not in p["attributes"] or full and called[p.get("material", 0)] == "glass":
                        continue
                    pos = self.read(p["attributes"]["POSITION"]).astype(np.float64)
                    if "skin" in node:
                        pos = self.skinned(node["skin"], p, pos)
                    else:
                        pos = pos @ here[:3, :3].T + here[:3, 3]
                    index = self.read(p["indices"])[:, 0].astype(np.int64) if "indices" in p else np.arange(len(pos))
                    rgb, glow = self.colours(p, len(pos))
                    if "skin" not in node and np.linalg.det(here[:3, :3]) < 0:
                        index = index.reshape(-1, 3)[:, ::-1].reshape(-1)
                    rows.append((pos, index, rgb, glow))
                if rows:
                    found.append({"name": str(node.get("name") or ""), "pivot": here[:3, 3], "rows": rows})
            for c in node.get("children", []):
                walk(c, here)
        scene = self.g.get("scenes", [{}])[self.g.get("scene", 0)]
        for i in scene.get("nodes", []):
            walk(i, np.eye(4))
        return found

    def skinned(self, skin: int, p: dict, pos: np.ndarray) -> np.ndarray:
        """Somebody with bones, standing as they were made."""
        s = self.g["skins"][skin]
        world = {}

        def walk(i, above):
            world[i] = above @ self.place(self.g["nodes"][i])
            for c in self.g["nodes"][i].get("children", []):
                walk(c, world[i])
        inner = {c for n in self.g["nodes"] for c in n.get("children", [])}
        for i in range(len(self.g["nodes"])):
            if i not in inner:
                walk(i, np.eye(4))
        back = self.read(s["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1).astype(np.float64)
        bones = np.stack([world[j] @ back[n] for n, j in enumerate(s["joints"])])
        which, how = self.read(p["attributes"]["JOINTS_0"]).astype(int), self.read(p["attributes"]["WEIGHTS_0"]).astype(np.float64)
        how /= np.maximum(how.sum(1, keepdims=True), 1e-9)
        four = np.concatenate([pos, np.ones((len(pos), 1))], 1)
        return np.einsum("nk,nkij,nj->ni", how, bones[which], four)[:, :3]


def merged(rows: list) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """The pieces of one part as one: where its points are, their colours with a fourth number for what shines, and its faces."""
    pos = np.concatenate([r[0] for r in rows])
    rgb = np.concatenate([np.concatenate([r[2], np.full((len(r[2]), 1), 255 if r[3] else 0, np.uint8)], 1) for r in rows])
    at, index = 0, []
    for r in rows:
        index.append(r[1] + at)
        at += len(r[0])
    return pos, rgb, np.concatenate(index)


def normals(pos: np.ndarray, index: np.ndarray, angle: float = 40) -> tuple[np.ndarray, np.ndarray]:
    """A normal for every corner: round where faces meet softly, sharp where they do not. Returns corners' normals, and which faces have a size."""
    tri = pos[index].reshape(-1, 3, 3)
    face = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    size = np.linalg.norm(face, axis=1)
    keep = size > 1e-12
    unit = face / np.maximum(size, 1e-12)[:, None]
    span = max(1e-9, float(np.ptp(pos, axis=0).max()))
    _, spot = np.unique(np.round(pos / span * 20000).astype(np.int64), axis=0, return_inverse=True)
    spot = spot.reshape(-1)
    corner, owner = spot[index], np.repeat(np.arange(len(face)), 3)
    order = np.argsort(corner, kind="stable")
    starts = np.flatnonzero(np.r_[True, np.diff(corner[order]) > 0, True])
    out, limit = np.zeros((len(index), 3)), np.cos(np.radians(angle))
    for a, b in zip(starts, starts[1:]):
        who = order[a:b]
        n, area = unit[owner[who]], size[owner[who]]
        near = (n @ n.T) > limit
        out[who] = (near * area[None, :]) @ n
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)
    return out, keep


def pack(path: Path, light: float = 1) -> tuple[bytes, dict] | None:
    model = Model(path, light)
    parts = [(p, *merged(p["rows"])) for p in model.parts()]
    if not parts:
        return None
    every = np.concatenate([x[1] for x in parts])
    low, high = every.min(0), every.max(0)
    span = high - low
    if span.max() <= 0 or sum(len(x[3]) for x in parts) > MOST * 3:
        return None
    move = np.array([(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2])  # it stands in the middle, on the ground
    unit = float(span.max()) / 32000
    out, table = [], []
    for p, pos, rgb, index in parts:
        n, keep = normals(pos, index)
        corners = np.repeat(keep, 3)
        index, n = index[corners], n[corners]
        q = np.round((pos[index] - move) / unit).astype(np.int16)
        d = np.round(n * 127).astype(np.int8)
        rows = np.concatenate([q.view(np.uint8).reshape(-1, 6), d.view(np.uint8), rgb[index]], 1)
        one, back = np.unique(rows, axis=0, return_inverse=True)
        kind = np.uint16 if len(one) < 65536 else np.uint32
        table.append({"name": p["name"], "points": len(one), "corners": len(index), "pivot": [round(float(x), 4) for x in p["pivot"] - move]})
        out += [one[:, :6].tobytes(), one[:, 6:9].tobytes(), one[:, 9:].tobytes()]
        flat = back.reshape(-1).astype(kind).tobytes()
        out.append(flat)
    return b"".join(x + b"\0" * (-len(x) % 4) for x in out), {"unit": unit, "size": [round(float(x), 3) for x in span], "parts": table}


def spoken(name: str) -> str:
    """A file's name as a word somebody would look for."""
    name = re.sub(r"\.gltf$", "", name)
    name = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", "_", name)
    return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")


def own_name(part: str, whole: str) -> str:
    """What a part is called by somebody who already knows what it is a part of."""
    colour = r"_(red|blue|green|yellow)$"
    part, whole = re.sub(colour, "", spoken(part)), re.sub(colour, "", whole)
    return "body" if part == whole else re.sub(rf"^({re.escape(whole)}|{re.escape(whole.removeprefix('building_'))})_", "", part)


def shelve(p: dict) -> tuple[list, list]:
    """One pack: [(name, bytes, about)], and what had to be left out."""
    out, left = [], []
    for f in sorted((f for f in Path(p["folder"]).rglob("*") if f.suffix in (".gltf", ".glb")), key=lambda f: f.name.lower()):
        name = spoken(f.stem)
        for old, new in p.get("rename", []):
            name = re.sub(old, new, name).strip("_")
        if re.search(p.get("skip") or r"$^", name) or not re.search(p.get("only") or "", spoken(f.stem)):
            continue
        try:
            made = p.get("alive") and pack_creature(f, p.get("light", 1), sys.modules[__name__]) or pack(f, p.get("light", 1))
        except (ValueError, KeyError, IndexError, OSError) as e:
            left.append(f"{name}: {type(e).__name__} {e}")
            continue
        if made:
            out.append((name, *made))
        else:
            left.append(f"{name}: empty or too heavy")
    return out, left


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("packs", type=Path, help="a JSON file: [{name, folder, about, by, from, commit, scale, scales: [[rule, scale]], skip, only, rename: [[rule, new]], light}]")
    ap.add_argument("--root", type=Path, default=Path("."), help="where their folders are")
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    built_in = json.loads((Path(__file__).resolve().parents[1] / "flick/stage/library/words.json").read_text(encoding="utf-8"))["props"]
    index, taken, packs = {"packs": {}, "assets": {}}, set(built_in), json.loads(a.packs.read_text(encoding="utf-8"))
    for p in packs:
        p["folder"] = str(a.root / p["folder"])
        if not Path(p["folder"]).is_dir():
            ap.error(f"{p['folder']} is not there")
    with ProcessPoolExecutor(4) as pool:
        shelves = list(pool.map(shelve, packs))
    for p, (models, left) in zip(packs, shelves):
        blob, at = [], 0
        for name, data, about in models:
            key = name if name not in taken else f"{p['name']}_{name}"  # a name means one thing: the stage's own props come first
            if key in taken:
                continue
            taken.add(key)
            scale = next((s for rule, s in p.get("scales", []) if re.search(rule, name)), p.get("scale", 1))
            parts = about["parts"]
            for part in parts:  # "car_taxi_wheel_front_left" of a taxi is its "wheel_front_left"
                part["name"] = "body" if len(parts) == 1 else own_name(part["name"], name)
            index["assets"][key] = {"pack": p["name"], "at": at, "unit": about["unit"], "tall": round(about["size"][1] * scale, 3), "size": about["size"],
                                    "parts": [[q["name"], q["points"], q["corners"], *([q["pivot"]] if len(parts) > 1 else [])] for q in parts],
                                    **({"moves": about["moves"], "pace": {k: round(v * scale, 3) for k, v in about["pace"].items()}, "bytes": about["bytes"]} if "moves" in about else {})}
            blob.append(data)
            at += len(data)
        raw = gzip.compress(b"".join(blob), 9, mtime=0)
        (a.out / f"{p['name']}.bin.gz").write_bytes(raw)
        index["packs"][p["name"]] = {k: p[k] for k in ("about", "by", "pack", "from", "commit") if k in p}
        print(f"{p['name']:12} {len(blob):4} models {at / 1e6:6.1f} MB, {len(raw) / 1e6:5.2f} MB packed" + (f"; left out {len(left)}: {'; '.join(left[:4])}" if left else ""), flush=True)
    (a.out / "index.json").write_text(json.dumps(index, separators=(",", ":")), encoding="utf-8")
    print(len(index["assets"]), "models in all")


if __name__ == "__main__":
    main()
