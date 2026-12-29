// The stage manager: plays a blocking plan (staging.json) against the recorded performance.
// Who stands where, who looks at whom, what the camera holds. scene.js may add to or replace any of it.
import { THREE, ease, ramp, between, lerp, clamp, noise, handheld, look as LOOK } from '../kit.js';
import { actor, feel, FEEL, GESTURES, POSES } from './actor.js';
import { beatsOf, reachW, EARLY, LATE } from './arms.js';
import { world, LIGHT, SETS, PROP_NAMES } from './world.js';
import { drawGraphics, onScreen, GRAPHICS, EMOTES, TONES } from './graphics.js';
import { powers, POWERS } from './powers.js';
import { through, room, HOUSES, TREES, GROUNDS, SURFACES, BACKS } from './land.js';
import { DOING } from './crowd.js';
import { SHAPES, MATERIALS } from './model.js';
import { inside, footing } from './solid.js';
import { fetchAssets } from './assets.js';
import { roam } from './creatures.js';

const RAD = Math.PI / 180, list = x => x === undefined || x === null ? [] : Array.isArray(x) ? x : [x], near = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
import { FORMS, ODD, craned } from './anomaly.js';
export const SIZES = ['insert', 'face', 'close', 'medium', 'full', 'wide', 'vast', 'aerial'], HEIGHTS = { worm: -16, low: -7, eye: 3, high: 20, bird: 34, top: 58 }, MOVES = ['static', 'push', 'pull', 'orbit', 'drift', 'rise', 'crash', 'whip', 'jolt', 'vertigo', 'rack'];

