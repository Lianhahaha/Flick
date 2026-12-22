// The block world: the same actors, built from boxes, with a face that is drawn fresh for every frame.
// Only the body is different. The joints have the same names and places as in actor.js, so everything an
// actor can do (gestures, walking, lip-sync, looking) works here without a second set of rules.
import { THREE, paint, put, slab, texture, lerp, clamp, blink, random, TAU } from '../kit.js';

const tint = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex(), css = c => '#' + new THREE.Color(c).getHexString();
const SIDES = [[-1, 'L'], [1, 'R']];

// R half a head, hip joint height, torso half width, deep half depth, arm and leg half widths
const PLANS = {
  adult: { R: .136, hip: .37, torso: .168, deep: .084, arm: .068, leg: .080, tall: 1.68 },
  teen: { R: .152, hip: .345, torso: .158, deep: .082, arm: .063, leg: .075, tall: 1.5 },
  child: { R: .186, hip: .275, torso: .160, deep: .088, arm: .062, leg: .076, tall: 1.12 },
  elder: { R: .146, hip: .345, torso: .170, deep: .092, arm: .064, leg: .080, tall: 1.55, stoop: .16 },
  animal: { R: .200, hip: .235, torso: .165, deep: .105, arm: .060, leg: .072, tall: .95 },
  creature: { R: .190, hip: .210, torso: .255, deep: .165, arm: .085, leg: .105, tall: 1.9 },
  robot: { R: .168, hip: .300, torso: .165, deep: .105, arm: .050, leg: .062, tall: 1.2 },
};

// ---------------------------------------------------------------- building

/** Bones without a skin: every part is a box that hangs on one joint, the way a toy is built. */
export function skeleton(bones) {
  const root = new THREE.Group(), bone = {};
  for (const [n, [parent, x, y, z]] of Object.entries(bones)) {
    const b = bone[n] = new THREE.Group(), o = parent ? bones[parent].slice(1) : [0, 0, 0];
    b.position.set(x - o[0], y - o[1], z - o[2]); b.home = b.position.clone(); b.name = n; b.rest = [x, y, z];
    (parent ? bone[parent] : root).add(b);
  }
  root.bone = bone;
  /** A box given in body space: centre and size. */
  root.box = (n, at, size, material, r = .008) => { const o = bone[n].rest; return put(bone[n], slab(...size, r, 2), material, at.map((x, i) => x - o[i])); };
  return root;
}
/** Flat sides, sharp corners: what a round thing turns into here. */
export const facet = g => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
export const post = (a, b, h) => facet(new THREE.CylinderGeometry(a * 1.27, b * 1.27, h, 4).rotateY(Math.PI / 4));
export const spike = (r, h) => facet(new THREE.ConeGeometry(r * 1.27, h, 4).rotateY(Math.PI / 4));

/**
 * Cubes wherever inside(x, y, z) says so, with only their outer sides kept. paintAt may give a cube its own colour.
 */
