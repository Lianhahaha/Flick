// Animals and robots that are alive: bones moved by the clips of scripts/pack_creatures.py, at any moment of the film, in any order.
// What makes them look right: a foot that is down stays where it is, because the clip runs by the distance gone and not by the clock.
import { THREE, TAU, clamp, lerp, ease, noise } from '../kit.js';

const RAD = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0), ONCE = new Set(['jump', 'leap', 'attack', 'kick', 'hit', 'die', 'wave', 'yes', 'no', 'pickup', 'punch', 'shoot']), GOING = ['walk', 'run', 'swim', 'fly'];
const near = (a, b) => ((b - a) % TAU + TAU * 1.5) % TAU - Math.PI, read = {};

/** One creature out of a pack, unpacked once: its shape, its bones and its clips. */
export function unpack(name, a, raw) {
  if (read[name]) return read[name]; const size = new Uint32Array(raw, a.at, 1)[0], meta = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, a.at + 4, size))); let at = a.at + 4 + size;
  const take = (Kind, n) => { const out = new Kind(raw, at, n); at += Math.ceil(out.byteLength / 4) * 4; return out; }, n = meta.points;
  const place = take(Int16Array, n * 3), normal = take(Int8Array, n * 3), rgb = take(Uint8Array, n * 4), who = take(Uint8Array, n * 4), how = take(Uint8Array, n * 4), index = take(n < 65536 ? Uint16Array : Uint32Array, meta.corners), back = take(Float32Array, meta.bones.length * 16), pos = new Float32Array(n * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = place[i] * meta.unit + meta.mid[i % 3];
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3, true)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(who, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(how, 4, true)); geo.setIndex(new THREE.BufferAttribute(index, 1));
  const clips = {}; for (const [c, [seconds, table]] of Object.entries(meta.clips)) clips[c] = { seconds, tracks: table.map(([bone, kind, rows]) => ({ bone, kind, rows, data: take(kind === 'q' ? Int16Array : Float32Array, rows * (kind === 'q' ? 4 : 3)) })) };
  return read[name] = { meta, clips, geo, rgb, back: meta.bones.map((_, i) => new THREE.Matrix4().fromArray(back, i * 16)) };
}

/** The bones of one of them, posed by a mixture of clips. They stand apart from the scene, so that many bodies can share them. */
class Skeleton {
  constructor(kind) {
    this.kind = kind; const { meta, back } = kind; this.root = new THREE.Group();
    this.bones = meta.parent.map((p, i) => { const b = new THREE.Bone(); b.rest = meta.rest[i]; b.up_ = p; return b; }); this.bones.forEach(b => (b.up_ < 0 ? this.root : this.bones[b.up_]).add(b));
    this.skeleton = new THREE.Skeleton(meta.bones.map(i => this.bones[i]), back); const n = this.bones.length; this.t = new Float64Array(n * 3); this.q = new Float64Array(n * 4); this.s = new Float64Array(n * 3);
  }
  /** layers: [{ clip, at: seconds, k: how much }]; gaze: [yaw, pitch] of the head against the body. */
  pose(layers, gaze) {
    const { t, q, s, bones, kind } = this, all = layers.reduce((x, l) => x + l.k, 0) || 1; t.fill(0); q.fill(0); s.fill(0);
    for (const { clip, at, k } of layers) {
      const c = kind.clips[clip], w = k / all, seen = new Set(); if (!w) continue;
      for (const { bone, kind: what, rows, data } of c.tracks) {
        const f = clamp(at / c.seconds) * (rows - 1), i = Math.min(rows - 1, Math.floor(f)), j = Math.min(rows - 1, i + 1), u = f - i, wide = what === 'q' ? 4 : 3, into = what === 'q' ? q : what === 't' ? t : s, o = bone * wide, unit = what === 'q' ? 1 / 32767 : 1; seen.add(bone + what);
        let sign = 1; if (what === 'q') { let dot = 0, sum = 0; for (let m = 0; m < 4; m++) { dot += q[o + m] * data[i * 4 + m]; sum += Math.abs(q[o + m]); } if (sum && dot < 0) sign = -1; }
        for (let m = 0; m < wide; m++) into[o + m] += w * sign * unit * (data[i * wide + m] * (1 - u) + data[j * wide + m] * u);
      }
      for (let b = 0; b < bones.length; b++) { const r = bones[b].rest; if (!seen.has(b + 't')) for (let m = 0; m < 3; m++) t[b * 3 + m] += w * r[m]; if (!seen.has(b + 's')) for (let m = 0; m < 3; m++) s[b * 3 + m] += w * r[7 + m]; if (!seen.has(b + 'q')) { let dot = 0; for (let m = 0; m < 4; m++) dot += q[b * 4 + m] * r[3 + m]; for (let m = 0; m < 4; m++) q[b * 4 + m] += w * (dot < 0 ? -1 : 1) * r[3 + m]; } }
    }
    for (let b = 0; b < bones.length; b++) { bones[b].position.fromArray(t, b * 3); bones[b].quaternion.fromArray(q, b * 4).normalize(); bones[b].scale.fromArray(s, b * 3); }
    this.root.updateMatrixWorld(true);
    const neck = kind.meta.head; if (gaze && neck.length && (gaze[0] || gaze[1])) { // the turn is shared between the neck and the head, as it is in anybody
      const P = new THREE.Quaternion(), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-gaze[1] / neck.length, gaze[0] / neck.length, 0, 'YXZ'));
      for (const i of neck) { const b = bones[i]; b.parent.getWorldQuaternion(P); b.quaternion.premultiply(P.clone().invert().multiply(turn).multiply(P)); b.updateMatrixWorld(true); }
    }
    this.skeleton.update();
  }
}