/** direct({ build?(stage), shots?: { id(t, stage) }, after?(t, stage) }) -> what scene.js default-exports */
export function direct(extra = {}) {
  return async ctx => {
    const plan = extra.plan || await (await fetch('/film/staging.json')).json(), { scene, camera, T, grade, cuts } = ctx, tallFrame = T.height > T.width, aspect = T.width / T.height;
    const actors = {}, sets = {}, marks = {}, stage = { ...ctx, plan, actors, sets, props: {}, feel };
    await fetchAssets(Object.values(plan.sets || {}).flatMap(o => (o.props || []).map(p => p.kind)).filter(k => k && !PROP_NAMES.includes(k)));
    for (const [id, o] of Object.entries(plan.cast || {})) { const a = typeof o.build === 'function' ? o.build(stage) : actor(o); a.name = id; a.visible = false; a.traverse(m => { m.owner = id; }); scene.add(a); actors[id] = a; }
    for (const [id, o] of Object.entries(plan.sets || {})) { sets[id] = world(scene, o); sets[id].show(false); for (const [k, p] of Object.entries(sets[id].props)) p.traverse(m => { m.owner = 'prop:' + k; }); }
    const fx = powers(scene); stage.powers = fx;
    await extra.build?.(stage);

    // ---------------------------------------------------------- words into seconds
    const bare = w => String(w).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const known = { ...T.marks }; for (const l of T.lines) { known[l.id] = l.start; known[l.id + '.end'] = l.end; for (const w of l.words || []) known[`${l.id}:${bare(w.w)}`] ??= l.start + w.start;   /* words are timed from the start of their line */ } for (const s of T.shots) { known[s.id] = s.start; known[s.id + '.end'] = s.end; }
    const when = (x, shot) => {
      if (x === undefined || x === 'start') return shot.start; if (x === 'end') return shot.end; if (typeof x === 'number') return shot.start + x;
      const m = /^(.*?)\s*([+-]\s*\d*\.?\d+)?$/.exec(x), name = m[1].trim(), more = m[2] ? +m[2].replace(/\s/g, '') : 0; if (name === 'start') return shot.start + more; if (name === 'end') return shot.end + more; if (/^[^:]+:./.test(name)) { const [l, w] = name.split(/:(.*)/), at = known[`${l}:${bare(w)}`]; if (at === undefined) throw new Error(`staging, shot "${shot.id}": the word "${w}" is not in ${l}`); return at + more; }
      if (!(name in known)) throw new Error(`staging, shot "${shot.id}": no mark or line called "${name}"`); return known[name] + more;
    };
    stage.when = (x, id) => when(x, T.shot(id));
    const timed = (cues, shot) => list(cues).flat(Infinity).map(c => ({ ...c, t: Math.max(shot.start, Math.min(when(c.at, shot), shot.end)) })).sort((a, b) => a.t - b.t);

    const last = (track, t) => { let i = 0; while (i + 1 < track.length && track[i + 1].t <= t + 1e-6) i++; return i; };
    const bodyOf = id => { const a = actors[id]; return a && { tall: a.tall, R: a.plan.R * (a.plan.snug || 1) * a.scale.x, headY: a.plan.headY * a.scale.x, thing: a.plan.kind === 'thing', hip: a.plan.hip * a.scale.x, torso: a.plan.torso * a.scale.x, wide: a.plan.kind === 'thing' ? a.plan.torso * 2 * a.scale.x : Math.max(a.plan.wide * 2.5, a.plan.R * 2) * a.scale.x }; };
    // ---------------------------------------------------------- nobody stands inside the furniture
    const SEATED = /chair|couch|sofa|bench|stool|throne|(^|_)bed(_|$)/, SEATS = ['chair', 'stool', 'armchair', 'sofa', 'bed', 'bench', 'box', 'crate', 'rock', 'gift', 'books'], OPEN = ['door', 'car', 'rocket', 'house', 'building', 'shop', 'bush', 'cloud', 'sun', 'moon', 'planet'];
    /** The nearest free place to the one that was asked for. `through: true` on a cue leaves it alone. */
    function free(pos, id, S, pose, t, jump, seat) {
      const b = bodyOf(id), sits = pose === 'sit' || pose === 'lie', y = (pos.length > 2 ? pos[1] : 0) + (sits && seat ? seat : 0), r = b.wide * (b.thing ? .46 : sits ? .55 : .26), back = (S.set.back ?? -Infinity) + r; let x = pos[0], z = pos.at(-1);
      const solid = Object.entries(S.set.props).filter(([k, g]) => { const told = list(S.p.props?.[k]).flat(Infinity), hidden = S.hidden.has(k); return g.box && !g.flat && !(g.body?.parts && Math.max(g.box.max.x - g.box.min.x, g.box.max.z - g.box.min.z) > 4) && !OPEN.includes(g.kind) && !(sits && (SEATS.includes(g.kind) || SEATED.test(g.kind))) && g.box.min.y < .5 && g.box.max.y > y + .12 && !told.some(c => c.held !== undefined || c.pos || c.to || ['walk', 'run', 'swim', 'fly', 'move'].some(w => c[w] !== undefined)) && (!hidden || told.some(c => c.show)); }).map(([, g]) => g.box);
      const hits = (X, Z) => solid.filter(B => X > B.min.x - r + .01 && X < B.max.x + r - .01 && Z > B.min.z - r + .01 && Z < B.max.z + r - .01);
      if (hits(x, z).length) {
        const ways = [[x, z]]; for (const B of solid) for (const X of [B.min.x - r, x, B.max.x + r]) for (const Z of [B.min.z - r, z, B.max.z + r]) ways.push([X, Z]);
        const best = ways.filter(([X, Z]) => Z >= Math.min(back, z) && !hits(X, Z).length).sort((p, q) => Math.hypot(p[0] - x, p[1] - z) - Math.hypot(q[0] - x, q[1] - z))[0]; if (best && Math.hypot(best[0] - x, best[1] - z) < 1.6) [x, z] = best;
      }
      if (jump && !sits) for (const [other, track] of Object.entries(S.actors)) { if (other === id) continue; const o = path(track, t).at, need = (b.wide + bodyOf(other).wide) * .33, d = Math.hypot(x - o[0], z - o[2]); if (d < need && Math.abs(o[1] - y) < .3) { const side = x - o[0] || 1, X = o[0] + Math.sign(side) * Math.sqrt(Math.max(0, need ** 2 - (z - o[2]) ** 2)); if (!hits(X, z).length) x = X; } }
      return pos.length > 2 ? [x, y, z] : [x, z];
    }
    // ---------------------------------------------------------- every shot becomes tracks
    const cited = new Set(), carry = {}, shots = {}; let lastSet = Object.keys(sets)[0], lastLight = null;
    for (const s of T.shots) {
      const p = plan.shots?.[s.id] || {}, name = p.set || lastSet, set = sets[name]; if (!set) throw new Error(`staging, shot "${s.id}": no set called "${name}"`); lastSet = name;
      const lights = timed(Array.isArray(p.light) ? p.light : [{ light: p.light || plan.sets[name].light || lastLight || 'day' }], s); lastLight = lights.at(-1).light;
      const S = shots[s.id] = { ...s, p, set, setName: name, hidden: new Set((plan.sets[name].props || []).filter(q => q.show === false).map(q => q.id)), lights, actors: {}, props: {}, graphics: timed(p.graphics, s).map(g => ({ ...g, from: g.t, to: g.until !== undefined ? when(g.until, s) : s.end })), powers: timed(p.powers, s).map(c => ({ ...c, until: c.until !== undefined ? when(c.until, s) : undefined })), tints: timed(typeof p.tint === 'string' ? { color: p.tint } : p.tint, s).map(c => ({ ...c, to: c.until !== undefined ? when(c.until, s) : s.end + 9 })) };
      // A source is read once; after that it is only in the way.
      S.graphics = S.graphics.filter(g => g.kind !== 'source' || (cited.has(g.text) ? false : cited.add(g.text))).map(g => g.kind === 'source' ? { ...g, to: Math.min(g.to, g.from + 3.4) } : g);
      const said = T.lines.filter(l => l.shot === s.id);
      for (const [id, raw] of Object.entries(p.actors || {})) {
        if (!actors[id]) throw new Error(`staging, shot "${s.id}": no actor called "${id}"`);
        const cues = timed(raw, s), A = actors[id], was = carry[id] && { ...carry[id] }; if (was && was.set !== name) { was.pose = 'stand'; delete was.seat; } // the chair stayed in the other room
        const k = { pos: [0, 0], face: 'camera', pose: 'stand', mood: 'neutral', ...was, set: name }, track = { pos: [], face: [], pose: [], mood: [], look: [], do: [], show: [], odd: [] };
        for (const c of cues) {
          const first = c.t <= s.start + 1e-4;
          if (!c.pose && k.pose !== 'stand' && (c.walk || c.run || (c.pos && (Math.abs(c.pos[0] - k.pos[0]) > .05 || Math.abs(c.pos.at(-1) - k.pos.at(-1)) > .05)))) { track.pose.push({ t: c.t, v: 'stand' }); k.pose = 'stand'; delete k.seat; }
          const pose = c.pose ?? k.pose, clear = (at, jump) => c.through || typeof at[0] !== 'number' ? at : free(at, id, S, pose, c.t, jump, c.seat ?? k.seat);
          if (c.pos) { k.pos = clear(c.pos, true); track.pos.push({ t: c.t, to: k.pos, jump: true }); }
          if (c.walk || c.run || c.glide) { const path = clear(c.walk || c.run || c.glide), from = k.pos, d = Math.hypot(path[0] - from[0], path.at(-1) - from.at(-1)), pace = A.tall * (c.run ? 1.9 : .72), over = typeof c.over === 'string' ? when(c.over, s) - c.t : c.over ?? Math.max(.4, d / pace); track.pos.push({ t: c.t, from, to: path, over: Math.max(.1, over), d, how: c.walk ? 'walk' : c.run ? 'run' : 'glide' }); k.pos = path; }
          if (c.face !== undefined) { track.face.push({ t: c.t, v: c.face }); k.face = c.face; } if (c.pose) { track.pose.push({ t: c.t, v: c.pose, seat: c.seat }); k.pose = c.pose; k.seat = c.seat; }
          if (c.mood) { track.mood.push({ t: c.t, v: c.mood }); k.mood = c.mood; } if (c.look !== undefined) track.look.push({ t: c.t, v: c.look });
          if (ODDLY.some(q => c[q] !== undefined)) { if (!A.odd) throw new Error(`staging, shot "${s.id}": only an actor of kind "anomaly" can ${ODDLY.filter(q => c[q] !== undefined).join(', ')}; "${id}" is not one`); const odd = { ...k.odd }; if (c.stretch !== undefined) { odd.neck = c.stretch; odd.over = c.lean ?? null; } if (c.jaw !== undefined) odd.jaw = c.jaw; if (c.grin !== undefined) odd.smile = c.grin; if (c.bend !== undefined) odd.bend = c.bend; track.odd.push({ t: c.t, v: odd, over: typeof c.over === 'string' ? when(c.over, s) - c.t : c.over ?? (first ? 0 : 1.6) }); k.odd = odd; }
          if (c.show !== undefined) track.show.push({ t: c.t, v: c.show });
          for (const g of list(c.do)) { const o = typeof g === 'string' ? { name: g } : g; if (!GESTURES[o.name]) throw new Error(`staging, shot "${s.id}": no gesture called "${o.name}"; there are: ${Object.keys(GESTURES).join(', ')}`); track.do.push({ ...pickTarget(c), ...o, t: c.t, end: o.until !== undefined ? when(o.until, s) : c.until !== undefined ? when(c.until, s) : null, hold: o.hold ?? c.hold }); }
          if (first) { /* a cut hides the change */ }
        }
        for (const key of ['pos', 'face', 'pose', 'mood']) if (!track[key].length || track[key][0].t > s.start + 1e-4) track[key].unshift(key === 'pos' ? { t: s.start, to: was?.pos ?? (track.pos[0]?.from || [0, 0]), jump: true } : { t: s.start, v: was?.[key] ?? { face: 'camera', pose: 'stand', mood: 'neutral' }[key], seat: was?.seat });
        // The voice moves the face: every line brings its own feeling unless the plan says otherwise at that moment.
        for (const l of said) if (l.speaker === id && !track.mood.some(m => Math.abs(m.t - l.start) < .3)) track.mood.push({ t: Math.max(s.start, l.start - .12), v: l.emotion });
        // Whoever tells the film is seen telling it. What they felt that day is up to the plan; if it says nothing in this shot, the voice decides.
        if (!cues.some(c => c.mood)) for (const l of said) if (l.over && l.voice === id && !track.mood.some(m => Math.abs(m.t - l.start) < .3 && m.t > s.start + 1e-4)) track.mood.push({ t: Math.max(s.start, l.start - .12), v: l.emotion });
        if (!track.look.length) for (const l of said) track.look.push({ t: Math.max(s.start, l.start - .1), v: l.speaker === id || !p.actors[l.speaker] ? null : l.speaker });
        track.mood.sort((a, b) => a.t - b.t); track.look.sort((a, b) => a.t - b.t); track.do.forEach((g, i) => { const next = track.do[i + 1]; g.end ??= g.hold ? (next ? next.t : s.end + 1) : g.t + (g.over ?? 1.35); });
        if (was?.odd && !(track.odd[0]?.t <= s.start + 1e-4)) track.odd.unshift({ t: s.start, v: was.odd, over: 0 });
        S.actors[id] = track; carry[id] = k; track.S = S; track.tall = A.tall;
      }
      for (const [id, raw] of Object.entries(p.props || {})) { if (!set.props[id]) throw new Error(`staging, shot "${s.id}": set "${name}" has no prop "${id}"; it has: ${Object.keys(set.props).join(', ')}`); S.props[id] = timed(raw, s); }
      S.camera = timed(p.camera ?? { on: Object.keys(p.actors || {})[0] ?? Object.keys(set.props)[0] ?? [0, 1, 0] }, s); if (S.camera[0].t > s.start) S.camera[0].t = s.start;
      // A picture needs time to be seen: a cue that would last too short gives its time to the one before it. `quick` keeps it.
      const seen = T.told ? 1.2 : .7;
      for (let i = S.camera.length - 1; i > 0; i--) if ((S.camera[i + 1]?.t ?? s.end) - S.camera[i].t < seen && !S.camera[i].quick) S.camera.splice(i, 1);
      if (S.camera[1] && S.camera[1].t - s.start < (T.told ? 1 : .5) && !S.camera[0].quick) { S.camera.shift(); S.camera[0].t = s.start; delete S.camera[0].glide; }
      if (T.told) for (const c of S.camera) if (!c.move && !c.glide) c.move = 'push';   // a film that is told never stands still, unless asked to
      S.camera.forEach((c, i) => { c.end = S.camera[i + 1]?.t ?? s.end; if (i && !c.glide) cuts.push(c.t); });
    }
    /** How far something that is not a person has gone by now: neck, jaw, grin, elbows, and over whom it hangs. */
    function oddAt(S, id, t) {
      const st = { ...ODD, lean: 0 }, who = x => { if (!x) return null; const b = bodyOf(x), p = b && S.actors[x] && place(S.actors[x], t).at; return p ? [p[0], p[1] + b.headY * (S.actors[x].pose[last(S.actors[x].pose, t)].v === 'sit' ? .82 : 1), p[2]] : null; }; let smile = null;
      for (const c of S.actors[id].odd) { if (c.t > t + 1e-6) break; const e = c.over ? ease.inOut(clamp((t - c.t) / c.over)) : 1; for (const n of ['neck', 'jaw', 'bend']) st[n] = lerp(st[n], c.v[n] ?? 0, e); const own = actors[id].smile; smile = lerp(smile ?? own, c.v.smile ?? own, e); const to = who(c.v.over); st.lean = lerp(st.lean, to ? 1 : 0, e); if (to) st.to = to; }
      st.smile = smile; return st;
    }
    // ---------------------------------------------------------- clocks
    // A clock shows what the story says: `time` on the prop or in a cue, or else a label such as "3:04" on it. It keeps that until told otherwise.
    const minutes = x => { const m = /(\d{1,2})[:.](\d\d)/.exec(String(x ?? '')); return m ? (+m[1] % 12) * 60 + +m[2] : null; }, hours = {};
    for (const s of T.shots) { const S = shots[s.id]; for (const id in S.set.props) { if (S.set.props[id].kind !== 'clock') continue;
      const key = S.setName + '/' + id, told = (S.props[id] || []).filter(c => minutes(c.time) !== null).map(c => ({ t: c.t, m: minutes(c.time), over: c.over ?? .3 })), read = S.graphics.filter(g => g.kind === 'label' && g.on === id && minutes(g.text) !== null).map(g => ({ t: g.from, m: minutes(g.text), over: .3 }));
      (hours[key] ||= []).push(...(told.length ? told : read)); } }
    const everSaid = Object.values(hours).flat().sort((a, b) => a.t - b.t);
    function clockAt(S, id, t) {
      const own = minutes(plan.sets[S.setName].props?.find(q => q.id === id)?.time), list = hours[S.setName + '/' + id]?.length ? hours[S.setName + '/' + id] : own === null ? everSaid : []; if (!list.length) return own;
      const now = list.findLast(c => c.t <= t); if (!now) return own ?? list[0].m; const i = list.indexOf(now), was = i ? list[i - 1].m : own ?? now.m; return was + (((now.m - was) % 720) + 720) % 720 * ease.inOut(clamp((t - now.t) / now.over));
    }
    function pickTarget(c) { return c.target !== undefined ? { target: c.target } : {}; }

    // ---------------------------------------------------------- where things are at t
    /** The solid parts of the big made things of a shot: a stair, a slope, a volcano. What is carried or moved about is no ground. */
    const home = {}; scene.updateMatrixWorld(true);
    function solidOf(S) {
      const all = home[S.setName] ||= Object.entries(S.set.props).flatMap(([id, g]) => { const out = []; if (g.body?.parts) g.traverse(m => { if (m.solid) out.push({ id, m, box: new THREE.Box3().setFromObject(m) }); }); return out; });
      return S.solid ||= all.filter(({ id }) => !S.hidden.has(id) && !(S.props[id] || []).some(c => c.pos || c.move || c.held !== undefined));
    }
    function place(track, t) {
      const p = path(track, t), i = last(track.pose, t), S = track.S; if (track.pose[i].v === 'sit' || p.at[1] < -.5 || track.free) return p;
      const y = footing(solidOf(S), p.at, track.tall * .8); if (y !== null) p.at[1] = y; return p;
    }
    function path(track, t) {
      const e = track.pos[last(track.pos, t)], v3 = p => p.length > 2 ? [...p] : [p[0], 0, p[1]]; if (e.jump) return { at: v3(e.to), w: 0, d: 0, dir: null };
      const u = clamp((t - e.t) / e.over), k = e.over > .9 ? lerp(u, ease.soft(u), .6) : ease.soft(u), a = v3(e.from), b = v3(e.to), dir = Math.atan2(b[0] - a[0], b[2] - a[2]), edge = Math.min(.28, e.over * .3);
      return { at: a.map((x, i) => lerp(x, b[i], k)), d: e.d * k, w: e.how === 'glide' ? 0 : between(t, e.t, e.t + e.over, edge, edge) * (u < 1 ? 1 : 0), run: e.how === 'run', dir, turn: between(t, e.t - .05, e.t + e.over + .1, .25, .3), moving: u < 1 };
    }
    /** Where a held prop is. The hand is only placed while drawing, so draw() runs once more when the camera follows one. */
    const palms = new Map(), laid = new Map();   // laid: where the head is of somebody who lies down, which only drawing them tells
    function inHand(S, id, t) {
      const held = (S.props[id] || []).filter(c => c.t <= t && c.held !== undefined).at(-1)?.held; if (!held) return null; const at = palms.get(id); if (at && at.t === t) return at.at;
      const who = String(held).split('.')[0], b = bodyOf(who), p = b && S.actors[who] && place(S.actors[who], t).at; return p ? [p[0], p[1] + b.tall * .5, p[2] + .15] : null;
    }
    const _part = new THREE.Box3();
    /** The space a subject takes up: centre x, z, feet, top, and where its face is. */
    function bounds(id, S, t, size = 'full') {
      if (id === 'place') { const k = S.set.kind, z = k === 'land' ? (plan.sets[S.setName].town === false ? -4 : -14) : k === 'hall' ? -5 : 0; return { x: 0, z, low: 0, top: k === 'land' ? 8 : 3, face: k === 'land' ? 4 : 1.4, R: 2, wide: k === 'land' ? 24 : k === 'hall' ? 5 : 2.8 }; }
      if (Array.isArray(id)) return { x: id[0], z: id.at(-1), low: id.length > 2 ? id[1] - .25 : 0, top: id.length > 2 ? id[1] + .25 : .5, face: id.length > 2 ? id[1] : .3, R: .15, wide: .5 };
      const base = String(id).split('.')[0]; if (actors[base]) { const b = bodyOf(base), p = S.actors[base] ? place(S.actors[base], t) : { at: [0, 0, 0] }, track = S.actors[base], q = track ? track.pose[last(track.pose, t)] : { v: 'stand' }, drop = { sit: b.thing ? b.hip - .05 * actors[base].scale.x - (q.seat ?? b.hip) : b.hip - (q.seat ?? b.hip * .56) - b.torso * .55, crouch: .2 * b.tall, lie: .75 * b.tall }[q.v] || 0, flat = q.v === 'lie' && laid.get(base); if (flat && flat.t === t) { const i = last(track.pose, t), since = i ? t - track.pose[i].t : 9, u = track.pose[i - 1]?.v === 'lie' ? 1 : ease.soft(clamp(since / .6)), up = { x: p.at[0], z: p.at[2], low: p.at[1], top: p.at[1] + b.tall, face: p.at[1] + b.headY, R: b.R, wide: b.wide }, fall = o => (Object.keys(up).forEach(k => { o[k] = lerp(up[k], o[k], u); }), o), near2 = ['insert', 'face', 'close'].includes(size), h = flat.at; return fall({ x: near2 ? h[0] : (h[0] + p.at[0]) / 2, z: near2 ? h[2] : (h[2] + p.at[2]) / 2, low: h[1] - b.R, top: h[1] + b.R, face: h[1], R: b.R, wide: near2 ? b.R * 2 : Math.max(b.wide, b.tall), actor: base, thing: b.thing }); } const box = { x: p.at[0], z: p.at[2], low: p.at[1] + Math.max(0, -drop), top: p.at[1] + b.tall - drop, face: p.at[1] + b.headY - drop, R: b.R, wide: b.wide, actor: base, thing: b.thing }; if (!actors[base].odd || !track?.odd.length) return box; const st = oddAt(S, base, t); if (st.neck < .01) return box; const from = new THREE.Vector3(box.x, box.face, box.z), h = craned(from, st, b.R), close = ['insert', 'face', 'close', 'medium'].includes(size), rise = h.y - from.y; return { ...box, x: close ? h.x : (h.x + box.x) / 2, z: close ? h.z : (h.z + box.z) / 2, low: close ? box.low + rise : box.low, top: Math.max(box.top, box.top + rise), face: h.y, wide: Math.max(box.wide, close ? 0 : Math.abs(h.x - from.x) + box.wide) }; }
      const crowd = S.set.props[base]?.body?.front, part = S.set.props[base]?.body?.parts?.[String(id).split('.')[1]];
      if (crowd && ['face', 'close', 'medium'].includes(size)) { const g = S.set.props[base], q = crowd(), a = g.rotation.y, x = g.position.x + q.x * Math.cos(a) + q.z * Math.sin(a), z = g.position.z - q.x * Math.sin(a) + q.z * Math.cos(a), h = q.tall; return { x, z, low: g.position.y, top: g.position.y + h, face: g.position.y + h * .84, R: .15 * h, wide: .56 * h, actor: 'one of ' + base, person: true }; }
      if (part) { const b = _part.setFromObject(part), c = new THREE.Vector3(), n = new THREE.Vector3(); b.getCenter(c); b.getSize(n); return { x: c.x, z: c.z, low: b.min.y, top: b.max.y, face: c.y, R: Math.max(n.y, n.x) * .4, wide: n.x, prop: base }; }
      const prop = S.set.props[base], hand = prop && inHand(S, base, t), tall = prop?.tall ?? .2; if (hand) return { x: hand[0], z: hand[2], low: hand[1] - Math.max(.17, tall * .6), top: hand[1] + Math.max(.17, tall * .6), face: hand[1], R: tall * .4, wide: Math.max(tall, .2), prop: base };
      if (!prop) throw new Error(`staging, shot "${S.id}": the camera or an actor looks at "${id}", which is not in this shot or set`);
      const alive = !prop.body?.many && prop.body?.alive; if (alive) { // an animal has a face, and it may be anywhere by now
        const h = alive.head(), q = h.at.multiplyScalar(prop.body.scale.x).applyAxisAngle(THREE.Object3D.DEFAULT_UP, prop.rotation.y).add(prop.position), R = h.R * prop.body.scale.x, y = prop.position.y, a = prop.rotation.y, wide = Math.abs(Math.sin(a)) * alive.length + Math.abs(Math.cos(a)) * alive.wide;
        return ['face', 'close', 'insert'].includes(size) ? { x: q.x, z: q.z, low: q.y - R * 1.2, top: q.y + R * 1.2, face: q.y, R, wide: R * 2.4, prop: base } : { x: prop.position.x, z: prop.position.z, low: y, top: y + prop.tall, face: q.y, R: Math.max(prop.tall, wide) * .4, wide, prop: base };
      }
      const c = new THREE.Vector3(), n = new THREE.Vector3(); prop.box.getCenter(c); prop.box.getSize(n); const move = prop.position.clone().sub(prop.home.pos); return { x: c.x + move.x, z: c.z + move.z, low: prop.box.min.y + move.y, top: prop.box.max.y + move.y, face: c.y + move.y, R: Math.max(n.y, n.x) * .4, wide: n.x, prop: base };
    }
    function spot(id, S, t) { if (Array.isArray(id)) return id.length > 2 ? id : [id[0], .5, id[1]]; const b = bounds(id, S, t); return [b.x, String(id).endsWith('.feet') ? b.low : b.face, b.z]; }

    // ---------------------------------------------------------- camera
    const VERT = tallFrame ? { insert: 1.9, face: 2.7, close: 4.0, medium: 1.12, full: 1.75, wide: 2.9, vast: 5.5, aerial: 1 } : { insert: 1.4, face: 1.6, close: 2.5, medium: .74, full: 1.28, wide: 2.1, vast: 4.2, aerial: 1 };
    /** Past somebody, or something, that is near and soft at the edge of the picture. Null if they stand too close together for it. */
    function shoulder(c, a, S, t, V, aspect, bend) {
      const id = String(c.past).split('.')[0]; if (!S.actors[id] && !S.set.props[id]) return null; const b = bounds(id, S, t), gap = Math.hypot(b.x - a.x, b.z - a.z); if (gap < .55) return null;
      const dx = (b.x - a.x) / gap, dz = (b.z - a.z) / gap, back = Math.min(b.wide, 1.4) * 1.5 + .4, D = gap + back, lens = clamp(2 * Math.atan(V / 2 / D) / RAD, 15, 62), half = Math.tan(lens * RAD / 2) * aspect * back;
      const side = (c.side === 'left' ? -1 : 1) * (half * .26 + Math.min(b.wide, 1.4) * .5) + bend / 60, y = Math.max(.12, (S.actors[id] ? b.face : lerp(b.low, b.top, .8)) + ({ worm: -.7, low: -.4, high: .45, bird: .8 }[c.height] || 0));
      return { lens, D, from: [b.x + dx * back + dz * side, y, b.z + dz * back - dx * side] };
    }
    function shootFrom(c, S, t, bend = c.bend || 0) {
      const who = list(Array.isArray(c.on) && typeof c.on[0] === 'number' ? [c.on] : c.on ?? Object.keys(S.actors)[0] ?? [[0, .8, 0]]), one0 = who.length === 1, size = c.size || (one0 ? 'medium' : 'full'), all = who.map(id => bounds(id, S, t, size)), one = one0 ? all[0] : null;
      if (!(size in VERT)) throw new Error(`staging, shot "${S.id}": camera size "${size}"; there are: ${SIZES.join(', ')}`);
      const x0 = Math.min(...all.map(b => b.x - b.wide / 2)), x1 = Math.max(...all.map(b => b.x + b.wide / 2)), low = Math.min(...all.map(b => b.low)), top = Math.max(...all.map(b => b.top)), H = top - low, z = all.reduce((s, b) => s + b.z, 0) / all.length, tight = ['insert', 'face', 'close'].includes(size), thing = one && (one.thing || one.prop || !one.actor);
      const huge = thing && Math.max(H, x1 - x0) > 9;   // nobody can step back far enough from a mountain: it fills the picture, and may run out of it
      let V = huge ? Math.max(H, (x1 - x0) * (H < (x1 - x0) * .3 ? 1.5 : .55)) * ({ insert: .5, face: .6, close: .7, medium: .95, full: 1.35, wide: 1.6, vast: 2, aerial: 1 }[size]) : size === 'insert' || thing ? H * ({ insert: VERT.insert, face: 1.5, close: 1.75, medium: 2.3, full: 2.7, wide: 4.2, vast: 8, aerial: 1 }[size]) * (tallFrame ? 1 : .72) : tight ? 2 * (one || all[0]).R * VERT[size] : H * VERT[size];
      if (!huge) V = Math.max(V, (x1 - x0) * (one ? (tight && !thing ? .72 : 1.12) : 1.14) / aspect * (size === 'wide' ? 1.15 : 1)); const across = c.across ?? (size === 'aerial' ? 42 : null); if (across) V = across / aspect; let cy;
      if (tight && !thing) cy = (one || all[0]).face - V * (tallFrame ? .075 : .02); else if (size === 'medium' && !thing) cy = top - V * (tallFrame ? .30 : .41); else cy = low + H * .5 - V * (tallFrame ? .045 : -.0);
      // Seen from low down, a floor is nothing: people stand in the lower third and the town and the sky have the rest.
      if (tallFrame && !thing && ['wide', 'vast'].includes(size) && low < .4 && ['low', 'worm', 'eye', undefined].includes(c.height)) cy = Math.max(cy, low + V * (c.height === 'low' || c.height === 'worm' ? .27 : .20));
      if (tallFrame && low < .1 && top < .55) cy = low + H * .5 + V * .07;   // something on the floor sits low in a tall frame, with the room above it
      const fov = c.fov ?? (tallFrame ? 40 : 27); let D = V / 2 / Math.tan(fov * RAD / 2), angle = (c.angle ?? (one?.actor && !thing ? 12 : 0)) + bend, up = typeof c.height === 'number' ? c.height : HEIGHTS[c.height ?? (size === 'aerial' ? 'bird' : 'eye')], cx = (x0 + x1) / 2, roll = (c.roll ?? 0) * RAD; if (up === undefined) throw new Error(`staging, shot "${S.id}": camera height "${c.height}"; there are: ${Object.keys(HEIGHTS).join(', ')}`);
      let lens = fov;
      if (c.behind) { // somebody small with something huge at their back: low, wide, from the far side
        const b = bounds(c.behind, S, t), a = one || all[0]; lens = c.fov ?? 58; V = Math.max(V, (a.top - a.low) * 2.5); D = V / 2 / Math.tan(lens * RAD / 2); angle = Math.atan2(a.x - b.x, a.z - b.z) / RAD + (c.angle ?? 0) * .5 + bend; up = typeof c.height === 'number' ? c.height : HEIGHTS[c.height ?? 'low']; cy = a.low + V * .30 + Math.min(V * .10, b.top * .02);
      }
      const over = one && c.past !== undefined && !Array.isArray(c.past) ? shoulder(c, one, S, t, V, aspect, bend) : null; if (over) { lens = over.lens; D = over.D; }
      const u = clamp((t - c.t) / Math.max(.2, c.end - c.t)), p = ease.soft(u), k = c.amount ?? 1; if (c.move && !MOVES.includes(c.move)) throw new Error(`staging, shot "${S.id}": camera move "${c.move}"; there are: ${MOVES.join(', ')}`);
      if (c.move === 'push') D *= 1 - .20 * k * p; if (c.move === 'pull') D *= .78 + .30 * k * p; if (c.move === 'orbit') angle += (p - .5) * 26 * k; if (c.move === 'drift') cx += (u - .5) * V * .12 * k; if (c.move === 'rise') up += 16 * k * p; if (c.move === 'crash') D *= lerp(1 + .9 * k, 1, ease.snap(clamp((t - c.t) / .45))); if (c.move === 'whip') angle += (1 - ease.snap(clamp((t - c.t) / .35))) * 70 * k;
      if (c.move === 'jolt') D *= 1 + .62 * k * (1 - [0, .3, .6].reduce((s, at) => s + ease.snap(clamp((t - c.t - at) / .1)), 0) / 3);   // closer, closer, closer: three knocks
      if (c.move === 'vertigo') { const size0 = D * Math.tan(lens * RAD / 2); lens = lerp(lens * .6, Math.min(80, lens * 2), ease.inOut(u) * Math.min(1, k)); D = size0 / Math.tan(lens * RAD / 2); }   // they stay as big, the world runs away
      const a = angle * RAD, e = up * RAD, at = [cx + (c.offset?.[0] ?? 0), cy + (c.offset?.[1] ?? 0), z], from = [at[0] + Math.sin(a) * Math.cos(e) * D, Math.max(.07, at[1] + Math.sin(e) * D), at[2] + Math.cos(a) * Math.cos(e) * D];
      const mine = [one ? one.x : cx, one ? one.face : cy, (one || all[0]).z + (one && one.actor ? one.R * .7 : 0)]; let sharp = mine;
      if (over) { from.splice(0, 3, ...over.from); if (c.move !== 'vertigo') lens = clamp(lens * D / over.D, 9, 70); }   // held behind a shoulder: what moves is the lens
      if (c.move === 'rack') { const b = spot(c.past ?? c.focus ?? mine, S, t), q = ease.inOut(clamp((u - .3) / Math.min(.4, .5 / Math.max(.5, c.end - c.t)))); sharp = mine.map((x, i) => lerp(b[i], x, q)); }
      return { at, from, fov: lens, roll, D, focus: sharp, aperture: c.blur ?? (c.move === 'rack' ? 24 : over ? 13 : null) ?? (across && across > 9 ? 0 : null) ?? ({ insert: 12, face: 15, close: 12, medium: 8, full: 5, wide: 2.5, vast: 0, aerial: 0 }[size]) * (tallFrame ? 1 : .8), all, size, V };
    }
    function camAt(S, t) {
      const i = last(S.camera, t), c = S.camera[i], now = shootFrom(c, S, t); if (!i || !c.glide) return { now, c };
      const g = typeof c.glide === 'number' ? c.glide : .9, u = ease.inOut(clamp((t - c.t) / g)); if (u >= 1) return { now, c }; const was = shootFrom(S.camera[i - 1], S, t), m = k => Array.isArray(now[k]) ? now[k].map((x, j) => lerp(was[k][j], x, u)) : lerp(was[k], now[k], u); return { now: { ...now, at: m('at'), from: m('from'), fov: m('fov'), roll: m('roll'), focus: m('focus'), aperture: m('aperture') }, c };
    }

    // ---------------------------------------------------------- what hands do by themselves
    const beats = new Map(T.lines.map(l => [l, beatsOf(l)]));
    /** Hands come up a little before the voice, stay up between lines that follow each other, and beat on the words. */
    function speech(id, S, t) {
      let speak = 0; const near = []; for (const l of T.lines) { if (l.shot !== S.id || l.speaker !== id || t < l.start - .6 || t > l.end + .9) continue; speak = Math.max(speak, between(t, l.start - .3, l.end + .75, .5, .6)); for (const b of beats.get(l)) if (Math.abs(t - b.at) < .6) near.push({ u: t - b.at, a: b.a }); }
      return { speak, beats: near };
    }
    /** A thing that is held brings the hands to it: one hand for something small, both for something wide. */
    const handsFor = (held, g) => { const [who, side] = String(held).split('.'); return { who, side: side ?? (g.box && g.box.max.x - g.box.min.x > .34 ? 'both' : 'right') }; };
    function carrying(id, S, t) {
      const out = { wide: 0 }; let any = false; for (const [k, cues] of Object.entries(S.props)) { const g = S.set.props[k], now = cues.filter(c => c.t <= t && c.held !== undefined).at(-1); if (!now?.held || !g) continue; const { who, side } = handsFor(now.held, g); if (who !== id || side === 'head') continue;
        const w = now.t <= S.start + .05 ? 1 : ease.soft(clamp((t - now.t) / .5)); any = true; out.wide = Math.max(out.wide, (g.box.max.x - g.box.min.x) / actors[id].scale.x); for (const n of side === 'both' ? ['L', 'R'] : side === 'left' ? ['L'] : ['R']) out[n] = Math.max(out[n] || 0, w); }
      return any ? out : null;
    }

    // ---------------------------------------------------------- one frame
    const aim = (v, at, cam, S, t, dflt) => {
      if (typeof v === 'number') return v * RAD; const to = p => Math.atan2(p[0] - at[0], p[2] - at[2]);
      if (v === 'camera') { const a = to(cam.from); return a * .8; } if (v === 'front') return 0; if (v === 'left') return -62 * RAD; if (v === 'right') return 62 * RAD; if (v === 'away' || v === 'back') return Math.PI;
      return to(spot(v, S, t)) * 1;
    };
    const gazeAt = (v, id, me, cam, S, t, facing) => {
      const far = (yaw, y) => [me[0] + Math.sin(facing + yaw) * 3, me[1] + y, me[2] + Math.cos(facing + yaw) * 3];
      if (v === null || v === undefined || v === 'camera') return cam.from; if (Array.isArray(v)) return v.length > 2 ? v : [v[0], .02, v[1]];
      const fixed = { up: far(0, 1.7), down: far(0, -1.9), left: [me[0] - 4, me[1], me[2] + 1.6], right: [me[0] + 4, me[1], me[2] + 1.6], away: far(1.1, -.4), front: far(0, 0), ahead: far(0, 0) }[v]; return fixed || spot(v, S, t);
    };
    /** What a crowd feels, does and looks at: the last cue for each, and from the shot before until told otherwise. */
    function crowdAt(S, id, p, t) {
      const own = plan.sets[S.setName].props.find(q => q.id === id) || {}, cues = (S.props[id] || []).filter(c => c.t <= t), of = k => cues.filter(c => c[k] !== undefined), moods = of('mood'), m = moods.at(-1), d = of('doing').at(-1), f = of('face').at(-1)?.face ?? own.face ?? 0, was = m ? moods.at(-2)?.mood ?? own.mood ?? 'neutral' : undefined;
      const mood = m?.mood ?? own.mood ?? 'neutral', doing = d?.doing ?? own.doing ?? 'stand'; if (!FEEL[mood]) throw new Error(`crowd "${id}": no mood "${mood}"`); if (!DOING.includes(doing)) throw new Error(`crowd "${id}": cannot be doing "${doing}"; there are: ${DOING.join(', ')}`);
      const at = f === 'camera' ? null : Array.isArray(f) ? [f[0], f.at(-1)] : typeof f === 'string' && !['front', 'left', 'right', 'away', 'back'].includes(f) ? (b => [b.x, b.z])(bounds(f, S, t)) : { front: 0, left: -Math.PI / 2, right: Math.PI / 2, away: Math.PI, back: Math.PI }[f] ?? f * RAD, eye = at ?? (q => [q.from[0], q.from[2]])(camAt(S, t).now), turn = p.home.turn;
      const aim = typeof eye === 'number' ? eye - turn : ((x, z) => [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)])(eye[0] - p.home.pos.x, eye[1] - p.home.pos.z);
      return { t, mood, was, blend: m ? ease.soft(clamp((t - m.t) / .3)) : 1, doing, since: d?.t ?? 0, aim };
    }
    /** What an animal has to know about the shot it is in. */
    function wild(S, t, p) {
      const ahead = at => [at?.[0] ?? 0, 1.5, (at?.at(-1) ?? 0) + 6], off = { up: [0, 4, 3], down: [0, 0, 2], left: [-4, 1, 1.6], right: [4, 1, 1.6], away: [1, 1, -4], back: [0, 1, -5] }, to = (v, at) => v === 'camera' || v === 'front' ? ahead(at) : off[v] ? off[v].map((x, i) => x + (i === 1 ? 0 : at[i])) : spot(v, S, t);
      return { home: { at: p.home.pos.toArray(), turn: p.home.turn }, start: S.start, end: S.end, when: x => when(x, S), spot: v => to(v, p.position.toArray()),
        face: (v, at) => typeof v === 'number' ? v * RAD : { camera: 0, front: 0, left: -62 * RAD, right: 62 * RAD, away: Math.PI, back: Math.PI }[v] ?? (q => Math.atan2(q[0] - at[0], q[2] - at.at(-1)))(spot(v, S, t)) };
    }
    let current = null;
    function draw(t, again = 0) {
      if (!again) { palms.clear(); laid.clear(); }
      const s = T.shotAt(t), S = shots[s.id]; current = S; for (const k in sets) sets[k].show(sets[k] === S.set); for (const k in actors) actors[k].visible = k in S.actors; stage.props = S.set.props; stage.set = S.set;
      const li = last(S.lights, t), L = S.lights[li], prev = S.lights[li - 1], subject = S.camera[last(S.camera, t)];
      // props first, so that people can look at and reach them
      for (const [id, p] of Object.entries(S.set.props)) {
        p.position.copy(p.home.pos); p.rotation.set(0, p.home.turn, 0); p.scale.setScalar(p.home.size); p.visible = plan.sets[S.setName].props?.find(q => q.id === id)?.show !== false; p.held = null; p.key = id; p.glow = 0; p.body?.open?.(0); if (p.body?.act) p.body.act(crowdAt(S, id, p, t)); if (p.body?.pose) p.body.pose(t, (S.props[id] || []).filter(c => c.t <= t && c.parts).map(c => ({ parts: c.parts, u: c.over === 0 ? 1 : (c.bounce ? ease.spring : ease.soft)(clamp((t - c.t) / (c.over ?? .8))) }))); if (p.body?.flame && p.kind === 'rocket') p.body.flame.visible = false;
        let at = p.home.pos.toArray(), turn = 0; const alive = p.body?.alive; if (alive) { const st = roam(alive, S.props[id] || [], t, wild(S, t, p)); alive.pose(st, t); at = st.at; turn = st.turn - p.home.turn; }
        for (const c of S.props[id] || []) {
          if (t < c.t) break; const u = t - c.t, e = ease.soft(clamp(u / (c.over ?? .6)));
          if (alive) { if (c.show !== undefined) p.visible = c.show; if (c.held !== undefined) p.held = c.held; if (c.size !== undefined) p.scale.multiplyScalar(lerp(1, c.size, c.over ? e : ease.spring(clamp(u / .5)))); }
          else { if (c.show !== undefined) { p.visible = c.show; if (c.show && c.t > S.start + .05) p.scale.multiplyScalar(Math.max(.001, ease.spring(clamp(u / .5)))); } if (c.held !== undefined) p.held = c.held; if (c.pos) at = c.pos.length > 2 ? [...c.pos] : [c.pos[0], at[1], c.pos[1]];
          if (c.move) { const to = c.move.length > 2 ? c.move : [c.move[0], at[1], c.move[1]]; at = at.map((x, i) => lerp(x, to[i], e)); } if (c.turn !== undefined) turn = lerp(turn, c.turn * RAD, e); if (c.size !== undefined) p.scale.multiplyScalar(lerp(1, c.size, c.over ? e : ease.spring(clamp(u / .5)))); if (c.open !== undefined) p.body?.open?.(c.open * ease.out(clamp(u / (c.over ?? .9)))); if (c.grow !== undefined) p.body?.grow?.(clamp(u / (c.over ?? 1.4))); }
          const k = between(t, c.t, c.until !== undefined ? when(c.until, S) : c.t + (c.over ?? 1), .06, .25); for (const d of list(c.do).filter(d => !alive?.has(d))) ({ shake: () => { at = [at[0] + noise(t * 28, 1) * .03 * p.tall * k, at[1], at[2] + noise(t * 25, 2) * .03 * p.tall * k]; p.rotation.z = noise(t * 24, 3) * .12 * k; }, spin: () => { turn += u * 3.2; }, pop: () => p.scale.multiplyScalar(1 + .35 * Math.sin(clamp(u / .4) * Math.PI)), float: () => { at = [at[0], at[1] + .08 * p.tall * Math.sin(u * 2.1), at[2]]; }, bounce: () => { at = [at[0], at[1] + Math.abs(Math.sin(u * 6)) * .35 * p.tall * Math.exp(-u * 1.6), at[2]]; }, fall: () => { p.rotation.z = -1.5 * ease.in(clamp(u / .55)) + .12 * Math.exp(-Math.max(0, u - .55) * 7) * Math.sin(u * 24) * (u > .55 ? 1 : 0); }, drop: () => { const h = Math.max(0, 1.6 * (1 - (u / .5) ** 2)); at = [at[0], at[1] + h, at[2]]; }, launch: () => { if (p.body?.flame) p.body.flame.visible = true; at = [at[0] + noise(t * 30, 1) * .015, at[1] + Math.max(0, u - .3) ** 2 * 1.8, at[2]]; }, glow: () => { p.glow = k; } }[d] || (() => { throw new Error(`staging, shot "${S.id}": prop action "${d}"`); }))();
        }
        p.position.set(...at); p.rotation.y += turn; if (p.kind === 'clock' && p.body) p.body.minutes = clockAt(S, id, t) ?? undefined;
      }
      for (const { m } of S.stripped || []) m.visible = true; const { now: cam, c } = camAt(S, t); S.stripped = c.strip; for (const { m } of c.strip || []) m.visible = false;
      if (S.set.solids?.length && cam.D >= 26) for (const b of S.set.solids) if (b.containsPoint(_v.set(...cam.from))) cam.from[1] = b.max.y + 1.5; if (S.set.solids?.length && cam.D < 26) { const k = room(S.set.solids, cam.at, cam.from); if (k < 1) cam.from = cam.from.map((x, i) => lerp(cam.at[i], x, k)); } for (const id of c.aside || []) S.set.props[id].visible = false;
      const h = handheld(t, (c.move === 'static' ? .3 : 1) * .0045 * cam.D), shake = c.shake ? c.shake * .02 * cam.D * Math.exp(-Math.max(0, t - c.t) * 1.4) : 0;
      camera.up.set(Math.sin(cam.roll), Math.cos(cam.roll), 0); camera.position.set(cam.from[0] + h[0] + noise(t * 17, 1) * shake, cam.from[1] + h[1] + noise(t * 19, 2) * shake, cam.from[2] + h[2]); camera.lookAt(...cam.at); camera.fov = cam.fov; camera.near = Math.max(.02, Math.min(cam.D * .04, camera.position.y > .02 ? camera.position.y * 1.1 : 1e9)); S.set.faces?.(camera); camera.far = S.set.vast ? 1100 : 110; camera.updateProjectionMatrix(); S.set.dome?.position.copy(camera.position); makeRoom(S, cam, t);
      for (const [id, k] of Object.entries(S.actors)) {
        const a = actors[id], p = place(k, t), sh = k.show.filter(x => x.t <= t).at(-1); if (sh) a.visible = sh.v; if (!a.visible) continue; const me = [p.at[0], p.at[1] + a.plan.headY * a.scale.x, p.at[2]];
        const fi = last(k.face, t), down = k.pose[last(k.pose, t)].v === 'lie', way = (c.angle ?? 12) * RAD, eye = down ? { ...cam, from: [p.at[0] + Math.sin(way) * 5, p.at[1], p.at[2] + Math.cos(way) * 5] } : cam, f1 = aim(k.face[fi].v, p.at, eye, S, t), f0 = fi ? aim(k.face[fi - 1].v, p.at, eye, S, t) : f1;   // who lies there does not turn as the camera looks for their head
         let facing = f0 + near(f0, f1) * ease.soft(clamp((t - k.face[fi].t) / .45)); if (p.dir !== null) facing += near(facing, p.dir) * p.turn; if (c.cheat === id && !down) { const to = Math.atan2(cam.from[0] - p.at[0], cam.from[2] - p.at[2]), d = near(to, facing); facing = to + Math.sign(d || 1) * Math.min(Math.abs(d), 35 * RAD); }
        // Point and reach with the hand that is nearer, chosen once as the gesture starts; and turn to what is behind you.
        const doing = k.do.filter(g => t >= g.t - EARLY && t < g.end + LATE).map(g => {
          const w = reachW(t - g.t, g.end - g.t); if (g.target === undefined) return { name: g.name, u: t - g.t, w, left: g.left };
          const target = spot(g.target, S, t), at0 = place(k, g.t).at, to0 = spot(g.target, S, g.t), f = aim(k.face[last(k.face, g.t)].v, at0, camAt(S, g.t).now, S, g.t), off = near(f, Math.atan2(to0[0] - at0[0], to0[2] - at0[2])); facing += Math.sign(off) * Math.max(0, Math.abs(off) - 60 * RAD) * w;
          return { name: g.name, u: t - g.t, w, left: g.left ?? off < 0, target };
        });
        const mi = last(k.mood, t), m1 = k.mood[mi], m0 = mi ? k.mood[mi - 1].v : m1.v, po = last(k.pose, t), pose = k.pose[po], changed = po && pose.v !== k.pose[po - 1].v, poseW = changed ? ease.soft(clamp((t - pose.t) / .6)) : 1;
        if (!FEEL[m1.v]) throw new Error(`staging, shot "${S.id}": mood "${m1.v}"; there are: ${Object.keys(FEEL).join(', ')}`); if (!POSES.includes(pose.v)) throw new Error(`staging, shot "${S.id}": pose "${pose.v}"; there are: ${POSES.join(', ')}`);
        let gaze; if (p.moving && p.w && !k.look.some(l => l.t <= t)) gaze = [me[0] + Math.sin(p.dir) * 3, me[1] - .1, me[2] + Math.cos(p.dir) * 3]; else { const li2 = last(k.look, t), l1 = k.look[li2], g1 = gazeAt(l1 && l1.t <= t ? l1.v : null, id, me, cam, S, t, facing), g0 = li2 && l1.t <= t ? gazeAt(k.look[li2 - 1].v, id, me, cam, S, t, facing) : g1, u = l1 ? ease.out(clamp((t - l1.t) / .28)) : 1; gaze = g1.map((x, i) => lerp(g0[i], x, u)); } if (c.cheat === id) gaze = cam.from;
        const mouth = T.mouth(id, t), line = mouth.line, talking = line && !mouth.told ? between(t, line.start - .05, line.end + .2, .2, .35) : 0, face = feel(m0, m1.v, ease.soft(clamp((t - m1.t) / .35)));
        // The words that matter lift the brows and dip the head: a mouth that moves in a still face is a puppet.
        if (line) { let hit = 0; for (const b of beats.get(line)) hit = Math.max(hit, b.a * Math.exp(-(((t - b.at - .04) / .13) ** 2))); face.brow += .32 * hit; face.open += .05 * hit; face.head = [face.head[0] + .055 * hit, face.head[1], face.head[2]]; }
        if (a.odd) Object.assign(a.odd, oddAt(S, id, t));
        a.act({ t, at: p.at, facing, feeling: face, gaze, mouth, talking, step: p.w > .001 ? { d: p.d * (p.run ? .72 : 1), w: p.w * (p.run ? 1.35 : 1) } : null, lean: p.run ? .18 * p.w : 0, pose: changed && poseW < 1 && pose.v === 'stand' ? k.pose[po - 1].v : pose.v, poseW: changed && pose.v === 'stand' ? 1 - poseW : poseW, seat: pose.seat ?? k.pose[po - 1]?.seat ?? null, shut: pose.v === 'lie' && m1.v === 'neutral' && !line ? 1 : 0,
          ...speech(id, S, t), carry: carrying(id, S, t), gestures: doing });
      }
      for (const p of Object.values(S.set.props)) if (p.held) { const { who, side } = handsFor(p.held, p), a = actors[who]; if (!a) throw new Error(`staging, shot "${S.id}": prop held by "${who}", who is not an actor`); p.visible = a.visible; const L2 = a.bone.handL ? a.hands?.L.localToWorld(new THREE.Vector3(0, -a.plan.limb * 1.3, a.plan.limb)) : a.point('head'), R2 = a.bone.handR ? a.hands?.R.localToWorld(new THREE.Vector3(0, -a.plan.limb * 1.3, a.plan.limb)) : L2, at = side === 'left' ? L2 : side === 'right' ? R2 : side === 'head' ? a.point('top') : L2.clone().lerp(R2, .5); p.position.copy(at); if (side !== 'head') p.position.y -= p.tall * .35; p.rotation.y = a.rotation.y; palms.set(p.key, { t, at: [p.position.x, p.position.y + p.tall * .5, p.position.z] }); }
      let found = false; for (const x of list(c.on)) { const k = S.actors[x], a = actors[x]; if (!k || !a.visible || laid.has(x) || k.pose[last(k.pose, t)].v !== 'lie') continue; a.updateMatrixWorld(true); laid.set(x, { t, at: a.point('head').toArray() }); found = true; } if (found && again < 4) return draw(t, again + 1);
      if (again < 4 && list(c.on).some(x => palms.has(String(x).split('.')[0]))) return draw(t, again + 1); // turning to the camera moves the hand, so it takes a few goes to settle
      const out = S.set.light(L.light, prev?.light ?? L.light, prev ? ease.soft(clamp((t - L.t) / (L.over ?? 1.2))) : 1, S.set.vast ? [lerp(cam.at[0], cam.from[0], .15), 0, lerp(cam.at[2], cam.from[2], .15)] : [cam.at[0], 0, cam.at[2]], S.set.vast ? clamp(cam.D * .95, 9, 95) : 0); if (S.set.fog) { S.set.fog.near = 50 + cam.D * 1.1; S.set.fog.far = 430 + cam.D * 2; } for (const p of Object.values(S.set.props)) if (p.glow && p.lamp) p.lamp.intensity += p.lamp.full * 1.5 * p.glow; S.set.tick(t); Object.assign(grade, out, { focus: cam.focus, aperture: cam.aperture }, S.p.grade || {}); if (L.flicker) { const u = t - L.t, len = L.flicker === true ? 1.6 : L.flicker; if (u < len) { const n = Math.floor(u * 5.2), k = noise(n * 1.7 + 4, 6) > (u / len) * .9 - .35 ? .30 : 1; grade.exposure *= lerp(k, 1, u / len * .35); } }   // a lamp that fails, slowly enough for the eye: never more than three times a second
      // The whole room takes the colour of the feeling: red for the alarm, gold for the prize. "beat" makes it throb.
      for (const c of S.tints) { const u = between(t, c.t, c.to, .12, .3); if (u <= 0) continue; const k = new THREE.Color(c.color), most = Math.max(k.r, k.g, k.b, .01), by = (c.amount ?? .5) * u * (c.beat ? .65 + .35 * Math.sin((t - c.t) * 9) : 1); grade.gain = (grade.gain || [1, 1, 1]).map((g, i) => g * lerp(1, .28 + .92 * [k.r, k.g, k.b][i] / most, by)); }
      const first = T.shots[0].id === S.id, final = T.shots.at(-1).id === S.id; if (S.p.in === 'fade') grade.black = 1 - ramp(t, S.start, .45); if (S.p.in === 'flash') grade.flash = .85 * (1 - ramp(t, S.start, .3, ease.out)); if (S.p.out === 'fade') grade.black = Math.max(grade.black, ramp(t, S.end - .5, .48));
      if (tallFrame) { const f = cam.all.map(b => onScreenY(b)).filter(y => y !== null); grade.captionY = S.p.captionY ?? (f.some(y => y > .62 && y < .80) ? .84 : .74); } else if (S.p.captionY) grade.captionY = S.p.captionY;
      if (S.graphics.length) grade.overlay = (pen, W, H) => drawGraphics(pen, W, H, t, S.graphics, g => { if (Array.isArray(g)) return onScreen(camera, g); const [b, part] = String(g).split('.'); if (!actors[b]) return onScreen(camera, spot(g, S, t)); const palm = { left: 'L', right: 'R' }[part]; if (palm && actors[b].hands?.[palm]) return onScreen(camera, actors[b].hands[palm].localToWorld(new THREE.Vector3()).toArray()); const face = onScreen(camera, actors[b].point('head').toArray()), top = onScreen(camera, actors[b].point('top').toArray()); return face && top ? { ...face, top: Math.min(top.y, face.y), r: Math.abs(face.y - top.y) } : face; }, plan.accent);
      fx.draw(t, S.powers, id => { const a = actors[id]; if (!a || !a.visible) return null; const chest = a.bone.chest.getWorldPosition(new THREE.Vector3()), hand = a.hands?.R ? a.hands.R.getWorldPosition(new THREE.Vector3()) : chest.clone(); return { chest, hand, foot: a.position.y, tall: a.tall, facing: a.rotation.y }; }, grade, camera.position); if (fx.jolt > .002) { const k = fx.jolt * .06 * Math.min(cam.D, 14), n = Math.floor(t * 30); camera.position.x += noise(n * .9, 21) * k; camera.position.y = Math.max(Math.min(.07, camera.position.y), camera.position.y + noise(n * .9, 22) * k); }
      extra.shots?.[S.id]?.(t, stage); extra.after?.(t, stage);
    }
    /** A chart at the top of a tall frame pushes the picture down until the faces are under it. */
    const n0 = g => (g.lines || []).length + ((g.lines || []).length ? .5 : -.4);
    function makeRoom(S, cam, t) {
      if (!tallFrame) return; let low = 0; for (const g of S.graphics) { if (g.y !== undefined) continue; const n = g.items?.length || 0, end = { bars: .17 + (n - .55) * .0646, list: .17 + (n - .4) * .0563, number: .28 * Math.max(.8, g.size || 1), line: .385, versus: .27, panel: .158 + n0(g) * .0344 * (g.size || 1), meter: .17 }[g.kind]; if (end) low = Math.max(low, (end + .015) * between(t, g.from - .25, g.to + .25, .35, .35)); }
      if (low < .05) return; camera.updateMatrixWorld(); const tops = cam.all.filter(b => b.actor).map(b => { _v.set(b.x, b.top, b.z).project(camera); return _v.z < 1 ? (1 - _v.y) / 2 : 1; }); if (!tops.length) return;
      const by = clamp(low - Math.min(...tops), 0, .24); camera.projectionMatrix.elements[9] += 2 * by; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    const _v = new THREE.Vector3(); function onScreenY(b) { camera.updateMatrixWorld(); _v.set(b.x, b.face, b.z).project(camera); return _v.z < 1 ? (1 - _v.y) / 2 : null; }

    // ---------------------------------------------------------- is the picture any good?
    const ray = new THREE.Raycaster(), dir = new THREE.Vector3();
    const box = new THREE.Box3(), front = new THREE.Vector3();
    /** Where a face points, head and all. */
    const facingOf = a => a.face?.isObject3D ? (a.face.getWorldDirection(front), Math.atan2(front.x, front.z)) : a.rotation.y;
    function blocked(target, owner) { for (const id in actors) { const a = actors[id], b = bodyOf(id), q = camera.position; if (a.visible && Math.hypot(q.x - a.position.x, q.z - a.position.z) < b.wide * .5 && q.y > a.position.y && q.y < a.position.y + b.tall) return id; }   // from inside a body everything looks clear
      for (const [id, g] of Object.entries(current.set.props)) if (g.visible && g.box && !g.flat && !g.held && !g.body?.parts && 'prop:' + id !== owner && box.copy(g.box).translate(dir.copy(g.position).sub(g.home.pos)).containsPoint(camera.position)) return 'prop:' + id;
      const wall = inside(solidOf(current).filter(s => s.m.visible), camera.position); if (wall) return 'prop:' + wall.id;
      if (current.set.solids?.length && through(current.set.solids, camera.position, target)) return 'the town';
      ray.set(camera.position, dir.copy(target).sub(camera.position).normalize()); ray.far = camera.position.distanceTo(target) * .97; ray.camera = camera; const hit = ray.intersectObjects(scene.children, true).find(h => { let shown = true; h.object.traverseAncestors(a => { shown &&= a.visible; }); return shown && h.object.visible && h.object.owner !== owner && !h.object.isPoints && !(h.object.material?.transparent) && h.object.material?.side !== THREE.BackSide; }); return hit ? hit.object.owner || 'the set' : null; }
    const solved = new Set(), view = new THREE.Frustum(), eyeM = new THREE.Matrix4();
    /** Is anything that was put here in the picture? Houses count when the picture is of the place. */
    function anything(S, wide) {
      view.setFromProjectionMatrix(eyeM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); if (Object.keys(S.actors).some(id => actors[id].visible && view.containsPoint(actors[id].point('head')))) return true;
      const cued = Object.keys(S.props); return Object.entries(S.set.props).some(([id, g]) => g.visible && !(g.flat && g.kind !== 'crowd') && (wide || cued.includes(id)) && view.intersectsBox(box.copy(g.box).translate(dir.copy(g.position).sub(g.home.pos)))) || (wide && !!S.set.solids?.some(b => view.intersectsBox(b)));
    }
    /** Before rendering: if something stands in front of a face, walk the camera round until it is clear. */
    function clearView() {
      const ways = [0, -18, 18, -36, 36, -54, 54], eyesOf = a => [a.point('head'), ...(a.eyes || []).filter(e => e.isObject3D).map(e => e.getWorldPosition(new THREE.Vector3()))], see = t => { draw(t); scene.updateMatrixWorld(); camera.updateMatrixWorld(); };
      for (const S of Object.values(shots)) for (const c of S.camera) {
        if (solved.has(c) || c.fixed || extra.shots?.[S.id]) continue; solved.add(c); const t = Math.min(c.end - .02, lerp(c.t, c.end, .5)), who = (x => x.find(id => T.lines.some(l => l.speaker === id && l.start < c.end - .2 && l.end > c.t + .2)) ?? x[0])(list(c.on).filter(x => actors[x] && x in S.actors)); c.bend = 0; c.aside = new Set(); delete c.cheat;
        if (Array.isArray(c.on) && typeof c.on[0] === 'number') { // aimed at a spot: is there anything?
          const wide = ['aerial', 'vast', 'wide'].includes(c.size) || c.across > 12; if (![.2, .55, .9].some(u => { see(lerp(c.t, c.end, u)); return anything(S, wide); })) { const cued = Object.keys(S.props).filter(id => S.set.props[id].visible && !S.set.props[id].held), body = Object.keys(S.actors).find(id => actors[id].visible); c.on = wide ? 'place' : body ?? cued[0] ?? 'place'; if (c.on === body) c.size = 'full'; solved.delete(c); continue; }
        }
        if (Array.isArray(c.on) && typeof c.on[0] === 'number' && S.set.solids?.length) { let best = [0, 0]; for (const b of [...ways, -80, 80, -120, 120, 180]) { const q = shootFrom(c, S, t, b); if (q.D > 26) break; const k = room(S.set.solids, q.at, q.from); if (k > best[1] + .1) best = [b, k]; if (k > .95) break; } c.bend = best[0]; continue; }
        if (!who) { // a thing: walk round it, and if somebody stands right in front of it they are the picture
          if (c.on === 'place') continue; const id = list(c.on).length === 1 && typeof c.on === 'string' ? c.on.split('.')[0] : null; if (!id || (!S.set.props[id] && !actors[id])) continue; let hid = null;
          if (actors[id] || [.15, .5, .85].some(u => { see(lerp(c.t, c.end, u)); return !S.set.props[id].visible; })) { const l = T.lines.find(l => l.shot === S.id && !l.over && l.start < c.end && l.end > c.t), to = l && S.actors[l.speaker] ? l.speaker : Object.keys(S.actors)[0]; if (to) { c.on = to; c.size = 'medium'; solved.delete(c); } continue; }   // nothing to see yet: whoever speaks
          for (const b of [...ways, -80, 80]) { c.bend = b; hid = null; for (const u of [.15, .5, .85]) { const at = lerp(c.t, c.end, u); see(at); hid ||= S.set.props[id].visible ? blocked(new THREE.Vector3(...spot(id, S, at)), 'prop:' + id) : null; } if (!hid) break; } if (hid) { c.bend = 0; const held = String(S.set.props[id].held || '').split('.')[0], to = S.actors[hid] ? hid : S.actors[held] ? held : null; if (to) { c.on = to; c.size = 'medium'; solved.delete(c); } } continue;
        }
        // Whoever speaks is seen from the front, unless the plan turned them away on purpose.
        const track = S.actors[who], talks = T.lines.some(l => l.speaker === who && l.start < c.end - .2 && l.end > c.t + .2), tight = ['face', 'close', 'medium', undefined].includes(c.size), away = !tight && ['away', 'back'].includes(track.face[last(track.face, t)].v), a = actors[who];   // from close by, the back of a head says nothing
        const off = () => near(Math.atan2(camera.position.x - a.position.x, camera.position.z - a.position.z), facingOf(a)), hid = () => {   // early and late in the picture: something may move through it. A desk in front of the chest is fine, another body is not.
          for (const u of [.22, .78]) { see(lerp(c.t, c.end, u)); if (!a.visible) continue; const own = x => String(S.set.props[String(x).replace('prop:', '')]?.held || '').split('.')[0] === who, b = eyesOf(a).map(x => blocked(x, who)).find(x => x && !own(x)); if (b) return b; const chest = a.point('head').clone(); chest.y = lerp(a.position.y, chest.y, .62); const m = blocked(chest, who); if (actors[m]) return m; }
          return null; }; see(t);
        const seen = [.15, .35, .6, .85].map(u => { see(lerp(c.t, c.end, u)); return off(); }).sort((x, y) => Math.abs(x) - Math.abs(y)); see(t);   // a glance away is acting, not a back turned
        const turned = talks && !away && list(c.on).length === 1 && a.visible && Math.abs(seen[tight ? 2 : 1]) > 42 * RAD, round = turned ? (seen[2] - Math.sign(seen[2]) * 30 * RAD) / RAD : 0; let bad = null;
        for (const b of turned ? [0, -14, 14] : ways) { c.bend = round + b; if (!(bad = hid())) break; }
        if (bad && talks && !away && list(c.on).length === 1 && a.visible) { c.cheat = who; for (const b of [...ways, -80, 80, -110, 110]) { c.bend = b; if (!(bad = hid())) break; } }   // no room to walk round: the actor turns to us instead
        if (tight && talks && list(c.on).length > 1 && a.visible && Math.abs(seen[2]) > 80 * RAD) c.cheat = who;   // two in the picture: the one who talks opens up to us
        if (!bad) continue; c.bend = 0; if (c.past !== undefined) { delete c.past; if (c.move === 'rack') c.move = 'push'; solved.delete(c); continue; }   // no room behind that shoulder: an ordinary picture
        // Still hidden: a small thing in front of the face is put aside for this one picture.
        for (let n = 0; n < 3; n++) { const id = String(hid() || '').replace('prop:', ''), g = S.set.props[id]; if (!g || g.held || g.tall > .6 || list(c.on).includes(id)) break; c.aside.add(id); }
      }
    }
    // A camera aimed at the spot where somebody is means that somebody, and then they are framed as a person and not as a point.
    for (const S of Object.values(shots)) for (const c of S.camera) if (Array.isArray(c.on) && typeof c.on[0] === 'number') {
      const t = lerp(c.t, c.end, .5), near2 = Object.keys(S.actors).map(id => { const p = spot(id, S, t); return [Math.hypot(p[0] - c.on[0], p[2] - c.on.at(-1)), id, c.on.length > 2 ? Math.abs(p[1] - c.on[1]) : 0]; }).sort((a, b) => a[0] - b[0])[0];
      if (near2 && near2[0] < .4 && near2[2] < .7) c.on = near2[1];
    }
    /** Nobody can film through a mountain they are standing in: a wall round the camera or round the face is taken out for that picture. */
    function openUp() {
      for (const S of Object.values(shots)) for (const c of S.camera) { if (extra.shots?.[S.id]) continue; const out = new Set(), all = solidOf(S); if (!all.length) continue;
        for (const u of [.05, .35, .65, .95]) { draw(lerp(c.t, c.end - .02, u)); scene.updateMatrixWorld(); camera.updateMatrixWorld(); for (const p of [camera.position.clone(), ...list(c.on).filter(x => actors[x]?.visible).map(x => actors[x].point('head'))]) for (const s of all) if (inside([s], p)) out.add(s); }
        if (out.size) c.strip = [...out]; }
    }
    clearView(); clearView(); openUp();   // the second time for pictures that got another subject
    /** Where every arm is at t, in the actor's own space and in body heights, so that a twitch can be measured. */
    draw.limbs = t => {
      draw(t); const out = {}, p = new THREE.Vector3(); for (const id in current.actors) { const a = actors[id]; if (!a.visible || !a.hands) continue; a.updateMatrixWorld(true);
        out[id] = Object.fromEntries(['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'shinL', 'shinR', 'footL', 'footR'].filter(n => a.bone[n]).map(n => [n, a.worldToLocal(a.bone[n].getWorldPosition(p)).multiplyScalar(a.scale.x / a.tall).toArray().map(x => +x.toFixed(5))])); for (const n of ['L', 'R']) { const q = a.bone['arm' + n].getWorldQuaternion(new THREE.Quaternion()), w = a.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q); out[id]['roll' + n] = w.toArray().map(x => +x.toFixed(5)); } }
      const c = current.camera[last(current.camera, t)]; return { t, shot: current.id, cut: c.t, cheat: c.cheat, at: out };
    };
    draw.report = t => {
      draw(t); scene.updateMatrixWorld(); camera.updateMatrixWorld(); const S = current, notes = [], c = S.camera[last(S.camera, t)], say = m => notes.push(m), on = T.lines.find(l => t >= l.start && t < l.end && l.caption !== false);
      for (const id of list(c.on).filter(x => actors[x])) {
        const a = actors[id]; if (!a.visible) { say(`the camera is on ${id}, who is not visible`); continue; } const p = a.point('head').project(camera), top = a.point('top').project(camera), r = Math.abs(top.y - p.y); if (p.z > 1 || Math.abs(p.x) > .95 || Math.abs(p.y) > .95) { say(`${id}'s face is out of frame`); continue; }
        if (r < .030) say(`${id} is tiny in frame; use a closer size`); if (top.y > 1.03 && !['face', 'insert'].includes(c.size)) say(`${id}'s head is cut off by the top edge`); if (on?.speaker === id && !['away', 'back'].includes(S.actors[id].face[last(S.actors[id].face, t)].v) && Math.abs(near(Math.atan2(camera.position.x - a.position.x, camera.position.z - a.position.z), facingOf(a))) > 100 * RAD) say(`${id} speaks with their back to the camera`); else if (['face', 'close', 'medium', undefined].includes(c.size) && Math.abs(near(Math.atan2(camera.position.x - a.position.x, camera.position.z - a.position.z), facingOf(a))) > 115 * RAD && S.actors[id].pose[last(S.actors[id].pose, t)].v !== 'lie') say(`only the back of ${id}'s head is seen; turn them or the camera`); const b = blocked(a.point('head'), id); if (b) say(`${b.replace('prop:', '')} hides ${id}'s face`);
      }
      for (const id of list(c.on)) { const g = typeof id === 'string' && !actors[id.split('.')[0]] && S.set.props[id.split('.')[0]]; if (!g) continue; const name = id.split('.')[0]; if (!g.visible) { say(`the camera is on ${name}, which is not shown`); continue; } const at = spot(name, S, t), hid = blocked(new THREE.Vector3(...at), 'prop:' + name); if (hid && !g.held) say(`${hid.replace('prop:', '')} hides ${name}`); }
      const ids = Object.keys(S.actors).filter(i => actors[i].visible); ids.forEach((a, i) => { for (const b of ids.slice(i + 1)) { const p = actors[a].position, q = actors[b].position; if (Math.hypot(p.x - q.x, p.z - q.z) < (bodyOf(a).wide + bodyOf(b).wide) * .30 && Math.abs(p.y - q.y) < .3) say(`${a} and ${b} stand inside each other`); } for (const [k, g] of Object.entries(S.set.props)) { if (!g.visible || g.held || g.flat || g.body?.parts || S.actors[a].pose[last(S.actors[a].pose, t)].v !== 'stand') continue; const p = actors[a].position, m = bodyOf(a).wide * .22, d = g.position.clone().sub(g.home.pos), B = g.box; if (p.x > B.min.x + d.x - m && p.x < B.max.x + d.x + m && p.z > B.min.z + d.z - m && p.z < B.max.z + d.z + m && p.y < B.max.y - .06 && B.min.y < .5) say(`${a} stands inside ${k}`); } });
      return notes.map(note => ({ t, shot: S.id, note }));
    };
    return draw;
  };
}
/** What a plan may say, so that it can be checked before anything is rendered. */
export const ODDLY = ['stretch', 'lean', 'jaw', 'grin', 'bend'];
export const WORDS = { forms: Object.keys(FORMS), sets: SETS, lights: Object.keys(LIGHT), props: PROP_NAMES, gestures: Object.keys(GESTURES), poses: POSES, moods: Object.keys(FEEL), powers: POWERS, sizes: SIZES, heights: Object.keys(HEIGHTS), moves: MOVES, graphics: GRAPHICS, tones: Object.keys(TONES), emotes: EMOTES, backs: BACKS, doing: DOING, shapes: SHAPES, materials: MATERIALS, houses: HOUSES, trees: TREES, grounds: Object.keys(GROUNDS), surfaces: SURFACES };