export function voxels(inside, half, cell, color, { paintAt = null, vary = .07, seed = 3 } = {}) {
  const N = half.map(h => Math.max(1, Math.round(h / cell))), full = new Set(), id = (i, j, k) => `${i},${j},${k}`, cells = [], r = random(seed);
  for (let i = -N[0]; i < N[0]; i++) for (let j = -N[1]; j < N[1]; j++) for (let k = -N[2]; k < N[2]; k++) { const c = [(i + .5) * cell, (j + .5) * cell, (k + .5) * cell]; if (inside(...c)) { full.add(id(i, j, k)); cells.push([i, j, k, c]); } }
  const P = [], Q = [], C = [], col = new THREE.Color();
  for (const [i, j, k, c] of cells) {
    col.set(paintAt?.(...c) ?? color).multiplyScalar(1 + (r() - .5) * 2 * vary);
    for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
      const n = [0, 0, 0]; n[axis] = s; if (full.has(id(i + n[0], j + n[1], k + n[2]))) continue;
      const u = [0, 0, 0], v = [0, 0, 0]; u[(axis + 1) % 3] = cell / 2; v[(axis + 2) % 3] = cell / 2 * s;
      const at = (a, b) => c.map((x, q) => x + n[q] * cell / 2 + u[q] * a + v[q] * b), q = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
      for (const m of [0, 1, 2, 0, 2, 3]) { P.push(...q[m]); Q.push(...n); C.push(col.r, col.g, col.b); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}

// ---------------------------------------------------------------- the face

const PX = 512;
/**
 * Eyes, brows and mouth on one sheet in front of the head. A drawn face can go further than a modelled one:
 * lids, brows, lips, tears and sweat all come from the numbers in FEEL.
 */
function drawnFace(rig, F, o) {
  const { R } = F, c = o.colors || {}, bot = o.kind === 'robot', skin = o.skin, g = new THREE.Group(), size = F.sheet ?? 1.96;
  g.position.set(...F.at); rig.bone[F.bone].add(g); rig.face = g; rig.headAt = F;
  const board = document.createElement('canvas'); board.width = board.height = PX; const pen = board.getContext('2d'), map = new THREE.CanvasTexture(board); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const glow = css(c.glow ?? 0x62e6ff), material = bot ? new THREE.MeshBasicMaterial({ map, transparent: true, color: new THREE.Color(1.5, 1.5, 1.5) }) : paint(0xffffff, { map, rough: .8 }); material.transparent = true;
  const sheet = put(g, new THREE.PlaneGeometry(R * size, R * size), material, [0, 0, F.flat + R * .012]); sheet.castShadow = false;

  const dark = bot ? glow : css(o.lips ?? tint(skin, .16)), ink = bot ? glow : '#1c1414', brow = css(c.brows ?? (o.kind === 'person' ? tint(c.hair ?? 0x3a2418, .8) : tint(skin, .3))), iris = css(c.eyes ?? { person: 0x5b3a24, animal: 0x7a4d1c, creature: 0xe8a020 }[o.kind] ?? 0x2f7fc4);
  const n = o.eyes ?? 2, spots = n === 1 ? [0] : n === 3 ? [-1, 0, 1] : [-1, 1], frog = o.species === 'frog', eyeY = o.eyeY ?? (frog ? .34 : o.kind === 'person' ? .02 : .12), mouthY = -(o.mouthY ?? (o.species === 'pig' ? .70 : o.kind === 'person' ? .50 : .56)), K = o.eyeSize ?? 1;
  const X = x => PX / 2 + x * PX / size, Y = y => PX / 2 - y * PX / size, S = PX / size;   // face units: -1..1 across the head
  const line = (pts, width, color) => { pen.strokeStyle = color; pen.lineWidth = width * S; pen.lineCap = pen.lineJoin = 'round'; pen.beginPath(); pts.forEach(([x, y], i) => pen[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); pen.stroke(); };
  const curve = (f, a, b, width, color, steps = 14) => line(Array.from({ length: steps + 1 }, (_, i) => { const u = i / steps; return [lerp(a, b, u), f(u * 2 - 1)]; }), width, color);
  const blob = (x, y, rx, ry, color) => { pen.fillStyle = color; pen.beginPath(); pen.ellipse(X(x), Y(y), rx * S, ry * S, 0, 0, TAU); pen.fill(); };
  const drop = (x, y, r, alpha) => { pen.globalAlpha = alpha; pen.fillStyle = '#6cc4ff'; pen.beginPath(); pen.moveTo(X(x), Y(y + r * 2.1)); pen.bezierCurveTo(X(x + r * .3), Y(y + r), X(x + r), Y(y + r * .6), X(x + r), Y(y)); pen.arc(X(x), Y(y), r * S, 0, Math.PI); pen.bezierCurveTo(X(x - r), Y(y + r * .6), X(x - r * .3), Y(y + r), X(x), Y(y + r * 2.1)); pen.fill(); blob(x - r * .3, y - r * .1, r * .22, r * .32, '#fff'); pen.globalAlpha = 1; };

  function eye(s, f, lids, gaze) {
    const big = (n === 1 ? 1.7 : 1) * K, x = s * (n === 3 ? .62 : .41), y = eyeY + (n === 3 && !s ? .22 : 0), w = .185 * big, h = .265 * big, up = clamp(lids, 0, 1.25), low = clamp(f.squint, 0, 1);
    const sad = clamp(f.slant * 1.5, -.75, .75), inner = -s || 1, top = u => y + h * lerp(-.45, 1, Math.min(up, 1) * .92 + Math.max(0, up - 1) * .6) + (s ? u * inner * sad * h * .62 : 0), bottom = y - h * lerp(1, .12, low * .9);
    if (o.species === 'panda') blob(x, y - .02, w * 1.65, h * 1.4, '#23232c');
    if (up < .16) { const smile = f.smile > .35; curve(u => y - h * .25 + (smile ? (1 - u * u) : u * u) * h * .34, x - w, x + w, .058, ink); return; }
    // The white: a soft box whose top edge is the upper lid and whose lower edge the cheek pushes up.
    const shape = () => { const r = w * .72, tl = top(-1), tr = top(1), m = Math.max(top(0), bottom + h * .12); pen.beginPath(); pen.moveTo(X(x - w), Y(lerp(bottom, tl, .5))); pen.quadraticCurveTo(X(x - w), Y(tl), X(x - w + r), Y(lerp(tl, m, .5) + h * .06)); pen.quadraticCurveTo(X(x), Y(m + h * .10), X(x + w - r), Y(lerp(tr, m, .5) + h * .06)); pen.quadraticCurveTo(X(x + w), Y(tr), X(x + w), Y(lerp(bottom, tr, .5))); pen.quadraticCurveTo(X(x + w), Y(bottom), X(x + w - r), Y(bottom)); pen.quadraticCurveTo(X(x), Y(bottom - h * .05 * (1 - low * 2)), X(x - w + r), Y(bottom)); pen.quadraticCurveTo(X(x - w), Y(bottom), X(x - w), Y(lerp(bottom, tl, .5))); pen.closePath(); };
    pen.save(); shape(); pen.fillStyle = bot ? '#12303c' : '#fffdf7'; pen.fill(); pen.clip();
    const gx = x + clamp(gaze[0], -1, 1) * w * .52, gy = y - h * .04 + clamp(gaze[1], -1, 1) * h * .42, rr = w * lerp(.42, .98, clamp((f.pupil - .2) / .58));
    blob(gx, gy, rr, rr * 1.22, bot ? glow : ink); if (!bot) { blob(gx, gy - rr * .12, rr * .80, rr * .96, iris); blob(gx, gy, rr * .50, rr * .64, ink); } blob(gx - rr * .34, gy + rr * .52, rr * .30, rr * .34, '#fff'); blob(gx + rr * .36, gy - rr * .46, rr * .14, rr * .16, 'rgba(255,255,255,.85)');
    if (f.tear > .05) { pen.globalAlpha = clamp(f.tear * 1.2); pen.fillStyle = '#b9e4ff'; pen.fillRect(X(x - w), Y(bottom + h * .22), w * 2 * S, h * .5 * S); pen.globalAlpha = 1; }
    pen.fillStyle = 'rgba(30,16,20,.20)'; pen.fillRect(X(x - w), Y(y + h * 1.4), w * 2 * S, (y + h * 1.4 - top(0) + h * .13) * S); pen.restore();
    const tl = top(-1), tr = top(1), m = top(0); pen.strokeStyle = ink; pen.lineCap = 'round'; pen.lineWidth = .050 * big * S; pen.beginPath(); pen.moveTo(X(x - w * 1.02), Y(lerp(bottom, tl, .62))); pen.quadraticCurveTo(X(x - w * .98), Y(tl + h * .02), X(x - w * .3), Y(lerp(tl, m, .7) + h * .08)); pen.quadraticCurveTo(X(x), Y(m + h * .10), X(x + w * .3), Y(lerp(tr, m, .7) + h * .08)); pen.quadraticCurveTo(X(x + w * .98), Y(tr + h * .02), X(x + w * 1.02), Y(lerp(bottom, tr, .62))); pen.stroke();
    if (low > .25) curve(u => bottom - .012 - u * u * .02, x - w * .7, x + w * .7, .020, bot ? glow : css(tint(skin, .55)));
    if (o.lashes && s) line([[x + s * w, top(s) - h * .1], [x + s * (w + .07), top(s) + h * .10]], .035, ink);
  }

  function mouth(f, open, shape, skew) {
    const round = { E: .5, F: .85 }[shape] || 0, w = .30 * (o.mouthSize ?? (frog ? 1.7 : 1)) * (1 + .42 * Math.max(0, f.smile) + .12 * Math.max(0, -f.smile)) * lerp(1, .50, round), bend = f.smile * .155, y = x => mouthY + bend * (x * x * 1.3 - .45) + skew * x * .09, h = open * .42;
    if (open < .05) { curve(y, -w, w, .052, dark); if (Math.abs(f.smile) > .55 && !bot) for (const s of [-1, 1]) line([[s * w, y(s) - .035], [s * (w + .025), y(s) + .035]], .030, dark); return; }
    const top = x => y(x) + h * .22 * (1 - x * x), low = x => top(x) - h * Math.sqrt(Math.max(0, 1 - (x * x) ** lerp(1.6, 1, round))) - .015;
    pen.save(); pen.beginPath(); for (let i = 0; i <= 24; i++) { const u = i / 12 - 1; pen[i ? 'lineTo' : 'moveTo'](X(u * w), Y(top(u))); } for (let i = 24; i >= 0; i--) { const u = i / 12 - 1; pen.lineTo(X(u * w), Y(low(u))); } pen.closePath();
    if (bot) { pen.fillStyle = glow; pen.fill(); pen.restore(); return; }
    pen.fillStyle = '#4a0f16'; pen.fill(); pen.lineWidth = .040 * S; pen.lineJoin = 'round'; pen.strokeStyle = dark; pen.stroke(); pen.clip();
    if (open > .30) blob(0, low(0) - .01, w * .62, h * .36, '#e0626c');
    if (open > .12 && round < .7) { pen.fillStyle = '#fffaf0'; pen.beginPath(); for (let i = 0; i <= 24; i++) { const u = i / 12 - 1; pen[i ? 'lineTo' : 'moveTo'](X(u * w), Y(top(u) + .02)); } for (let i = 24; i >= 0; i--) { const u = i / 12 - 1; pen.lineTo(X(u * w), Y(top(u) - Math.min(.085, h * .30))); } pen.fill(); if (f.smile < -.5 && open > .3) { pen.beginPath(); for (let i = 0; i <= 24; i++) { const u = i / 12 - 1; pen[i ? 'lineTo' : 'moveTo'](X(u * w), Y(low(u) - .02)); } for (let i = 24; i >= 0; i--) { const u = i / 12 - 1; pen.lineTo(X(u * w), Y(low(u) + Math.min(.06, h * .2))); } pen.fill(); } }
    pen.restore();
  }

  let drawn = '';
  rig.express = (f, { t = 0, gaze = [0, 0], mouth: m = { open: 0, shape: 'X' }, seed = 0, shut = 0 } = {}) => {
    const lids = f.open * blink(t, seed) * (1 - shut), speaking = m.open > .02, open = Math.max(m.open * .92, speaking ? 0 : f.gape * 2.4), look = [clamp(gaze[0] / .55, -1, 1), clamp(gaze[1] / .55, -1, 1)];
    const key = [lids, open, m.shape, ...look, f.squint, f.slant, f.pupil, f.brow, f.tilt, f.smile, f.tear, f.shiver, f.skew, f.tear > .3 || f.shiver > .3 ? t : 0].map(x => typeof x === 'number' ? x.toFixed(3) : x).join(); if (key === drawn) return; drawn = key;
    pen.clearRect(0, 0, PX, PX);
    if (!bot) {
      if (o.kind === 'animal' && !frog && o.species !== 'bird') { pen.fillStyle = css(o.belly); pen.beginPath(); pen.roundRect(X(-.46), Y(-.16), .92 * S, .74 * S, .20 * S); pen.fill(); }
      const warm = .10 + .42 * Math.max(0, f.smile) + .20 * f.tear + .30 * Math.max(0, -f.slant); for (const s of [-1, 1]) { pen.globalAlpha = clamp(warm, 0, .55); pen.fillStyle = css(o.blush ?? new THREE.Color(skin).lerp(new THREE.Color(0xff3a3a), .62).getHex()); pen.beginPath(); pen.roundRect(X(s * .70 - .14), Y(-.24), .28 * S, .15 * S, .05 * S); pen.fill(); pen.globalAlpha = 1; }
    }
    for (const s of spots) eye(s, f, lids, look);
    if (o.brows !== false) for (const s of spots.filter(x => x || n === 1)) {
      const x = s * .41, y = eyeY + .40 * K + .15 * f.brow - .07 * (1 - Math.min(1, lids)), tiltUp = f.tilt * .155, w = .21 * K, inner = -s || 1;
      line([[x + inner * w, y + tiltUp * 1.15], [x - inner * w * .1, y + tiltUp * .12 + .022], [x - inner * w, y - tiltUp * .95]], o.kind === 'person' ? .085 : .070, bot ? glow : brow);
    }
    if (f.tilt < -.4 && n !== 1 && !bot) for (const s of [-1, 1]) line([[s * .055, eyeY + .24], [s * .035, eyeY + .40]], .026, css(tint(skin, .5)));   // the knot between angry brows
    if (o.kind === 'person' && !o.beard) curve(u => -.20 - (1 - u * u) * .035, -.055, .055, .034, css(tint(skin, .62)));
    mouth(f, open, m.shape, f.skew);
    if (f.tear > .3 && !bot) for (const s of [-1, 1]) { const u = (t * .55 + (s > 0 ? .5 : 0)) % 1; drop(s * .52, lerp(eyeY - .26, -.84, u * u), .085 * clamp(f.tear * 1.4, .5, 1), clamp((1 - u) * 4) * clamp(u * 8) * clamp(f.tear * 1.3)); }
    if (f.shiver > .3 && !bot) { const u = (t * .42) % 1; drop(.80, lerp(.66, .22, u), .085, clamp((1 - u) * 4) * clamp(u * 8) * f.shiver); }
    map.needsUpdate = true;
  };
  rig.talk = open => rig.express({ open: 1, squint: 0, slant: 0, pupil: .46, brow: 0, tilt: 0, smile: 0, tear: 0, shiver: 0, skew: 0, gape: 0 }, { mouth: { open, shape: 'D' } });
  rig.eyes = []; rig.brows = [];
  return g;
}

/** A mitten of blocks: it closes, and one finger can stay out to point. */
function hand(rig, n, w, material) {
  const s = n === 'L' ? -1 : 1, g = new THREE.Group(); rig.bone['hand' + n].add(g); (rig.hands ||= {})[n] = g;
  put(g, slab(w * 1.995, w * 1.30, w * 2.015, .004, 2), material, [0, -w * .32, 0]);
  const rest = new THREE.Group(); rest.position.set(0, -w * .95, -w * .22); g.add(rest); put(rest, slab(w * 1.98, w * .95, w * 1.50, .004, 2), material, [0, -w * .46, 0]);
  const index = put(g, slab(w * .62, w * 1.9, w * .56, .006, 2), material, [-s * w * .3, -w * 1.85, w * .62]), thumb = put(g, slab(w * .50, w * .95, w * .55, .006, 2), material, [-s * w * 1.02, -w * .55, w * .58]);
  g.curl = (v, point = 0) => { rest.scale.y = lerp(1, .42, v); index.scale.y = lerp(lerp(.56, .30, v), 1, point); index.position.y = -w * (.95 + .95 * index.scale.y); thumb.rotation.z = s * lerp(.35, -.1, v); };
  g.curl(.28);
}

// ---------------------------------------------------------------- bodies

export function blockActor(o) { return o.kind === 'thing' ? thing(o) : body(o, o.kind || 'person'); }

function body(o, kind) {
  const P = { ...PLANS[kind === 'person' ? (o.age in PLANS ? o.age : 'adult') : kind] }, c = o.colors || {}, fat = o.build === 'round' ? 1.25 : o.build === 'thin' ? .82 : 1; P.torso *= fat; P.deep *= o.build === 'round' ? 1.35 : 1; P.arm *= lerp(1, fat, .5); P.leg = P.torso * .498;
  const { R, hip, torso: W, deep: D, arm: A, leg: L } = P, skin = c.skin ?? c.body ?? { person: 0xf0b592, animal: 0xe39a55, creature: 0x5b52b8, robot: 0xd9dde6 }[kind], belly = c.belly ?? (kind === 'animal' ? 0xfbeedd : tint(skin, 1.35)), person = kind === 'person', bot = kind === 'robot';
  const top = person ? c.top ?? 0xd9a521 : c.top ?? skin, low = person ? c.bottom ?? 0x2f3440 : c.bottom ?? skin, shoe = c.shoes ?? (person ? 0xf1ece2 : tint(skin, .7));
  const headY = 1 - R * 1.04, neck = headY - R, sh = neck - A * .95, chest = lerp(hip, neck, .20), reachOf = (sh - hip) * 1.02 + .045, S = W + A * 1.03, X = W * .5;
  const bones = { hips: [null, 0, hip, 0], chest: ['hips', 0, chest, 0], head: ['chest', 0, neck, 0] };
  for (const [s, n] of SIDES) { const b = [s * S, sh - reachOf * .49, -.003], h = [s * S, sh - reachOf * .95, .006], k = [s * X, hip * .52, .004], e = [s * X, hip * .16, 0]; Object.assign(bones, { ['arm' + n]: ['chest', s * S, sh, 0], ['fore' + n]: ['arm' + n, ...b], ['hand' + n]: ['fore' + n, ...h], ['leg' + n]: ['hips', s * X, hip - .004, 0], ['shin' + n]: ['leg' + n, ...k], ['foot' + n]: ['shin' + n, ...e] }); }
  if (kind === 'animal') { for (const [s, n] of SIDES) bones['ear' + n] = ['head', s * R * .6, headY + R * .9, 0]; bones.tail = ['hips', 0, hip + .02, -D]; }
  const rig = skeleton(bones), cloth = k => paint(k, { rough: .92 }), flesh = paint(skin, { rough: bot ? .35 : .72, metal: bot ? .25 : 0 }), shirt = person ? cloth(top) : c.top ? cloth(top) : flesh, trousers = person ? cloth(low) : c.bottom ? cloth(low) : flesh, boots = paint(shoe, { rough: .7 });
  Object.assign(rig, { tall: o.height || P.tall }); rig.scale.setScalar(rig.tall);

  // Torso in two pieces, so that the back can bend; the lower one tucks inside the upper one.
  rig.box('chest', [0, (chest - .02 + neck) / 2, 0], [W * 2, neck - chest + .02, D * 2], shirt); rig.box('hips', [0, (hip - .01 + chest + .02) / 2, 0], [W * 1.985, chest - hip + .03, D * 1.97], shirt); rig.box('hips', [0, chest, 0], [W * 1.97, .05, D * 1.95], shirt);
  rig.box('hips', [0, hip + .004, 0], [W * 2.004, .05, D * 2.004], trousers);
  if (person && !o.skirt) { rig.box('hips', [0, hip + .030, 0], [W * 2.03, .026, D * 2.05], paint(c.belt ?? 0x1d1c22, { rough: .55 })); rig.box('hips', [0, hip + .030, D * 1.03], [.052, .034, .008], paint(0xd8dade, { rough: .3, metal: .7 }), .003); }
  if (person) {
    const thread = css(tint(top, .62)), shade = css(tint(top, .8)), front = texture(384, 384, (x, w, h) => {
      x.lineWidth = 4; x.strokeStyle = shade; x.globalAlpha = .55; for (const [a, b, q, d] of [[.12, .5, .22, .86], [.86, .42, .74, .9], [.36, .62, .5, .7]]) { x.beginPath(); x.moveTo(a * w, b * h); x.quadraticCurveTo((a + q) / 2 * w + 14, (b + d) / 2 * h, q * w, d * h); x.stroke(); } x.globalAlpha = 1;
      x.fillStyle = css(tint(top, .55)); x.beginPath(); x.moveTo(w * .31, 0); x.quadraticCurveTo(w * .5, h * .20, w * .69, 0); x.fill(); x.fillStyle = css(skin); x.beginPath(); x.moveTo(w * .35, 0); x.quadraticCurveTo(w * .5, h * .145, w * .65, 0); x.fill();
      if (o.pocket !== false) { x.strokeStyle = thread; x.lineWidth = 4; x.beginPath(); x.roundRect(w * .62, h * .30, w * .20, h * .22, 8); x.stroke(); x.beginPath(); x.moveTo(w * .62, h * .355); x.lineTo(w * .82, h * .355); x.stroke(); }
      x.setLineDash([11, 8]); x.lineWidth = 3; x.strokeStyle = thread; for (const y of [.90, .94]) { x.beginPath(); x.moveTo(0, y * h); x.lineTo(w, y * h); x.stroke(); }
    }), m = paint(0xffffff, { map: front, rough: .92 }); m.transparent = true;
    const high = neck - chest + .02, print = put(rig.bone.chest, new THREE.PlaneGeometry(W * 1.96, high * .985), m, [0, (chest - .02 + neck) / 2 - chest, D + .0022]); print.castShadow = false;
  }
  if (!person && !bot) rig.box('chest', [0, lerp(chest, neck, .34), D * .99], [W * 1.25, (neck - chest) * .95, .012], paint(belly, { rough: .9 }), .004);
  if (o.skirt && person) put(rig.bone.hips, facet(new THREE.CylinderGeometry(1.0, 1.42, hip * .52, 4).rotateY(Math.PI / 4)), cloth(c.skirt ?? top), [0, -hip * .20, 0]).scale.set(W * 1.43, 1, D * 1.55);
  for (const [s, n] of SIDES) {
    const elbow = sh - reachOf * .49, wrist = sh - reachOf * .95, knee = hip * .52, ankle = hip * .16, bare = person && o.sleeves === 'short', leg = o.skirt && person ? flesh : trousers;
    rig.box('arm' + n, [s * S, (sh + A * .95 + elbow - A * (bare ? -.1 : .5)) / 2, 0], [A * 2.02, sh + A * .95 - elbow + A * (bare ? -.1 : .5), A * 2.04], shirt);
    if (bare) rig.box('arm' + n, [s * S, elbow + A * .1, 0], [A * 1.86, A * 1.7, A * 1.88], flesh);
    rig.box('fore' + n, [s * S, (elbow + A * .55 + wrist) / 2, 0], [A * 1.92, elbow + A * .55 - wrist, A * 1.94], bare ? flesh : shirt);
    if (person && !bare) rig.box('fore' + n, [s * S, wrist + A * .16, 0], [A * 2.02, A * .34, A * 2.04], cloth(tint(top, .72)), .004);
    hand(rig, n, A * .96, bot ? paint(0x3a4152, { rough: .4 }) : c.hands ? paint(c.hands) : flesh);
    rig.box('leg' + n, [s * X, (hip + knee - L * .5) / 2, 0], [L * 2 * .995, hip - knee + L * .5, D * 1.94], leg); rig.box('shin' + n, [s * X, (knee + L * .4 + ankle * .5) / 2, 0], [L * 1.97, knee + L * .4 - ankle * .5, D * 1.88], leg);
    rig.box('foot' + n, [s * X, hip * .085, D * .22], [L * 2.06, hip * .17, D * 2.5], boots); rig.box('foot' + n, [s * X, hip * .018, D * .22], [L * 2.12, hip * .036, D * 2.56], paint(tint(shoe, person ? .62 : .8), { rough: .9 }), .004);
  }
  const deepHead = R * .94; rig.box('head', [0, headY, 0], [R * 2, R * 2, deepHead * 2], flesh, .014);
  const F = { bone: 'head', at: [0, R, 0], r: [R, R, deepHead], R, flat: deepHead }, on = (at, size, m, r) => rig.box('head', [at[0] * R, headY + at[1] * R, at[2] * R], size.map(x => x * R), m, r);
  if (bot) {
    on([0, 0, .94], [1.72, 1.40, .06], paint(0x10141f, { rough: .15 }), .01); F.flat = R * .975; F.sheet = 1.66; const trim = paint(c.trim ?? 0xff8a4c, { rough: .4 });
    on([0, 1.22, 0], [.10, .46, .10], flesh); on([0, 1.52, 0], [.26, .26, .26], new THREE.MeshBasicMaterial({ color: new THREE.Color(c.glow ?? 0x62e6ff).multiplyScalar(2.2) })); for (const s of [-1, 1]) on([s * 1.08, 0, 0], [.20, .62, .62], trim);
    rig.box('chest', [0, lerp(chest, neck, .5), D], [W * 1.1, (neck - chest) * .5, .014], trim, .005);
  }
  if (kind === 'animal') species(o.species || 'cat', { rig, R, D, hip, headY, skin, belly, c, on, flesh });
  if (kind === 'creature') { if (o.ears !== false) for (const s of [-1, 1]) { on([s * .72, 1.22, 0], [.40, .52, .40], flesh); on([s * .86, 1.60, 0], [.24, .36, .24], paint(c.horns ?? tint(skin, 1.3))); } if (o.fur) { const r = random(5), tuft = paint(tint(skin, .86), { rough: 1 }); for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, y = lerp(hip, neck, r()), z = (r() - .5) * D * 1.8; rig.box('chest', [s * W * (1 + r() * .03), y, z], [.05, .05 + r() * .03, .05], tuft, .004); } for (let i = 0; i < 12; i++) on([(i % 6 - 2.5) * .36, 1.02 + r() * .1, (i < 6 ? .35 : -.5) + r() * .2], [.34, .26 + r() * .2, .34], tuft); } }
  drawnFace(rig, F, { ...o, kind, skin, belly }); dress(rig, F, { ...o, kind, skin, W, D, S, sh, chest, hip, neck, cloth });
  rig.plan = { ...P, torso: D * 1.12, A: reachOf, limb: A * .62, wide: S * .95, legX: X, sh, neck, headY, chest, kind, spread: .035, pole: [.22, -.6, -.8], snug: .84, ribs: W * .62 }; return rig;
}

function species(name, { rig, R, D, hip, headY, skin, belly, c, on, flesh }) {
  const ear = (at, size, m = flesh, inner = null) => { for (const [s, n] of SIDES) { rig.box('ear' + n, [s * at[0] * R, headY + at[1] * R, (at[2] || 0) * R], size.map(x => x * R), m); if (inner) rig.box('ear' + n, [s * at[0] * R, headY + (at[1] - .04) * R, ((at[2] || 0) + size[2] / 2) * R], [size[0] * .55 * R, size[1] * .66 * R, .02 * R], paint(inner), .002); } };
  const nose = (color, w = .24, y = -.16) => on([0, y, .98], [w, w * .72, .16], paint(color, { rough: .4 })), tail = (parts, color = skin) => parts.forEach(([y, z, w, h, d], i) => rig.box('tail', [0, hip + y * R, -D - z * R], [w * R, h * R, d * R], paint(i === parts.length - 1 ? c.tip ?? color : color, { rough: .85 })));
  const pink = c.nose ?? 0xe08a90, black = c.nose ?? 0x221a1e;
  ({
    cat: () => { ear([.62, 1.22], [.46, .52, .22], flesh, 0xf0a0a0); nose(pink, .20); tail([[.1, .3, .22, .22, .7], [.5, .72, .22, .9, .22], [1.1, .72, .24, .4, .24]]); },
    dog: () => { ear([1.10, .45], [.24, 1.05, .52], paint(c.ears ?? tint(skin, .6), { rough: .9 })); on([0, -.20, 1.04], [.70, .28, .24], paint(belly, { rough: .85 })); on([0, -.12, 1.18], [.28, .18, .12], paint(black)); tail([[.2, .25, .24, .24, .5], [.6, .5, .24, .6, .24]]); },
    bear: () => { ear([.74, 1.08], [.50, .44, .28], flesh, tint(skin, 1.3)); nose(black, .34); tail([[.1, .12, .4, .4, .3]]); },
    panda: () => { ear([.74, 1.08], [.50, .44, .28], paint(0x22222c)); nose(black, .30); tail([[.1, .12, .4, .4, .3]]); },
    rabbit: () => { ear([.42, 1.72], [.36, 1.42, .20], flesh, 0xf3b3b3); nose(pink, .18); tail([[.1, .15, .5, .5, .4]], belly); },
    fox: () => { ear([.66, 1.26], [.50, .62, .22], flesh, 0x2a1c1a); on([0, -.20, 1.10], [.50, .26, .40], paint(belly, { rough: .85 })); on([0, -.14, 1.32], [.20, .16, .10], paint(black)); tail([[.1, .35, .4, .4, .6], [.35, .95, .56, .56, .7], [.5, 1.45, .40, .40, .4]]); },
    mouse: () => { ear([1.0, 1.02], [.86, .86, .16], flesh, 0xf2a7a0); nose(pink, .18); tail([[-.1, .5, .10, .10, 1], [.1, 1.1, .10, .5, .10]], 0xf2a7a0); },
    pig: () => { ear([.70, 1.06, .2], [.44, .34, .30]); on([0, -.26, 1.06], [.66, .46, .26], paint(tint(skin, .88), { rough: .7 })); for (const s of [-1, 1]) on([s * .15, -.26, 1.20], [.12, .16, .03], paint(tint(skin, .45)), .002); tail([[.3, .12, .14, .30, .14], [.45, .24, .14, .14, .24]]); },
    lion: () => { const mane = paint(c.mane ?? 0x9a5320, { rough: 1 }); on([0, .02, -.30], [2.90, 2.90, .80], mane); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; on([Math.sign(Math.cos(a)) * Math.min(1.5, Math.abs(Math.cos(a)) * 2), Math.sign(Math.sin(a)) * Math.min(1.5, Math.abs(Math.sin(a)) * 2), -.1], [.5, .5, .5], mane); } ear([.80, 1.50, .2], [.40, .34, .26]); nose(black, .30); tail([[.1, .4, .16, .16, .9], [.6, .85, .16, .9, .16], [1.1, .85, .36, .36, .36]], skin); },
    frog: () => { for (const s of [-1, 1]) on([s * .44, 1.06, .52], [.66, .42, .66], flesh); },
    bird: () => { on([0, -.20, 1.16], [.44, .24, .50], paint(c.beak ?? 0xf2a02c, { rough: .5 })); on([0, 1.16, -.1], [.22, .40, .6], paint(c.tip ?? skin)); tail([[.3, .4, .9, .16, .8]]); },
  }[name] || (() => {}))();
}

// ---------------------------------------------------------------- hair, clothes, hats

function dress(rig, F, o) {
  const { R } = F, c = o.colors || {}, hair = c.hair ?? 0x5a3020, g = rig.face, person = o.kind === 'person', on = (at, size, m, turn) => put(g, slab(...size.map(x => x * R), .010, 2), m, at.map(x => x * R), turn), locks = [1, .88, 1.14, .95].map(k => paint(tint(hair, k), { rough: .8 }));
  const style = o.hair ?? 'short', wear = [].concat(o.wear || []), covered = wear.some(w => ['cap', 'beanie', 'tophat', 'chef', 'hardhat'].includes(w));
  if (person && style !== 'bald') {
    const lid = covered ? .06 : .24; on([0, 1.02 + lid / 2 - .02, -.04], [2.14, lid + .06, 2.06], locks[0]); on([0, .42, -1.0], [2.14, 1.34, .22], locks[1]); for (const s of [-1, 1]) on([s * 1.02, .58, -.38], [.14, .98, 1.28], locks[0]);
    if (style === 'short') { on([.10, .88, .95], [1.94, .26, .20], locks[0]); if (!covered) { on([-.14, 1.30, .06], [1.82, .16, 1.72], locks[2]); on([.62, .78, .98], [.62, .28, .18], locks[3]); } }
    if (style === 'spiky') { const r = random(4); for (let i = 0; i < 15; i++) put(g, spike(R * .26, R * (.55 + r() * .3)), locks[i % 4], [(i % 5 - 2) * .42 * R, R * (1.42 + r() * .08), (Math.floor(i / 5) - 1) * .62 * R], [(Math.floor(i / 5) - 1) * -.30 + .18, 0, (i % 5 - 2) * -.20]); for (let i = 0; i < 4; i++) put(g, spike(R * .22, R * .44), locks[i % 3], [(i - 1.5) * .50 * R, R * .86, R * .98], [Math.PI - .12, 0, (i - 1.5) * .1]); }
    if (style === 'curly' || style === 'afro') { const big = style === 'afro', cell = R * (big ? .40 : .34), e = big ? 1.46 : 1.14, high = big ? 1.75 : 1.34, r = random(7), k = new Set(Array.from({ length: 260 }, (_, i) => r() > (big ? .14 : .34) ? i : -1)); let i = 0; put(g, voxels((x, y, z) => { const X = Math.abs(x) / R, Y = y / R + .2, Z = z / R, shell = X > 1 || Y > 1 || Z < -.94, out = X > e - .34 || Y > high - .36 || Z < -e + .30; return X < e && Y < high && Z > -e && Z < (Y > .78 ? 1.22 : .55) && Y > (Z > .1 ? .55 : -.45) && shell && (!out || k.has(i++ % 260)) && Math.hypot(X / e, Math.max(0, Y) / high, Z / e) < 1.46; }, [R * 1.8, R * 2, R * 1.8], cell, hair, { vary: .14 }), paint(0xffffff, { vertex: true, rough: 1 }), [0, R * .2, 0]); }
    if (['long', 'bob', 'ponytail', 'bun'].includes(style)) {
      on([-.36, .86, .97], [1.32, .30, .18], locks[2]); on([.66, .78, .97], [.74, .44, .18], locks[0]); if (!covered) on([0, 1.30, -.10], [1.86, .12, 1.70], locks[2]); const drop = style === 'long' ? 2.6 : style === 'bob' ? 1.45 : 0;
      if (drop) { on([0, 1.0 - drop / 2, -1.04], [2.24, drop, .30], locks[1]); for (const s of [-1, 1]) { on([s * 1.10, 1.0 - drop * .46, -.30], [.22, drop * .92, 1.30], locks[0]); on([s * 1.06, 1.0 - drop * .36, .62], [.20, drop * .70, .46], locks[3]); } }
      if (style === 'ponytail') { on([0, .66, -1.28], [.50, .50, .36], paint(c.band ?? c.top ?? 0xd9483b)); on([0, -.02, -1.52], [.62, 1.50, .46], locks[2], [.16, 0, 0]); on([0, -.92, -1.66], [.42, .60, .34], locks[0], [.16, 0, 0]); } if (style === 'bun') { on([0, 1.52, -.40], [.90, .66, .90], locks[2]); }
    }
  }
  if (o.beard) { const m = paint(c.beard ?? hair, { rough: 1 }); for (const s of [-1, 1]) on([s * .86, -.42, .52], [.36, 1.0, 1.02], m); on([0, -.94, .60], [1.94, .34, 1.02], m); for (const s of [-1, 1]) on([s * .50, -.28, 1.0], [.46, .13, .14], m); }
  if (o.moustache) for (const s of [-1, 1]) on([s * .22, -.31, 1.0], [.46, .16, .16], paint(c.beard ?? hair, { rough: .9 }), [0, 0, -s * .16]);
  const hat = paint(c.hat ?? 0xd9483b, { rough: .8 }), body = rig.bone.chest, tx = (at, size, m, turn) => put(body, slab(...size, .008, 2), m, [at[0], at[1] - o.chest, at[2]], turn);
  for (const w of wear) ({
    glasses: () => { const m = paint(c.glasses ?? 0x1c1c26, { rough: .35 }); for (const s of [-1, 1]) { const x = s * .41; for (const q of [-1, 1]) { on([x, .03 + q * .33, 1.05], [.62, .07, .07], m); on([x + q * .29, .03, 1.05], [.07, .70, .07], m); } on([s * .90, .10, .50], [.05, .08, 1.1], m).position.x = s * R * 1.04; } on([0, .08, 1.05], [.22, .07, .07], m); },
    cap: () => { on([0, 1.22, -.04], [2.26, .50, 2.18], hat); on([0, 1.02, 1.30], [1.90, .11, .92], hat); on([0, 1.50, -.04], [.30, .08, .30], hat); }, beanie: () => { on([0, 1.30, -.02], [2.20, .62, 2.12], hat); on([0, .98, 0], [2.34, .30, 2.26], paint(tint(c.hat ?? 0xd9483b, .78), { rough: 1 })); on([0, 1.76, 0], [.46, .40, .46], paint(0xfff6e8)); },
    tophat: () => { const m = paint(c.hat ?? 0x1d1a2b, { rough: .6 }); on([0, 1.12, 0], [2.90, .14, 2.80], m); on([0, 1.80, 0], [1.84, 1.30, 1.76], m); on([0, 1.30, 0], [1.90, .26, 1.82], paint(c.trim ?? 0xc0392b)); }, crown: () => { const m = paint(c.hat ?? 0xf2c14e, { rough: .3, metal: .6 }), y = person && style !== 'bald' ? 1.46 : 1.16; for (const s of [-1, 1]) { on([s * .74, y, 0], [.10, .34, 1.56], m); on([0, y, s * .74], [1.56, .34, .10], m); for (const q of [-1, 0, 1]) { on([q * .70, y + .28, s * .74], [.24, .26, .10], m); on([s * .74, y + .28, q * .70], [.10, .26, .24], m); } } },
    chef: () => { const m = paint(0xfffaf2, { rough: 1 }); on([0, 1.20, 0], [1.96, .44, 1.90], m); on([0, 1.76, 0], [2.40, .74, 2.30], m); }, hardhat: () => { const m = paint(c.hat ?? 0xf6b92c, { rough: .35 }); on([0, 1.26, 0], [2.24, .52, 2.16], m); on([0, 1.02, .16], [2.56, .10, 2.66], m); on([0, 1.56, 0], [.36, .14, 2.0], m); },
    headphones: () => { const m = paint(c.hat ?? 0x22222e, { rough: .4 }), y = person && style !== 'bald' ? 1.48 : 1.10; on([0, y, 0], [2.50, .14, .30], m); for (const s of [-1, 1]) { on([s * 1.19, y * .55, 0], [.12, y, .30], m); on([s * 1.20, 0, 0], [.30, .74, .70], m); } }, horns: () => { for (const s of [-1, 1]) { on([s * .56, 1.26, .1], [.28, .42, .28], paint(c.horns ?? 0xf3dfb4)); on([s * .70, 1.58, .1], [.20, .34, .20], paint(c.horns ?? 0xf3dfb4)); } },
    halo: () => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.5, 1.4) }); for (const s of [-1, 1]) { on([s * .66, 1.80, 0], [.12, .10, 1.44], m).castShadow = false; on([0, 1.80, s * .66], [1.44, .10, .12], m).castShadow = false; } },
    scarf: () => { if (!o.W) return; const m = paint(c.scarf ?? 0xd9483b, { rough: 1 }); tx([0, o.neck - .004, 0], [o.W * 1.5, .062, o.D * 2.3], m); tx([.05, o.neck - .10, o.D * 1.08], [.066, .18, .022], m); }, tie: () => { if (!o.W) return; const m = paint(c.tie ?? 0xc0392b, { rough: .6 }); tx([0, o.neck - .022, o.D * 1.05], [.046, .036, .016], m); tx([0, o.neck - .12, o.D * 1.04], [.040, .17, .012], m); },
    apron: () => { if (!o.W) return; const m = paint(c.apron ?? 0xfff3dd, { rough: 1 }); tx([0, o.chest + .02, o.D * 1.05], [o.W * 1.35, .18, .012], m); put(rig.bone.hips, slab(o.W * 1.7, .20, .014, .006, 2), m, [0, -.02, o.D * 1.10]); }, backpack: () => { if (!o.W) return; const m = paint(c.backpack ?? 0xe8735a, { rough: .9 }); tx([0, lerp(o.chest, o.neck, .42), -o.D * 1.75], [o.W * 1.5, .24, o.D * 1.4], m); tx([0, lerp(o.chest, o.neck, .2), -o.D * 2.6], [o.W * 1.0, .10, o.D * .5], paint(tint(c.backpack ?? 0xe8735a, .8))); for (const s of [-1, 1]) tx([s * o.W * .62, lerp(o.chest, o.neck, .5), o.D * 1.02], [.034, .24, .010], m); },
    cape: () => { if (!o.W) return; const m = paint(c.cape ?? 0xc0392b, { rough: .9 }); tx([0, (o.neck + o.hip * .5) / 2, -o.D * 1.28], [o.W * 2.15, o.neck - o.hip * .5, .016], m, [.10, 0, 0]); },
  }[w] || (() => { throw new Error(`unknown thing to wear: "${w}"`); }))();
}