/** creature(group, kind, about, coat, { spots, height }): one, or a herd of up to eight ways to move, however many there are. */
export function creature(g, kind, a, material, o, spots) {
  const scale = a.tall / a.size[1], [mx, my, mz] = kind.meta.move, water = !!kind.clips.swim, air = !!kind.clips.fly, base = kind.clips.idle ? 'idle' : water ? 'swim' : air ? 'fly' : Object.keys(kind.clips)[0];
  const many = spots || [{ x: 0, y: 0, z: 0, turn: 0, size: 1 }], ways = Array.from({ length: Math.min(8, many.length) }, () => new Skeleton(kind)), bodies = many.map((s, i) => {
    const holder = new THREE.Group(), m = new THREE.SkinnedMesh(kind.geo, material); m.bindMode = 'detached'; m.bind(ways[i % ways.length].skeleton, new THREE.Matrix4()); m.scale.setScalar(scale); m.position.set(-mx * scale, -my * scale + (water || air ? a.tall / 2 : 0), -mz * scale); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.solid = false;
    const [w, h, d] = a.size.map(x => x * scale), box = new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(w / 2, h, d / 2)); m.boundingBox = new THREE.Box3(new THREE.Vector3(mx - a.size[0] / 2, my, mz - a.size[2] / 2), new THREE.Vector3(mx + a.size[0] / 2, my + a.size[1], mz + a.size[2] / 2)); if (water || air) { m.boundingBox.min.y -= a.size[1] / 2; m.boundingBox.max.y -= a.size[1] / 2; }
    // A ray meets the box round it: to find out whether it is in the way, that is enough, and a thousand times cheaper.
    m.raycast = (ray, hits) => { const local = ray.ray.clone().applyMatrix4(holder.matrixWorld.clone().invert()), at = local.intersectBox(box, new THREE.Vector3()); if (!at) return; at.applyMatrix4(holder.matrixWorld); const distance = ray.ray.origin.distanceTo(at); if (distance >= ray.near && distance <= ray.far) hits.push({ distance, point: at, object: m }); };
    holder.add(m); holder.position.set(s.x, s.y, s.z); holder.rotation.y = s.turn; holder.scale.setScalar(s.size); holder.spot = s; g.add(holder); return holder;
  });
  const flat = water || air, own = (kind.meta.points % 97) / 97 * 3, pace = how => { const k = o.height ? o.height / a.tall : 1; return Math.max(.02, k * (a.pace?.[how] ?? a.size[2] * scale * (how === 'run' ? 1.9 : .8))); };
  g.alive = {
    moves: Object.keys(kind.clips), flat, base, scale, seconds: c => kind.clips[c].seconds, length: a.size[2] * scale * (o.height ? o.height / a.tall : 1), wide: a.size[0] * scale * (o.height ? o.height / a.tall : 1), pace,
    has: c => !!kind.clips[c],
    /** state: { layers: [{ clip, at, k }], gaze, turn (which way a herd goes, against how it was put down), lean, tip } */
    pose(state, t) {
      ways.forEach((w, i) => { const late = own + i * .37; w.pose(state.layers.map(l => { const c = kind.clips[l.clip]; return { clip: l.clip, k: l.k, at: ONCE.has(l.clip) ? Math.min(c.seconds, Math.max(0, l.at - (many.length > 1 ? i * .09 : 0))) : ((l.at + late * (many.length > 1 || l.clip === base ? 1 : 0)) % c.seconds + c.seconds) % c.seconds }; }), state.gaze); });
      for (const b of bodies) { b.rotation.set(-(state.tip || 0), many.length > 1 ? lerp(b.spot.turn, b.spot.turn + near(b.spot.turn, 0), state.along || 0) : b.spot.turn, state.lean || 0, 'YXZ'); if (flat) b.position.y = b.spot.y + Math.sin(t * 1.3 + b.spot.x * 3 + own) * .04 * a.tall; }
    },
    /** Where its head is and how large, in the group's own space. */
    head() { const n = kind.meta.head.at(-1); if (n === undefined) return { at: new THREE.Vector3(0, a.tall * .7, a.size[2] * scale * .3), R: a.tall * .3 }; const m = bodies[0].children[0], at = ways[0].bones[n].getWorldPosition(new THREE.Vector3()).multiplyScalar(scale).add(m.position).multiplyScalar(bodies[0].scale.x); return { at, R: a.tall * .17 }; },
  };
  g.alive.pose({ layers: [{ clip: base, at: 0, k: 1 }] }, 0); return g;
}

