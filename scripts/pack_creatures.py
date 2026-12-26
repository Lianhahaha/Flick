"""Animals and robots that move: their bones, their clips under one set of names, and how fast they really walk.

A part of pack_assets.py. A clip is sampled into numbers, because the stage draws any moment of a film by itself and never plays anything.
The speed of a gait is measured from the feet: while a foot is down it goes back exactly as fast as the animal goes forward.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import numpy as np

# What the stage calls a clip, and what the artists called it. The first that fits is taken.
CLIPS = {
    "idle": r"idle(_neutral)?", "look": r"idle_2", "low": r"idle(_2)?_headlow", "walk": r"walk", "run": r"run|gallop", "swim": r"swim(ming_normal)?(\.\d+)?", "dash": r"swimming_fast", "fly": r"flying",
    "eat": r"eating", "jump": r"jump(_toidle)?", "leap": r"gallop_jump", "attack": r"attack(_headbutt)?", "kick": r"kick|attack_kick", "hit": r"idle_hitreact_left|hitrecieve(_1)?", "die": r"death|dead",
    "flop": r"out_of_water", "dance": r"dance", "wave": r"hello", "yes": r"yes", "no": r"no", "pickup": r"pickup", "punch": r"punch", "shoot": r"shoot",
}
SLOW = {"idle", "look", "low", "eat"}  # few pictures a second are enough for these
ROUND = {"idle", "walk", "run", "swim", "fly", "dance"}  # played again and again


def clip_name(name: str) -> str | None:
    tail = name.split("|")[-1].lower()
    for tries in (tail, re.sub(r"^[a-z]+_", "", tail)):
        for ours, theirs in CLIPS.items():
            if re.fullmatch(theirs, tries):
                return ours
    return None


def mat(t, q, s) -> np.ndarray:
    """Matrices from many translations, rotations (x y z w) and scales at once."""
    x, y, z, w = np.moveaxis(q, -1, 0)
    r = np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1).reshape(*q.shape[:-1], 3, 3)
    out = np.zeros((*q.shape[:-1], 4, 4))
    out[..., :3, :3], out[..., :3, 3], out[..., 3, 3] = r * s[..., None, :], t, 1
    return out


class Rig:
    def __init__(self, model):
        self.m, g = model, model.g
        nodes = g["nodes"]
        up = {c: i for i, n in enumerate(nodes) for c in n.get("children", [])}
        wanted = {j for s in g["skins"] for j in s["joints"]} | {i for i, n in enumerate(nodes) if "mesh" in n and "skin" not in n}
        for j in list(wanted):
            while j in up:
                j = up[j]
                wanted.add(j)
        order = []

        def walk(i):
            if i in wanted:
                order.append(i)
            for c in nodes[i].get("children", []):
                walk(c)
        for i in range(len(nodes)):
            if i not in up:
                walk(i)
        self.order, self.at = order, {n: k for k, n in enumerate(order)}
        self.parent = [self.at[up[n]] if n in up else -1 for n in order]
        self.names = [str(nodes[n].get("name") or "") for n in order]
        rest = [nodes[n] for n in order]
        self.t = np.array([n.get("translation", [0, 0, 0]) for n in rest], np.float64)
        self.q = np.array([n.get("rotation", [0, 0, 0, 1]) for n in rest], np.float64)
        self.s = np.array([n.get("scale", [1, 1, 1]) for n in rest], np.float64)

    def sample(self, clip: dict, fps: int) -> tuple[float, dict]:
        """Every bone of a clip at even times: (seconds, {(bone, 't'|'q'|'s'): rows})."""
        end, out = 0.0, {}
        read = [(c["target"], clip["samplers"][c["sampler"]]) for c in clip["channels"] if c["target"].get("node") in self.at]
        for _, s in read:
            end = max(end, float(self.m.read(s["input"])[-1, 0]))
        n = max(2, round(end * fps) + 1)
        for target, s in read:
            kind = {"translation": "t", "rotation": "q", "scale": "s"}.get(target["path"])
            if not kind:
                continue
            at, rows = self.m.read(s["input"])[:, 0].astype(np.float64), self.m.read(s["output"]).astype(np.float64)
            if kind == "q":
                for i in range(1, len(rows)):
                    if rows[i] @ rows[i - 1] < 0:
                        rows[i] = -rows[i]
            want = np.linspace(0, end, n)
            rows = np.stack([np.interp(want, at, rows[:, k]) for k in range(rows.shape[1])], 1)
            if kind == "q":
                rows /= np.maximum(np.linalg.norm(rows, axis=1, keepdims=True), 1e-9)
            out[self.at[target["node"]], kind] = rows
        return end, out

    def world(self, tracks: dict | None, frames: int) -> np.ndarray:
        t, q, s = (np.repeat(x[None], frames, 0) for x in (self.t, self.q, self.s))
        for (b, kind), rows in (tracks or {}).items():
            {"t": t, "q": q, "s": s}[kind][:, b] = rows
        local, out = mat(t, q, s), np.zeros((frames, len(self.order), 4, 4))
        for b, p in enumerate(self.parent):
            out[:, b] = local[:, b] if p < 0 else out[:, p] @ local[:, b]
        return out


def closed(seconds: float, tracks: dict) -> tuple[float, dict]:
    """A loop that ends where it began. Some clips stop one picture early, which is a hitch at every round."""
    n = max(map(len, tracks.values()), default=1)
    same = lambda a, b: min(np.abs(a - b).max(), np.abs(a + b).max() if len(a) == 4 else 9e9)  # noqa: E731
    if n < 3 or all(same(r[0], r[-1]) < .004 * max(1, np.abs(r).max()) for r in tracks.values() if len(r) == n):
        return seconds, tracks
    out = {k: np.concatenate([r, r[:1] * (-1 if k[1] == "q" and r[0] @ r[-1] < 0 else 1)]) if len(r) == n else r for k, r in tracks.items()}
    return seconds * n / (n - 1), out


def legs(rig: Rig) -> list[tuple[int, list[int], bool]]:
    """Every foot: (its bone, the bones of the leg above it from the top down, whether it hangs on that leg)."""
    w, kids = rig.world(None, 1)[0, :, :3, 3], {p for p in rig.parent}
    side = lambda b: rig.names[b][-1:].upper()  # noqa: E731
    named = lambda rule: [b for b, x in enumerate(rig.names) if re.search(rule, x.lower())]  # noqa: E731
    feet = [b for b in named(r"foot|^ik.*leg") if not (rig.parent[b] >= 0 and re.search(r"foot|^ik.*leg", rig.names[rig.parent[b]].lower()))]
    bones = [b for b in named(r"leg|shoulder") if b not in feet and not rig.names[b].lower().startswith("ik")]
    ends = [b for b in bones if not any(rig.parent[c] == b for c in bones)]
    out = []
    for f in feet:
        above = rig.parent[f]
        hangs = above in bones
        near = [above] if hangs else sorted((b for b in ends if side(b) == side(f)), key=lambda b: float(np.linalg.norm(w[b] - w[f])))
        if not near:
            continue
        chain = [near[0]]
        while rig.parent[chain[0]] in bones and len(chain) < 3:
            chain.insert(0, rig.parent[chain[0]])
        out.append((f, chain, hangs))
    return out if kids else []


def turned(axis_angle: np.ndarray) -> np.ndarray:
    """Rotation matrices of small turns, one for each row."""
    a = np.linalg.norm(axis_angle, axis=1)
    k = axis_angle / np.maximum(a, 1e-12)[:, None]
    z = np.zeros(len(a))
    c = np.stack([z, -k[:, 2], k[:, 1], k[:, 2], z, -k[:, 0], -k[:, 1], k[:, 0], z], 1).reshape(-1, 3, 3)
    return np.eye(3) + np.sin(a)[:, None, None] * c + (1 - np.cos(a))[:, None, None] * (c @ c)


def quats(r: np.ndarray) -> np.ndarray:
    """x y z w of rotation matrices."""
    m = r.transpose(0, 2, 1)
    k = np.stack([np.stack([m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2], m[:, 1, 0] + m[:, 0, 1], m[:, 2, 0] + m[:, 0, 2], m[:, 1, 2] - m[:, 2, 1]], 1), np.stack([m[:, 1, 0] + m[:, 0, 1], m[:, 1, 1] - m[:, 0, 0] - m[:, 2, 2], m[:, 2, 1] + m[:, 1, 2], m[:, 2, 0] - m[:, 0, 2]], 1),
                  np.stack([m[:, 2, 0] + m[:, 0, 2], m[:, 2, 1] + m[:, 1, 2], m[:, 2, 2] - m[:, 0, 0] - m[:, 1, 1], m[:, 0, 1] - m[:, 1, 0]], 1), np.stack([m[:, 1, 2] - m[:, 2, 1], m[:, 2, 0] - m[:, 0, 2], m[:, 0, 1] - m[:, 1, 0], m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2]], 1)], 1)
    q = np.linalg.eigh(k)[1][:, :, -1]
    for i in range(1, len(q)):
        if q[i] @ q[i - 1] < 0:
            q[i] = -q[i]
    return q


def plant(rig: Rig, seconds: float, tracks: dict) -> float:
    """Pin every foot of a gait to the ground while it is down, and bend the legs to reach it. Changes the tracks; returns how fast it goes forward, or 0.

    In a clip that is only looked at on the spot, feet slow down and hurry while they stand, and hind legs take longer steps than front ones.
    Over real ground that is what skating looks like."""
    n = len(next(iter(tracks.values())))
    world, found = rig.world(tracks, n), []
    for f, chain, hangs in legs(rig):
        p = world[:, f, :3, 3]
        y, span = p[:-1, 1], float(np.ptp(p[:, 1]))
        if span < 1e-6 or np.ptp(p[:, 2]) < 1e-6:
            continue
        down = y < y.min() + .10 * span
        if down.all() or down.sum() < 3:
            continue
        # the longest time it is down, round the end of the clip; while it still goes forward it has not landed yet
        runs, m = [], n - 1
        for a in np.flatnonzero(down & ~np.roll(down, 1)):
            k = 0
            while down[(a + k) % m] and k < m:
                k += 1
            runs.append((k, int(a)))
        k, a = max(runs)
        z = p[(a + np.arange(k)) % m, 2]
        i, j = int(z.argmax()), int(z.argmin())
        if j - i < 2:
            continue
        found.append((f, chain, hangs, p, a + i, j - i, float(z[i] - z[j])))
    if len(found) < 2:
        return 0.0
    dt, m = seconds / (n - 1), n - 1
    speed = float(np.mean([far / (k * dt) for *_, k, far in found]))
    for f, chain, hangs, p, a, k, _ in found:
        want, on = p[:-1].copy(), (a + np.arange(k + 1)) % m
        mid = (p[on, 2].max() + p[on, 2].min()) / 2
        want[on, 2] = mid + speed * dt * (k / 2 - np.arange(k + 1))
        want[on, 0] = p[on, 0].mean()
        want[on, 1] = np.minimum(p[on, 1], np.median(p[on, 1]))
        move = want - p[:-1]
        off = (a + k + np.arange(m - k + 1)) % m  # in the air what was moved is given back, smoothly, until it lands
        u = np.linspace(0, 1, len(off))[:, None]
        u = u * u * (3 - 2 * u)
        move[off] = move[off[0]] * (1 - u) + move[off[-1]] * u
        move = np.concatenate([move, move[:1]])
        target = p + move
        last = chain[-1]
        grip = np.einsum("fij,fj->fi", np.linalg.inv(world[:, last]), np.concatenate([p, np.ones((n, 1))], 1))  # where the foot is held, as the shin sees it
        w = {b: world[:, b].copy() for b in chain}
        for _ in range(24):
            tip = np.einsum("fij,fj->fi", w[last], grip)[:, :3]
            miss = target - tip
            arms = [tip - w[b][:, :3, 3] for b in chain]
            jac = np.concatenate([np.stack([np.stack([np.zeros(n), -r[:, 2], r[:, 1]], 1), np.stack([r[:, 2], np.zeros(n), -r[:, 0]], 1), np.stack([-r[:, 1], r[:, 0], np.zeros(n)], 1)], 2) for r in arms], 2)
            size = np.einsum("fij,fij->f", jac, jac) / 3
            step = np.einsum("fji,fj->fi", jac, np.linalg.solve(jac @ jac.transpose(0, 2, 1) + (.002 * size + 1e-12)[:, None, None] * np.eye(3), miss[..., None])[..., 0])
            for i, b in enumerate(chain):
                r, pivot = turned(np.clip(step[:, i * 3:i * 3 + 3], -.25, .25)), w[b][:, :3, 3].copy()
                for c in chain[i:]:
                    w[c][:, :3, 3] = np.einsum("fij,fj->fi", r, w[c][:, :3, 3] - pivot) + pivot
                    w[c][:, :3, :3] = r @ w[c][:, :3, :3]
        reached = np.einsum("fij,fj->fi", w[last], grip)[:, :3] - p
        above = world[:, rig.parent[chain[0]]]
        for b in chain:
            local = np.linalg.inv(above) @ w[b]
            r = local[:, :3, :3]
            tracks[b, "q"] = quats(r / np.linalg.norm(r, axis=1, keepdims=True))
            above = w[b]
        if not hangs:
            base = world[:, rig.parent[f]] if rig.parent[f] >= 0 else np.repeat(np.eye(4)[None], n, 0)
            tracks[f, "t"] = np.einsum("fij,fj->fi", np.linalg.inv(base), np.concatenate([p + reached, np.ones((n, 1))], 1))[:, :3]
    return speed


def pack_creature(path: Path, light: float, tools) -> tuple[bytes, dict] | None:
    """`tools` is pack_assets, which knows how to read a glTF file."""
    model = tools.Model(path, light)
    g = model.g
    if not g.get("skins") or not g.get("animations"):
        return None
    rig, bones, back = Rig(model), [], []
    pos, idx, rgb, who, how, at = [], [], [], [], [], 0
    for i, node in enumerate(g["nodes"]):
        if "mesh" not in node or i not in rig.at and "skin" not in node:
            continue
        first = len(bones)
        if "skin" in node:
            skin = g["skins"][node["skin"]]
            bones += [rig.at[j] for j in skin["joints"]]
            back += list(model.read(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1).astype(np.float64))
        else:
            bones.append(rig.at[i])
            back.append(np.eye(4))
        for p in g["meshes"][node["mesh"]]["primitives"]:
            v = model.read(p["attributes"]["POSITION"]).astype(np.float64)
            f = model.read(p["indices"])[:, 0].astype(np.int64) if "indices" in p else np.arange(len(v))
            c, glow = model.colours(p, len(v))
            if "skin" in node:
                j, w = model.read(p["attributes"]["JOINTS_0"]).astype(int) + first, np.nan_to_num(model.read(p["attributes"]["WEIGHTS_0"]).astype(np.float64))
                w[w.sum(1) <= 0, 0] = 1
            else:
                j, w = np.full((len(v), 4), first), np.tile([1.0, 0, 0, 0], (len(v), 1))
            pos.append(v), idx.append(f + at), who.append(j), how.append(w / w.sum(1, keepdims=True))
            rgb.append(np.concatenate([c, np.full((len(c), 1), 255 if glow else 0, np.uint8)], 1))
            at += len(v)
    pos, idx, rgb, who, how = np.concatenate(pos), np.concatenate(idx), np.concatenate(rgb), np.concatenate(who), np.concatenate(how)
    back = np.stack(back)
    clips = {}
    for a in g["animations"]:
        ours = clip_name(str(a.get("name") or ""))
        if ours and ours not in clips:
            clips[ours] = closed(*rig.sample(a, 12 if ours in SLOW else 30)) if ours in ROUND else rig.sample(a, 12 if ours in SLOW else 30)
    base = next(c for c in ("idle", "swim", "fly", *clips) if c in clips)

    def skinned(tracks, frames):
        m = rig.world(tracks, frames)[:, bones] @ back
        four = np.concatenate([pos, np.ones((len(pos), 1))], 1)
        out = np.zeros((frames, len(pos), 3))
        for k in range(4):
            out += how[None, :, k, None] * np.einsum("fnij,nj->fni", m[:, who[:, k]], four)[..., :3]
        return out
    size = {c: len(next(iter(t.values()))) for c, (_, t) in clips.items()}
    stand = skinned(clips[base][1], size[base])
    low, high = stand[0].min(0), stand[0].max(0)
    if not np.isfinite(stand).all():
        raise ValueError("its bones have no place")
    span, move = high - low, np.array([(low[0] + high[0]) / 2, stand[..., 1].min(0).min() if base == "idle" else (low[1] + high[1]) / 2, (low[2] + high[2]) / 2])
    pace = {}
    for c in ("walk", "run"):
        if c not in clips:
            continue
        seconds, tracks = clips[c]
        pace[c] = round(plant(rig, seconds, tracks) or .6 * float(span[2]) * (1 if c == "walk" else 2), 4)
    n, keep = tools.normals(pos, idx, 62)
    corners = np.repeat(keep, 3)
    f, n = idx[corners], n[corners]
    mid = (pos.min(0) + pos.max(0)) / 2
    unit = float(np.abs(pos - mid).max()) / 32000
    w8 = np.floor(how * 255).astype(np.int64)
    w8[np.arange(len(w8)), how.argmax(1)] += 255 - w8.sum(1)
    if len(bones) > 255:
        raise ValueError("too many bones")
    rows = np.concatenate([np.round((pos[f] - mid) / unit).astype(np.int16).view(np.uint8).reshape(-1, 6), np.round(n * 127).astype(np.int8).view(np.uint8), rgb[f], who[f].astype(np.uint8), w8[f].astype(np.uint8)], 1)
    one, inv = np.unique(rows, axis=0, return_inverse=True)
    blocks = [one[:, a:b].tobytes() for a, b in ((0, 6), (6, 9), (9, 13), (13, 17), (17, 21))] + [inv.reshape(-1).astype(np.uint16 if len(one) < 65536 else np.uint32).tobytes(), back.transpose(0, 2, 1).astype(np.float32).tobytes()]
    meta = {"points": len(one), "corners": len(f), "unit": unit, "mid": [round(float(x), 6) for x in mid], "move": [round(float(x), 6) for x in move], "bones": bones, "parent": rig.parent,
            "rest": [[round(float(x), 6) for x in (*rig.t[b], *rig.q[b], *rig.s[b])] for b in range(len(rig.order))], "clips": {},
            "head": [i for i, x in enumerate(rig.names) if re.fullmatch(r"(neck|head)\d*", x.lower())], "torso": next((i for i, x in enumerate(rig.names) if re.fullmatch(r"torso\d?|back|body", x.lower())), 0)}
    for c, (seconds, tracks) in clips.items():
        table = []
        for (b, kind), rows in sorted(tracks.items()):
            still = np.abs(rows - rows[0]).max() < (1e-4 if kind != "t" else 1e-4 * max(1e-3, np.abs(rows).max()))
            if still:
                if np.abs(rows[0] - {"t": rig.t, "q": rig.q, "s": rig.s}[kind][b]).max() < 1e-4:
                    continue
                rows = rows[:1]
            table.append([b, kind, len(rows)])
            blocks.append((np.round(rows * 32767).astype(np.int16) if kind == "q" else rows.astype(np.float32)).tobytes())
        meta["clips"][c] = [round(seconds, 4), table]
    head = json.dumps(meta, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    blob = len(head).to_bytes(4, "little") + head + b"".join(x + b"\0" * (-len(x) % 4) for x in blocks)
    return blob, {"unit": 1, "size": [round(float(x), 4) for x in span], "parts": [{"name": "body", "points": len(one), "corners": len(f), "pivot": [0, 0, 0]}], "moves": sorted(clips, key=list(CLIPS).index), "pace": pace, "bytes": len(blob)}