// ---------------------------------------------------------------- things with faces, in cubes

function thing(o) {
  const shape = o.shape || 'ball', c = o.colors || {}, skin = c.body ?? 0xffc04d, legs = o.legs !== false, arms = o.arms !== false, stand = legs ? .20 : 0;
  const [a, b, d] = { ball: [.4, .4, .4], egg: [.34, .42, .34], drop: [.35, .42, .33], box: [.36, .38, .26], disc: [.5, .26, .42], capsule: [.26, .42, .26], star: [.46, .46, .16], heart: [.44, .42, .20], brain: [.42, .36, .40], phone: [.26, .42, .08], cup: [.30, .36, .30], book: [.30, .40, .12], coin: [.42, .42, .10], cloud: [.50, .34, .30], germ: [.40, .40, .40], cell: [.42, .40, .36] }[shape] || [.4, .4, .4];
  const y = stand + b, sh = y - b * .1, reachOf = .30, w = .034, front = d > .2 ? d * .55 : 0, bones = { hips: [null, 0, stand + .05, 0], chest: ['hips', 0, stand + .06, 0], head: ['chest', 0, stand + .07, 0] }, limb = paint(c.limbs ?? tint(skin, .55), { rough: .8 }), lx = Math.min(.13, a * .45);
  for (const [s, n] of SIDES) Object.assign(bones, { ['arm' + n]: ['chest', s * a * .95, sh, front], ['fore' + n]: ['arm' + n, s * (a + .06), sh - reachOf * .46, front], ['hand' + n]: ['fore' + n, s * (a + .07), sh - reachOf * .92, front + .02], ['leg' + n]: ['hips', s * lx, stand + .05, 0], ['shin' + n]: ['leg' + n, s * lx, stand * .55 + .01, .004], ['foot' + n]: ['shin' + n, s * lx, .045, 0] });
  const rig = skeleton(bones), by = y - (stand + .07), hold = new THREE.Group(); hold.position.y = by; rig.bone.head.add(hold);
  const bar = (bone, p, q, k) => { const u = new THREE.Vector3(...p), v = new THREE.Vector3(...q), r = rig.bone[bone].rest, m = put(rig.bone[bone], slab(k * 2, u.distanceTo(v) + k, k * 2, .005, 2), limb, u.clone().lerp(v, .5).sub(new THREE.Vector3(...r)).toArray()); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.sub(u).normalize()); };
  for (const [s, n] of SIDES) { if (arms) { bar('arm' + n, bones['arm' + n].slice(1), bones['fore' + n].slice(1), w); bar('fore' + n, bones['fore' + n].slice(1), bones['hand' + n].slice(1), w * .96); hand(rig, n, w * 1.15, c.hands ? paint(c.hands) : limb); } if (legs) { bar('leg' + n, bones['leg' + n].slice(1), bones['shin' + n].slice(1), w); bar('shin' + n, bones['shin' + n].slice(1), bones['foot' + n].slice(1), w * .97); rig.box('foot' + n, [s * lx, .03, .025], [.085, .06, .15], c.shoes ? paint(c.shoes) : limb); } }
  if (!arms) rig.hands = null;
  // What the shape is made of, in -1..1 each way. A flat patch in front keeps the face on one plane.
  const four = (x, y, z) => x ** 4 + y ** 4 + z ** 4 < 1, round = (x, y) => x * x + y * y < 1, inStar = (x, y) => { const q = Math.atan2(x, y), r = Math.hypot(x, y), k = Math.abs(((q / TAU * 5) % 1 + 1.5) % 1 - .5) * 2; return r < lerp(1.06, .50, k); }, inHeart = (x, y) => { const X = x * 1.16, Y = y * 1.12 + .18; return (X * X + Y * Y - 1) ** 3 - X * X * Y ** 3 * 1.35 < 0; };
  const balls = list => (x, y, z) => list.some(([p, q, r]) => ((x - p) / r) ** 4 + ((y - q) / (r * 1.25)) ** 4 + z ** 4 < 1);
  const inside = { ball: four, egg: (x, y, z) => four(x * (y > 0 ? 1 + y * .25 : 1), y, z), drop: (x, y, z) => y < .1 ? four(x, (y - .1) * .9, z) : Math.max(Math.abs(x), Math.abs(z)) < (1 - y) * .98 + .06, box: () => true, disc: (x, y, z) => x ** 4 + z ** 4 < 1, capsule: (x, y, z) => four(x, y ** 3, z), star: inStar, heart: inHeart, brain: (x, y, z) => four(x * .98, y * .98, z) && !(Math.abs(x) < .12 && y > .62), phone: () => true, book: () => true, cup: () => true, coin: (x, y) => round(x, y), cloud: balls([[0, .1, .62], [-.58, -.28, .44], [.58, -.24, .44], [.30, .42, .42], [-.26, .36, .40]]), germ: (x, y, z) => four(x * 1.22, y * 1.22, z * 1.22), cell: four }[shape] || four;
  const smooth = ['box', 'phone', 'book', 'cup'].includes(shape), pad = !['star', 'heart', 'coin', 'disc', 'drop'].includes(shape), cell = Math.max(a, b) / 7, r = random(9), soft = paint(0xffffff, { vertex: true, rough: o.metal ? .3 : .85, metal: o.metal ? .6 : 0, opacity: shape === 'cell' ? .92 : 1 });
  const F = { bone: 'head', at: [0, by, 0], r: [a, b, d], R: Math.min(a, b) * .78, flat: d }, plain = paint(skin, { rough: .7 });
  if (smooth) { put(hold, slab(a * 2, b * 2, d * 2, .014, 2), shape === 'phone' ? paint(0x1c1f2c, { rough: .35 }) : plain); if (shape === 'phone') { put(hold, slab(a * 1.80, b * 1.84, .02, .004, 2), paint(skin, { rough: .25, emissive: skin, glow: .5 }), [0, 0, d]); F.flat = d + .012; } if (shape === 'book') { put(hold, slab(a * 1.94, b * 1.92, d * 1.5, .004, 2), paint(0xfff6e2, { rough: 1 }), [.04, 0, 0]); } if (shape === 'cup') { const m = paint(c.trim ?? 0x5a3522, { rough: .4 }); put(hold, slab(a * 1.76, .012, d * 1.76, .004, 2), m, [0, b, 0]); for (const q of [-1, 1]) put(hold, slab(.16, .06, .06, .008, 2), plain, [a + .07, q * .10, 0]); put(hold, slab(.06, .26, .06, .008, 2), plain, [a + .15, 0, 0]); } }
  else {
    const solid = (x, y, z) => { const X = x / a, Y = y / b, Z = z / d; return inside(X, Y, Z) || (pad && Math.abs(X) < .74 && Math.abs(Y) < .70 && Z > 0); }, groove = shape === 'brain' ? (x, y, z) => Math.sin(x * 31 + Math.sin(y * 24) * 2.2) + Math.sin(y * 27 + z * 19) > .75 && !(z > d * .8 && Math.abs(x) < a * .7) ? tint(skin, .80) : skin : null;
    put(hold, voxels(solid, [a, b, d], cell, skin, { paintAt: groove, vary: .035 }), soft); F.flat = Math.max(1, Math.round(d / cell)) * cell; if (shape === 'star') F.R = a * .58; if (shape === 'heart') F.R = a * .68; if (shape === 'coin') F.R = a * .72; if (shape === 'disc') { F.R = b * .95; F.flat = Math.round(d / cell) * cell; }
    if (shape === 'germ') { const m = paint(tint(skin, .7), { rough: .8 }); for (let i = 0; i < 20; i++) { const v = 1 - (i + .5) / 10, q = i * 2.399, k = Math.sqrt(1 - v * v), n = [Math.cos(q) * k, v, Math.sin(q) * k]; if (n[2] > .55) continue; const big = Math.max(...n.map(Math.abs)); put(hold, slab(.07, .07, .07, .006, 2), m, n.map(x => x / big * a * .92)); } }
  }
  rig.plan = { R: F.R, hip: stand + .05, limb: w * .8, torso: a, A: reachOf * .92, sh, neck: stand + .07, headY: y, chest: stand + .06, kind: 'thing', legs, low: !legs, pole: [.5, -.6, -.6], body: { at: [0, y, 0], r: [a, b, d], box: true } }; rig.tall = o.height || .9; rig.unit = y + b; rig.scale.setScalar(rig.tall / rig.unit);
  drawnFace(rig, F, { ...o, kind: 'thing', skin }); const worn = { ...F, R: Math.min(a, b) }; worn.r = [a, b, d]; dress(rig, worn, { ...o, kind: 'thing', skin }); rig.hold = hold; return rig;
}