/** How far of a way is gone after u of T seconds: it gathers speed, keeps it, and slows down. */
function gone(u, T, d, start, stop) { if (u >= T) return d; const a = start ? Math.min(.45, T * .3) : 0, b = stop ? Math.min(.5, T * .3) : 0, v = d / (T - a / 2 - b / 2); return u < a ? v * u * u / 2 / a : u < T - b ? v * (u - a / 2) : d - v * (T - u) ** 2 / 2 / b; }

/** The state of one of them at t, from its cues alone: where it stands, which way it looks, and what its body does.
 *  cues: sorted, each with t (seconds). env: { home: { at, turn }, start, end, when(cue time), spot(target) } */
export function roam(alive, cues, t, env) {
  cues = cues.map(c => c.move && !GOING.some(w => c[w] !== undefined) ? { ...c, [alive.flat ? 'swim' : 'walk']: c.move } : c);
  let at = env.home.at.slice(), turn = env.home.turn, tip = 0, lean = 0, along = 0; const layers = [], goes = cues.filter(c => GOING.some(w => c[w] !== undefined));
  let rest = 1; const add = (clip, time, k) => { if (k > .001 && alive.has(clip)) layers.push({ clip, at: time, k }); };
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i]; if (c.t > t) break;
    if (c.pos) at = c.pos.length > 2 ? [...c.pos] : [c.pos[0], at[1], c.pos[1]];
    if (c.face !== undefined || c.turn !== undefined) { const to = c.face !== undefined ? env.face(c.face, at) : env.home.turn + c.turn * RAD, quick = c.t <= env.start + .01 && c.over === undefined; turn += near(turn, to) * (quick ? 1 : ease.soft(clamp((t - c.t) / (c.over ?? .7)))); }
    let how = GOING.find(w => c[w] !== undefined); if (!how) continue;
    const raw = c[how], list = (Array.isArray(raw[0]) ? raw : [raw]).map(p => p.length > 2 ? p : [p[0], at[1], p[1]]), from = new THREE.Vector3(...at), ends = list.map(p => new THREE.Vector3(...p)), first = c.t <= env.start + .01;
    // It cannot go sideways: unless it is already on its way when the picture begins, it leaves in the direction it faces and bends into the way.
    const way = new THREE.CurvePath(), chain = [from, ...ends]; let went = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn)); if (first) went = ends[0].clone().sub(from).normalize();
    for (let n = 1; n < chain.length; n++) { const p = chain[n - 1], q = chain[n], d = p.distanceTo(q), next = chain[n + 1], out = next ? next.clone().sub(p).normalize() : q.clone().sub(p.clone().addScaledVector(went, d * .3)).normalize(); way.add(new THREE.CubicBezierCurve3(p, p.clone().addScaledVector(went, d * .33), q.clone().addScaledVector(out, -d * .33), q)); went = out; }
    const d = way.getLength(); if (d < .01) continue;
    const until = cues.slice(i + 1).find(x => goes.includes(x) || x.pos)?.t ?? Infinity; let over = typeof c.over === 'string' ? env.when(c.over) - c.t : c.over;
    if (over === undefined) over = Math.max(.7, d / (alive.pace(how === 'run' ? 'run' : 'walk') * 1.05) + .3); over = Math.max(.15, over);
    // Asked to walk faster than it can walk, it runs; asked to run slower than it can, it walks.
    const v = d / over; if (how === 'walk' && alive.has('run') && v > alive.pace('walk') * 2.1) how = 'run'; else if (how === 'run' && alive.has('walk') && v < alive.pace('run') * .3) how = 'walk';
    if (alive.flat) how = alive.has('fly') ? 'fly' : v > alive.length * 1.6 && alive.has('dash') ? 'dash' : 'swim'; if (!alive.has(how)) how = alive.has('walk') ? 'walk' : alive.has('jump') ? 'jump' : alive.base;
    const now = Math.min(t, until), u = now - c.t, last_ = c.t + over >= env.end - .05, s = gone(u, over, d, !first, !last_), k = clamp(s / d), p = way.getPointAt(k), dir = way.getTangentAt(Math.min(.999, k));
    at = p.toArray(); const heading = Math.atan2(dir.x, dir.z); turn = Math.hypot(dir.x, dir.z) > .001 ? heading : turn;
    const ahead = way.getTangentAt(clamp(k + .06)), bend = near(heading, Math.atan2(ahead.x, ahead.z)), going = (first ? 1 : ease.soft(clamp(u / .22))) * (1 - ease.soft(clamp((t - Math.min(c.t + over - .12, until)) / .3)));
    lean += clamp(-bend * v * .16, -.16, .16) * going; along = Math.max(along, first ? 1 : ease.soft(clamp(u / .5))); if (alive.flat) tip += Math.asin(clamp(dir.y, -1, 1)) * going;
    // The clip goes as far as the feet went. A hopper has no gait: it jumps its way there, one jump after the other.
    const natural = how === 'run' ? alive.pace('run') : how === 'walk' ? alive.pace('walk') : 0, sec = alive.seconds(how), hops = Math.max(1, Math.round(over / sec));
    add(how, how === 'jump' ? (u / over * hops % 1) * sec : natural ? s / natural : u * clamp(v / alive.length, .8, 2.2), going); rest = Math.min(rest, 1 - going);
  }
  let quiet = 1; const acts = cues.filter(c => c.t <= t && c.do !== undefined).flatMap(c => [c.do].flat().filter(d => alive.has(d)).map(d => ({ c, d })));
  acts.forEach(({ c, d }, i) => {
    const sec = alive.seconds(d), next = acts[i + 1]?.c.t ?? Infinity, once = ONCE.has(d), end = Math.min(next, d === 'die' ? Infinity : c.until !== undefined ? env.when(c.until) : c.over !== undefined && !once ? c.t + c.over : once ? c.t + sec - .15 : (cues.find(x => x.t > c.t && goes.includes(x))?.t ?? Infinity));
    const first = c.t <= env.start + .01 && !once, k = (first ? 1 : ease.soft(clamp((t - c.t) / .16))) * (1 - ease.soft(clamp((t - end) / .25))); add(d, t - c.t, k); quiet = Math.min(quiet, 1 - k);
  });
  if (quiet < 1) for (const l of layers) if (GOING.includes(l.clip) || l.clip === 'dash') l.k *= quiet;
  add(alive.base, t * (alive.flat ? .7 : 1), Math.max(0, Math.min(rest, quiet))); if (!layers.length) layers.push({ clip: alive.base, at: t, k: 1 });
  // Where it looks, against where its body points: as far as a neck turns, and never at once.
  const seen = cues.filter(c => c.look !== undefined && c.t <= t), aim = c => { if (!c || c.look === 'ahead' || c.look === null) return [0, 0]; const p = env.spot(c.look), h = alive.head().at, dx = p[0] - at[0], dz = p[2] - at[2]; return [clamp(near(turn, Math.atan2(dx, dz)), -1.15, 1.15), clamp(Math.atan2(p[1] - at[1] - h.y, Math.hypot(dx, dz)), -.55, .6)]; };
  let gaze = [0, 0]; if (seen.length) { const c = seen.at(-1), k = c.t <= env.start + .01 ? 1 : ease.soft(clamp((t - c.t) / .4)), was = aim(seen.at(-2)), is = aim(c); gaze = [lerp(was[0], is[0], k), lerp(was[1], is[1], k)]; }
  else if (!alive.flat) gaze = [noise(t * .5, 7) * .22 * rest * quiet, noise(t * .4, 9) * .08 * rest * quiet]; // nobody alive holds quite still
  return { at, turn, layers, gaze, lean, tip, along };
}
