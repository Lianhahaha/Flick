// Ready-made actors: people, animals, creatures, robots, and things with faces.
// One rig, one way to act. A body is measured in fractions of its height, then scaled to metres.
import { THREE, sculpt, boxed, paint, put, eye, tube, slab, lerp, clamp, noise, blink, reach, TAU, look } from '../kit.js';
import { toyActor } from './toy.js';
import { arms, pulse } from './arms.js';
import { uncanny, fingers } from './anomaly.js';

const tint = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
const pick = (o, names) => Object.fromEntries(names.filter(n => o[n] !== undefined).map(n => [n, o[n]]));

// R head radius, hip joint height, torso radius, limb radius, wide = shoulder offset
const PLANS = {
  adult: { R: .142, hip: .41, torso: .088, limb: .031, wide: .112, legX: .05, tall: 1.68 },
  teen: { R: .160, hip: .38, torso: .080, limb: .029, wide: .100, legX: .046, tall: 1.5 },
  child: { R: .198, hip: .27, torso: .088, limb: .032, wide: .100, legX: .05, tall: 1.05 },
  elder: { R: .156, hip: .37, torso: .100, limb: .030, wide: .112, legX: .052, tall: 1.55, stoop: .20 },
  animal: { R: .205, hip: .235, torso: .118, limb: .042, wide: .118, legX: .066, tall: .9 },
  creature: { R: .235, hip: .20, torso: .205, limb: .060, wide: .205, legX: .10, tall: 1.9 },
  robot: { R: .165, hip: .29, torso: .120, limb: .028, wide: .150, legX: .066, tall: 1.2 },
};

/** How each feeling looks. Eyes first, then the mouth, then the spine. */
export const FEEL = {
  neutral: { open: .92, squint: .08, slant: 0, pupil: .46, brow: 0, tilt: 0, smile: .10, head: [0, 0, 0], chest: 0, life: 1 },
  deadpan: { open: .62, squint: .22, slant: 0, pupil: .40, brow: -.15, tilt: 0, smile: -.12, head: [0, 0, 0], chest: 0, life: .5 },
  tender: { open: .78, squint: .30, slant: .16, pupil: .62, brow: .25, tilt: .30, smile: .48, head: [.06, 0, .13], chest: .03, life: .7 },
  whisper: { open: .86, squint: .12, slant: .06, pupil: .56, brow: .2, tilt: .12, smile: .05, head: [.10, 0, .06], chest: .14, life: .6 },
  wonder: { open: 1.14, squint: 0, slant: .10, pupil: .70, brow: .85, tilt: .20, smile: .30, head: [-.14, 0, .05], chest: -.05, life: .8, gape: .16 },
  joy: { open: .88, squint: .55, slant: .06, pupil: .58, brow: .6, tilt: .10, smile: 1, head: [-.07, 0, .05], chest: -.08, life: 1.9, gape: .10 },
  amused: { open: .78, squint: .42, slant: 0, pupil: .50, brow: .35, tilt: -.10, smile: .72, head: [-.02, 0, .10], chest: -.02, life: 1.2, skew: .25 },
  fear: { open: 1.20, squint: 0, slant: .28, pupil: .22, brow: .8, tilt: .55, smile: -.5, head: [-.06, 0, 0], chest: -.12, life: 2.6, shiver: 1, shrug: .5 },
  menace: { open: .68, squint: .30, slant: -.34, pupil: .28, brow: -.7, tilt: -.50, smile: .30, head: [.18, 0, 0], chest: .08, life: .5 },
  anger: { open: .84, squint: .38, slant: -.38, pupil: .30, brow: -.85, tilt: -.65, smile: -.72, head: [.08, 0, 0], chest: .10, life: 1.7, shrug: .3 },
  grief: { open: .50, squint: .26, slant: .34, pupil: .56, brow: .3, tilt: .65, smile: -.78, head: [.30, 0, .05], chest: .20, life: .5, tear: .8, shrug: -.3 },
  resigned: { open: .56, squint: .14, slant: .18, pupil: .46, brow: 0, tilt: .30, smile: -.35, head: [.15, 0, .07], chest: .15, life: .5, shrug: -.4 },
  longing: { open: .80, squint: .12, slant: .26, pupil: .64, brow: .35, tilt: .48, smile: -.08, head: [-.05, 0, .11], chest: .05, life: .6, tear: .35 },
  hope: { open: 1.02, squint: .12, slant: .16, pupil: .62, brow: .55, tilt: .32, smile: .42, head: [-.11, 0, .03], chest: -.06, life: .9, tear: .2 },
  awe: { open: 1.18, squint: 0, slant: .14, pupil: .76, brow: .95, tilt: .24, smile: .12, head: [-.19, 0, 0], chest: -.04, life: .5, gape: .26 },
  excited: { open: 1.08, squint: .30, slant: .05, pupil: .62, brow: .75, tilt: .05, smile: .95, head: [-.10, 0, .02], chest: -.10, life: 2.2, gape: .14 },
  cheerful: { open: .92, squint: .40, slant: .04, pupil: .54, brow: .45, tilt: .12, smile: .82, head: [-.04, 0, .08], chest: -.04, life: 1.4 },
  playful: { open: .86, squint: .36, slant: 0, pupil: .52, brow: .40, tilt: -.18, smile: .78, head: [-.03, 0, .14], chest: -.03, life: 1.5, skew: .35 },
  proud: { open: .84, squint: .25, slant: 0, pupil: .48, brow: .30, tilt: -.20, smile: .62, head: [-.16, 0, 0], chest: -.14, life: .9 },
  smug: { open: .66, squint: .34, slant: -.06, pupil: .44, brow: .20, tilt: -.30, smile: .55, head: [-.12, 0, -.06], chest: -.08, life: .7, skew: .45 },
  sarcastic: { open: .70, squint: .30, slant: 0, pupil: .44, brow: .45, tilt: -.12, smile: .28, head: [.02, 0, -.08], chest: 0, life: .8, skew: .50 },
  relief: { open: .80, squint: .30, slant: .20, pupil: .56, brow: .40, tilt: .25, smile: .55, head: [.10, 0, .04], chest: .10, life: .8, shrug: -.2 },
  nervous: { open: 1.0, squint: .05, slant: .24, pupil: .32, brow: .55, tilt: .35, smile: -.10, head: [.04, 0, .04], chest: .06, life: 2.0, shiver: .35, shrug: .35 },
  embarrassed: { open: .70, squint: .30, slant: .20, pupil: .40, brow: .35, tilt: .40, smile: .20, head: [.22, 0, .10], chest: .10, life: 1.0, shrug: .3 },
  shy: { open: .76, squint: .18, slant: .18, pupil: .58, brow: .30, tilt: .40, smile: .25, head: [.24, 0, .12], chest: .12, life: .7 },
  guilty: { open: .64, squint: .20, slant: .26, pupil: .40, brow: .25, tilt: .45, smile: -.30, head: [.26, 0, .06], chest: .14, life: .6, shrug: .2 },
  pleading: { open: 1.04, squint: .06, slant: .40, pupil: .70, brow: .80, tilt: .50, smile: -.30, head: [-.06, 0, .08], chest: -.02, life: 1.2, tear: .25 },
  sad: { open: .62, squint: .16, slant: .30, pupil: .54, brow: .25, tilt: .55, smile: -.55, head: [.22, 0, .05], chest: .16, life: .5, tear: .3 },
  bored: { open: .52, squint: .18, slant: .08, pupil: .42, brow: -.05, tilt: .20, smile: -.15, head: [.10, 0, .12], chest: .12, life: .35 },
  confused: { open: .96, squint: .20, slant: .10, pupil: .42, brow: .50, tilt: .35, smile: -.10, head: [.02, 0, .16], chest: 0, life: 1.1, skew: .30 },
  irritated: { open: .76, squint: .34, slant: -.22, pupil: .36, brow: -.55, tilt: -.30, smile: -.45, head: [.04, 0, 0], chest: .05, life: 1.1 },
  defiant: { open: .82, squint: .28, slant: -.24, pupil: .38, brow: -.50, tilt: -.45, smile: -.25, head: [-.10, 0, 0], chest: -.10, life: 1.0 },
  disgust: { open: .62, squint: .50, slant: -.10, pupil: .34, brow: -.40, tilt: -.20, smile: -.60, head: [.06, 0, -.10], chest: .08, life: 1.0, skew: .40 },
  shock: { open: 1.24, squint: 0, slant: .20, pupil: .26, brow: 1.0, tilt: .10, smile: -.30, head: [-.16, 0, 0], chest: -.14, life: 1.8, gape: .30 },
  panic: { open: 1.22, squint: 0, slant: .30, pupil: .20, brow: .90, tilt: .45, smile: -.60, head: [-.06, 0, 0], chest: -.12, life: 3.0, shiver: 1.2, shrug: .6, gape: .18 },
};
const BLANK = { gape: 0, tear: 0, shiver: 0, shrug: 0, skew: 0 };
export function feel(a, b = a, u = 1) {
  const p = { ...BLANK, ...(FEEL[a] || FEEL.neutral) }, q = { ...BLANK, ...(FEEL[b] || FEEL.neutral) }, o = {};
  for (const k in q) o[k] = Array.isArray(q[k]) ? q[k].map((x, i) => lerp(p[k][i], x, u)) : lerp(p[k] ?? 0, q[k], u);
  return o;
}

/**
 * actor({ kind, age, height, colors, hair, ... }) -> a rig that can act.
 *   kind    person | animal | creature | robot | thing | anomaly (form: smiler | hollow | blank)
 *   age     child | teen | adult | elder (people)
 *   species cat | dog | bear | rabbit | fox | mouse | pig | frog | bird | panda | lion (animals)
 *   shape   ball | egg | drop | box | disc | capsule | star | heart | brain (things)
 */
export function actor(o = {}) {
  const kind = o.kind || 'person';
  if (look.toy && kind === 'person') { const rig = toyActor(o); finish(rig, o); return rig; }
  return kind === 'thing' ? thing(o) : body(o, kind);
}

function body(o, kind) {
  const odd = kind === 'anomaly'; if (odd) kind = 'person';   // it has a person's body; the head, the neck and the hands are its own
  const P = { ...PLANS[kind === 'person' ? (PLANS[o.age] ? o.age : 'adult') : kind] }, c = o.colors || {}, wide = o.build === 'round' ? 1.28 : o.build === 'thin' ? .86 : 1;
  P.torso *= wide; P.wide *= lerp(1, wide, .6);
  const skin = c.skin ?? c.body ?? { person: 0xf0b592, animal: 0xe39a55, creature: 0x5b52b8, robot: 0xd9dde6 }[kind], belly = c.belly ?? (kind === 'animal' ? 0xfbeedd : tint(skin, 1.35));
  const top = kind === 'person' ? c.top ?? 0x4f7cc4 : c.top ?? skin, low = kind === 'person' ? c.bottom ?? 0x3b4568 : c.bottom ?? skin, shoe = c.shoes ?? (kind === 'person' ? 0xf1ece2 : skin);
  const { R, hip, torso: W, limb: L, wide: S, legX: X } = P, headY = 1 - R * 1.04, neck = headY - R * .90, sh = neck - (kind === 'creature' ? .02 : .035), chest = lerp(hip, sh, .5), A = (sh - hip) * (kind === 'creature' ? 1.25 : 1.12) + .05;
  const bones = { hips: [null, 0, hip, 0], chest: ['hips', 0, chest, 0], head: ['chest', 0, neck, 0] }, clay = [];
  const bot = kind === 'robot', smooth = kind === 'creature' ? .05 : kind === 'animal' ? .022 : .012;
  const waist = lerp(hip, chest, .55), slim = kind === 'person' ? (o.build === 'round' ? .82 : .88) : 1, flat = kind === 'person' && o.build === 'round' ? .74 : .88;   // big people are broad, not swollen
  clay.push({ bone: 'hips', a: [0, hip + .006, 0], r: W * .97, color: low, squash: [1.05, .82, .88] }, { bone: 'hips', a: [0, hip + .02, 0], b: [0, waist, 0], r: W * .96, r2: W * slim, color: top, squash: [1.04, 1, flat] }, { bone: 'chest', a: [0, waist, 0], b: [0, sh - W * .62, 0], r: W * slim, r2: W * .98, color: top, squash: [1.05, 1, flat] });
  if (kind !== 'creature') clay.push({ bone: 'chest', a: [-S * .62, sh - L * .6, 0], b: [S * .62, sh - L * .6, 0], r: L * 1.35, color: top });
  if (kind === 'person' && !odd) clay.push({ bone: 'chest', a: [0, sh - .01, 0], b: [0, neck + .03, .004], r: .034, color: skin });
  if (kind === 'animal' || kind === 'creature') clay.push({ bone: 'chest', a: [0, lerp(hip, chest, .6), W * .42], r: W * .72, color: belly });
  if (!bot && !odd) {
    clay.push({ bone: 'head', a: [0, headY, 0], r: R, color: skin, squash: [1, kind === 'person' ? 1.03 : .95, .95] });
    if (kind === 'person') clay.push({ bone: 'head', a: [0, headY - R * .40, R * .12], r: R * .70, color: skin, squash: [1.05, 1, 1] });
  }
  if (kind === 'person' && o.skirt) clay.push({ bone: 'hips', a: [0, hip + .02, 0], b: [0, hip * .52, 0], r: W, r2: W * 1.5, color: c.skirt ?? top, squash: [1, 1, .85] });
  for (const [s, n] of [[-1, 'L'], [1, 'R']]) {
    const a = [s * S, sh, 0], out = kind === 'person' || bot ? .26 : .46, b = [s * (S + A * .5 * out), sh - A * .49, -.004], h = [s * (S + A * out), sh - A * .95, .022], f = [s * X, hip - .01, 0], k = [s * X * 1.08, hip * .53, .006], e = [s * X * 1.1, hip * .15, 0];
    bones['arm' + n] = ['chest', ...a]; bones['fore' + n] = ['arm' + n, ...b]; bones['hand' + n] = ['fore' + n, ...h];
    bones['leg' + n] = ['hips', ...f]; bones['shin' + n] = ['leg' + n, ...k]; bones['foot' + n] = ['shin' + n, ...e];
    const bare = kind === 'person' && o.sleeves === 'short' ? skin : top;
    clay.push({ bone: 'arm' + n, a, b, r: L * 1.22, r2: L * 1.02, color: top }, { bone: 'fore' + n, a: b, b: h, r: L * .98, r2: L * .84, color: bare });
    const bareLeg = kind === 'person' && o.skirt ? skin : low;
    clay.push({ bone: 'leg' + n, a: f, b: k, r: L * 1.5, r2: L * 1.22, color: bareLeg }, { bone: 'shin' + n, a: k, b: e, r: L * 1.18, r2: L, color: bareLeg }, { bone: 'foot' + n, a: [e[0], L * .95, -L * .2], b: [e[0], L * .85, L * 2.3], r: L * 1.1, r2: L * 1.08, color: shoe, squash: [1.05, .86, 1] });
  }
  const r = [R * (kind === 'person' ? 1 : 1.02), R * (kind === 'person' ? 1.03 : .95), R * .95], face = { bone: 'head', at: [0, headY - neck, 0], r, R };
  if (kind === 'animal') species(o.species || 'cat', { bones, clay, headY, neck, R, skin, belly, c, hip, W });
  if (kind === 'creature') for (const s of [-1, 1]) if (o.ears !== false) clay.push({ bone: 'head', a: [s * R * .55, headY + R * .72, 0], b: [s * R * .82, headY + R * 1.25, -.01], r: R * .22, r2: R * .09, color: skin });
  if (kind === 'person' && !odd) for (const s of [-1, 1]) clay.push({ bone: 'head', a: [s * R * .97, headY - R * .08, -R * .05], r: R * .19, color: tint(skin, .96), squash: [.6, 1.15, .9] });
  const fur = o.fur && { length: R * (o.fur === 'long' ? .24 : .13), density: 46 / R, layers: 22, droop: .5, tip: c.tip ?? tint(skin, 1.5), root: .5 };
  const rig = sculpt({ bones, clay, detail: bot ? 110 : 120, blend: smooth, fur: fur || null, material: paint(0xffffff, { vertex: true, rough: bot ? .34 : kind === 'person' ? .62 : .85, metal: bot ? .25 : 0, wrap: kind === 'person' ? .28 : .12 }) });
  rig.plan = { ...P, A, sh, neck, headY, chest, kind }; rig.tall = o.height || P.tall; rig.scale.setScalar(rig.tall);
  if (bot) {
    const shell = paint(skin, { rough: .32, metal: .25 }), dark = paint(0x10141f, { rough: .12, metal: .2 });
    put(rig.bone.head, slab(R * 2.15, R * 1.75, R * 1.75, R * .45, 6), shell, face.at); put(rig.bone.head, slab(R * 1.78, R * 1.22, R * .3, R * .14, 5), dark, [0, face.at[1], R * .78]);
    face.flat = R * .95; face.r = [R * 1.1, R, R];
    const tip = new THREE.MeshBasicMaterial({ color: new THREE.Color(c.glow ?? 0x62e6ff).multiplyScalar(2.2) }); put(rig.bone.head, new THREE.CylinderGeometry(R * .035, R * .05, R * .5, 12), shell, [0, face.at[1] + R * 1.08, 0]); put(rig.bone.head, new THREE.SphereGeometry(R * .12, 20, 14), tip, [0, face.at[1] + R * 1.38, 0]).castShadow = false;
    for (const s of [-1, 1]) put(rig.bone.head, new THREE.CylinderGeometry(R * .26, R * .26, R * .16, 28), paint(c.trim ?? 0xff8a4c, { rough: .4 }), [s * R * 1.1, face.at[1], 0], [0, 0, Math.PI / 2]);
    put(rig.bone.chest, slab(W * .9, W * .62, W * .2, W * .08), paint(c.trim ?? 0xff8a4c, { rough: .4 }), [0, W * .25, W * .86]);
  }
  if (odd) { for (const n of ['L', 'R']) fingers(rig, n, L, c.skin ?? { hollow: 0xb9bdb4, blank: 0xd8c9ba }[o.form] ?? 0xd9a27c); uncanny(rig, face, o, dress); finish(rig, o); return rig; }
  for (const n of ['L', 'R']) hand(rig, n, L, kind === 'person' ? skin : bot ? 0x3a4152 : c.hands ?? skin, kind, o);
  addFace(rig, face, { ...o, kind, skin }); dress(rig, face, { ...o, kind, skin, W, S, sh, chest }); finish(rig, o);
  return rig;
}

function species(name, { bones, clay, headY, neck, R, skin, belly, c, hip, W }) {
  const ear = (a, b, r, r2, color = skin) => { for (const s of [-1, 1]) { const n = s < 0 ? 'L' : 'R'; bones['ear' + n] = ['head', s * a[0], headY + a[1], a[2] || 0]; clay.push({ bone: 'ear' + n, a: [s * a[0], headY + a[1], a[2] || 0], b: [s * b[0], headY + b[1], b[2] || 0], r, r2, color }); } };
  const snout = (z, r, color = belly) => clay.push({ bone: 'head', a: [0, headY - R * .34, R * .72], b: [0, headY - R * .36, R * z], r: R * r, r2: R * r * .86, color, squash: [1.2, .85, 1] });
  const tail = (pts, r, r2, color = skin) => { bones.tail = ['hips', 0, hip, -W * .8]; pts.slice(1).forEach((p, i) => clay.push({ bone: 'tail', a: [0, hip + pts[i][0] * W, -W * pts[i][1]], b: [0, hip + p[0] * W, -W * p[1]], r: W * lerp(r, r2, i / (pts.length - 1)), r2: W * lerp(r, r2, (i + 1) / (pts.length - 1)), color: i === pts.length - 2 ? c.tip ?? color : color })); };
  const at = R;
  ({
    cat: () => { ear([at * .52, at * .70], [at * .72, at * 1.28], R * .25, R * .07); snout(.92, .30); tail([[-.2, .8], [.1, 1.8], [1.2, 2.4], [2.1, 2.1]], .24, .17); },
    dog: () => { ear([at * .78, at * .55], [at * 1.12, -at * .42], R * .25, R * .23, c.ears ?? tint(skin, .62)); snout(1.22, .36); tail([[.1, .8], [.7, 1.5], [1.4, 1.7]], .22, .13); },
    bear: () => { ear([at * .68, at * .74], [at * .74, at * .84], R * .27, R * .25); snout(1.05, .38); tail([[0, .9], [.1, 1.1]], .3, .26); },
    panda: () => { ear([at * .68, at * .74], [at * .74, at * .84], R * .27, R * .25, 0x22222c); snout(1.0, .34); tail([[0, .9], [.1, 1.1]], .3, .26); for (const s of [-1, 1]) clay.push({ bone: 'head', a: [s * R * .42, headY, R * .74], r: R * .33, color: 0x22222c, squash: [.85, 1.05, .5] }); },
    rabbit: () => { ear([at * .34, at * .80], [at * .50, at * 2.15, -at * .1], R * .20, R * .17); snout(.94, .28); tail([[0, .95], [.1, 1.15]], .36, .34, belly); },
    fox: () => { ear([at * .56, at * .64], [at * .80, at * 1.42], R * .29, R * .05); snout(1.42, .27); tail([[-.1, .8], [.2, 1.8], [.9, 2.7], [1.9, 3.0]], .28, .52); },
    mouse: () => { ear([at * .82, at * .62], [at * .92, at * .72], R * .46, R * .44); snout(1.25, .24); tail([[-.2, .8], [-.5, 1.9], [.2, 2.8], [.9, 2.9]], .1, .05, 0xf2a7a0); },
    pig: () => { ear([at * .56, at * .72], [at * .78, at * 1.08, at * .25], R * .22, R * .08); clay.push({ bone: 'head', a: [0, headY - R * .26, R * .8], b: [0, headY - R * .26, R * 1.18], r: R * .27, color: tint(skin, .9), squash: [1.2, .9, 1] }); tail([[.1, .9], [.5, 1.3], [.2, 1.5]], .1, .07); },
    lion: () => { ear([at * .72, at * .78], [at * .80, at * .92], R * .22, R * .19); snout(1.08, .38); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; clay.push({ bone: 'head', a: [Math.cos(a) * R * .98, headY + Math.sin(a) * R * .95, -R * .25], r: R * .40, color: c.mane ?? 0x9a5320 }); } tail([[-.1, .8], [.2, 1.9], [1.3, 2.4]], .13, .12); },
    frog: () => { for (const s of [-1, 1]) clay.push({ bone: 'head', a: [s * R * .50, headY + R * .62, R * .25], r: R * .40, color: skin }); clay.push({ bone: 'head', a: [0, headY - R * .30, R * .25], r: R * .88, color: belly, squash: [1.15, .7, .9] }); },
    bird: () => { clay.push({ bone: 'head', a: [0, headY + R * .85, -R * .1], b: [0, headY + R * 1.25, -R * .35], r: R * .16, r2: R * .06, color: c.tip ?? skin }); tail([[0, .9], [.3, 1.7], [.6, 2.3]], .34, .26); },
  }[name] || (() => {}))();
}

/** A chubby hand with a thumb and three fingers that can close, point and open. */
function hand(rig, n, L, color, kind, o) {
  const s = n === 'L' ? -1 : 1, r = L * 1.12, bones = { palm: [null, 0, 0, 0], thumb: ['palm', -s * r * .55, -r * .25, r * .5], index: ['palm', -s * r * .1, -r * 1.05, r * .55], rest: ['palm', 0, -r * 1.05, -r * .2] };
  const clay = [{ bone: 'palm', a: [0, -r * .15, 0], b: [0, -r * .7, 0], r: r * .92, color, squash: [.74, 1, 1.05] }, { bone: 'thumb', a: [-s * r * .5, -r * .25, r * .55], b: [-s * r * .8, -r * .95, r * 1.0], r: r * .34, r2: r * .28, color }, { bone: 'index', a: [-s * r * .08, -r * 1.1, r * .58], b: [-s * r * .12, -r * 2.15, r * .68], r: r * .34, r2: r * .29, color }, { bone: 'rest', a: [0, -r * 1.1, 0], b: [0, -r * 2.25, 0], r: r * .35, r2: r * .30, color }, { bone: 'rest', a: [0, -r * 1.05, -r * .55], b: [0, -r * 2.0, -r * .62], r: r * .33, r2: r * .27, color }];
  const m = sculpt({ bones, clay, detail: 46, blend: r * .16, material: paint(0xffffff, { vertex: true, rough: kind === 'robot' ? .4 : .62, wrap: kind === 'person' ? .28 : 0 }) });
  rig.bone['hand' + n].add(m); (rig.hands ||= {})[n] = m;
  /** 0 open, 1 a fist. point: the index finger stays straight. */
  m.curl = (v, point = 0) => m.pose({ rest: [0, 0, -s * v * 1.75], index: [0, 0, -s * v * 1.7 * (1 - point)], thumb: [0, 0, -s * v * .7] });
  m.curl(.28);
}

// ---------------------------------------------------------------- faces

function addFace(rig, F, o) {
  const { R } = F, head = rig.bone[F.bone], g = new THREE.Group(); g.position.set(...F.at); head.add(g); rig.face = g; rig.headAt = F; const bot = o.kind === 'robot' || o.screen, c = o.colors || {};
  const pile = o.fur && ['animal', 'creature'].includes(o.kind) && !look.cel ? R * (o.fur === 'long' ? .15 : .085) : 0;   // the face lies on the fur, not under it
  const surface = (x, y) => pile + (F.relief ? F.relief(x, y) : F.flat !== undefined ? F.flat : F.r[2] * Math.sqrt(Math.max(.02, 1 - (x / F.r[0]) ** 2 - (y / F.r[1]) ** 2)));
  const E = R * (o.eyeSize ?? { person: .275, animal: .29, creature: .32, robot: .27, thing: .29 }[o.kind]), frog = o.species === 'frog', n = o.eyes ?? 2, gap = R * (frog ? .5 : o.kind === 'person' ? .375 : .42), ey = R * (frog ? .64 : o.eyeY ?? (o.kind === 'person' ? .0 : .08));
  const lid = bot ? 0x10141f : o.species === 'panda' ? 0x22222c : tint(o.skin, .95), spots = n === 1 ? [0] : n === 3 ? [-1, 0, 1] : [-1, 1];
  rig.eyes = spots.map(s => {
    const e = eye(E * (n === 1 ? 1.6 : 1), { iris: c.eyes ?? (bot ? c.glow ?? 0x62e6ff : { person: 0x7a4a2a, animal: 0x8a5a24, creature: 0xffc94d }[o.kind] ?? 0x4a8fd0), lid, white: bot ? 0x16303c : 0xfffaf0, glow: bot ? 1.7 : 1.08 });
    const x = s * gap * (n === 3 ? 1.5 : 1), y = ey + (n === 3 && !s ? R * .28 : 0); e.position.set(x, y, frog ? R * .42 : surface(x, y) - E * (bot ? .86 : .52)); e.rotation.y = s * (F.flat !== undefined ? 0 : .20); e.side = s; g.add(e); return e;
  });
  const hairy = c.brows ?? (o.kind === 'person' ? c.hair ?? 0x3a2418 : bot ? c.glow ?? 0x62e6ff : tint(o.skin, .48));
  const fem = o.kind === 'person' && (o.is === 'girl' || o.is === 'woman');
  if (fem) for (const s of spots) for (const [dx, dy, tilt] of [[.98, .52, .95], [.74, .84, .55]]) { const x = s * gap + s * E * dx, y = ey + E * dy, l = put(g, new THREE.CapsuleGeometry(R * .020, R * .13, 4, 8), paint(0x20130f, { rough: .6 }), [x + s * R * .035, y + R * .03, surface(x, y) + E * .34], [0, 0, -s * tilt]); l.castShadow = false; }
  rig.brows = o.brows === false ? [] : spots.filter(s => s || n === 1).map(s => { const b = new THREE.Mesh(new THREE.CapsuleGeometry(R * (fem ? .026 : .042), R * .27, 6, 14), bot ? new THREE.MeshBasicMaterial({ color: hairy }) : paint(hairy, { rough: .9 })); b.side = s; b.home = [s * gap * 1.04, ey + E * 1.42]; g.add(b); return b; });
  if (o.kind === 'animal' && o.species !== 'bird' && !frog) { const z = { fox: 1.64, dog: 1.52, mouse: 1.44, pig: 0, bear: 1.36, lion: 1.38 }[o.species] ?? 1.16; if (z) put(g, new THREE.SphereGeometry(R * .105, 24, 16), paint(c.nose ?? (o.species === 'mouse' || o.species === 'rabbit' || o.species === 'cat' ? 0xd97f86 : 0x221a1e), { rough: .25 }), [0, -R * .22, R * z * .92 + pile * 1.4]).scale.set(1.25, .85, .8); else for (const s of [-1, 1]) put(g, new THREE.SphereGeometry(R * .05, 16, 10), paint(tint(o.skin, .5)), [s * R * .11, -R * .26, R * 1.44]); }
  if (o.species === 'bird') put(g, new THREE.ConeGeometry(R * .25, R * .62, 26), paint(c.beak ?? 0xf2a02c, { rough: .45 }), [0, -R * .18, R * 1.12], [Math.PI / 2, 0, 0]).scale.set(1, 1, .72);
  if (o.kind === 'person') put(g, new THREE.SphereGeometry(R * .105, 24, 18), paint(tint(o.skin, .97), { rough: .55, wrap: .4 }), [0, -R * .17, surface(0, -R * .17) + R * .03]).scale.set(1, .9, .9);
  if (!bot) rig.blush = [-1, 1].map(s => { const b = new THREE.Mesh(new THREE.SphereGeometry(R * .19, 24, 16), paint(0xf0736a, { opacity: .30, rough: 1 })); const x = s * R * .56, y = -R * .28; b.position.set(x, y, surface(x, y) - R * .045); b.scale.set(1, .72, .34); b.rotation.y = s * .6; b.castShadow = false; g.add(b); return b; });

  // Mouth: a lip line when shut, a dark well with teeth and tongue when open, all lying on the face.
  const push = o.kind === 'animal' ? { fox: .38, dog: .50, mouse: .26, bear: .36, lion: .38, panda: .28, cat: .20, rabbit: .18, pig: .02, frog: .12 }[o.species] ?? 0 : 0, my = -R * (o.mouthY ?? (o.kind === 'person' ? .50 : o.kind === 'animal' ? .54 : .46)), ms = o.mouthSize ?? (o.kind === 'person' ? 1 : frog ? 1.8 : 1.12), wide0 = R * .27 * ms;
  const skinAt = (x, y) => surface(x, my + y) + R * (push + (F.flat !== undefined ? .015 : .02)) - (push ? x * x * 2.4 / R : 0), glow = bot ? new THREE.Color(c.glow ?? 0x62e6ff).multiplyScalar(1.5) : null;
  const lip = tube(bot ? new THREE.MeshBasicMaterial({ color: glow }) : paint(o.lips ?? c.lips ?? (fem ? 0xa84450 : o.kind === 'person' ? tint(o.skin, .50) : tint(o.skin, .30)), { rough: .7 }), 20, 8); lip.castShadow = false; g.add(lip);
  const CUT = 24, ROW = 8, hole = new THREE.PlaneGeometry(1, 1, CUT, ROW), well = new THREE.Mesh(hole, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); well.frustumCulled = false; hole.setAttribute('color', new THREE.BufferAttribute(new Float32Array((CUT + 1) * (ROW + 1) * 3), 3)); g.add(well);
  rig.talk = (open, smile = 0, round = 0, skew = 0) => {
    const w = wide0 * (1 + .28 * Math.max(0, smile)) * lerp(1, .52, round), h = R * (.06 + .46 * open) * ms, corner = smile * R * .115, sour = clamp(-smile * 1.7, 0, 1) * (open < .045 ? 0 : 1), bow = x => Math.sqrt(Math.max(0, 1 - x * x)), base = x => corner * (x * x * 1.25 - .4) * (1 - sour) + skew * x * R * .08 + open * R * .06 * (1 - x * x) - sour * h * .42, topY = x => base(x) + sour * h * .72 * bow(x), lowY = x => base(x) - h * ((1 - sour) * bow(x) + sour * .28 * (1 - x * x)), shut = open < .045;   // unhappy, it is an arch with its corners down
    lip.visible = shut; well.visible = !shut;
    if (shut) { lip.bend(Array.from({ length: 7 }, (_, i) => { const x = i / 3 - 1; return [x * w, my + topY(x), skinAt(x * w, topY(x))]; }), u => R * .026 * Math.sin(Math.PI * clamp(u, .10, .90))); return; }
    const p = hole.attributes.position, q = hole.attributes.color, teeth = clamp(h * .22, 0, R * .07);
    for (let j = 0, i = 0; j <= ROW; j++) for (let k = 0; k <= CUT; k++, i++) {
      const x = k / CUT * 2 - 1, T = topY(x), B = lowY(x), y = lerp(T, B, j / ROW), deep = T - y; p.setXYZ(i, x * w, my + y, skinAt(x * w, y) + R * .006);
      const tongue = smooth((y - lowY(0) < h * .42 && Math.abs(x) < .72) ? 1 - (y - lowY(0)) / (h * .42) : 0);
      if (bot) q.setXYZ(i, glow.r, glow.g, glow.b); else if (deep < teeth && Math.abs(x) < .86 && open > .12) q.setXYZ(i, .95, .92, .86); else q.setXYZ(i, lerp(.10, .62, tongue), lerp(.012, .13, tongue), lerp(.03, .18, tongue));
    }
    p.needsUpdate = q.needsUpdate = true;
  };
  const smooth = u => u * u * (3 - 2 * u);
  /** Put a feeling on the face. `gaze` is where the eyes point, in tangents from straight ahead. */
  rig.express = (f, { t = 0, gaze = [0, 0], mouth = { open: 0, shape: 'X' }, seed = 0, shut = 0 } = {}) => {
    const lids = f.open * blink(t, seed) * (1 - shut);
    for (const e of rig.eyes) e.act({ open: lids, squint: f.squint * (1 - shut), slant: f.slant * -(e.side || 0), look: [clamp(gaze[0] / .75, -1, 1), clamp(gaze[1] / .75, -.9, .9)], pupil: f.pupil, tear: f.tear });
    for (const b of rig.brows) { const x = b.home[0], y = b.home[1] + R * .13 * f.brow - R * .05 * (1 - Math.min(1, lids)); b.position.set(x, y, surface(x, Math.min(y, F.r[1] * .8)) + R * (F.flat !== undefined ? .04 : .0)); b.rotation.set(0, b.side * .35, Math.PI / 2 - b.side * f.tilt * .75); }
    const round = mouth.round ?? ({ E: .55, F: .9 }[mouth.shape] || 0), wet = Math.max(mouth.open * .78, (1 - (mouth.open > .02 ? 1 : 0)) * f.gape); rig.talk(wet, f.smile, round, f.skew); rig.chew?.(wet);
    for (const b of rig.blush || []) b.material.opacity = .16 + .30 * Math.max(0, f.smile) + .12 * f.tear;
  };
}

// ---------------------------------------------------------------- hair, clothes, hats

function dress(rig, F, o) {
  const { R } = F, head = rig.face, c = o.colors || {}, hair = c.hair ?? 0x3a2418, put2 = (g, m, at, turn) => put(head, g, m, at, turn);
  if (o.kind === 'person' && (o.hair ?? 'short') !== 'bald') {
    const style = { mohawk: 'spiky', swoop: 'short' }[o.hair] ?? o.hair ?? 'short', clay = [], add = (a, b, r, r2, k = 1) => clay.push({ bone: 'h', a: a.map(x => x * R), b: b.map(x => x * R), r: r * R, r2: r2 * R, color: k === 1 ? hair : tint(hair, k) });
    add([0, .16, -.16], [0, .16, -.16], 1.0, 1.0); for (const s of [-1, 1]) add([s * .72, .34, .28], [s * .88, -.04, .10], .24, .13);
    if (style === 'short') { add([-.45, .86, .48], [.40, .80, .60], .26, .20, 1.15); add([.2, .9, .3], [.62, .62, .52], .25, .15); }
    if (style === 'spiky') for (let i = 0; i < 13; i++) { const a = i * 2.4, q = .25 + .6 * ((i * 7 % 13) / 13), x = Math.cos(a) * q, z = Math.sin(a) * q - .08; add([x * .8, .78, z * .8], [x * 1.25, 1.18 + .25 * (1 - q), z * 1.3 + .1], .24, .03, i % 3 ? 1 : 1.2); }
    if (style === 'curly' || style === 'afro') { const big = style === 'afro' ? 1.2 : 1; for (let i = 0; i < 46; i++) { const y = 1 - i / 46 * 1.25, a = i * 2.399, q = Math.sqrt(Math.max(0, 1 - y * y)); if (Math.sin(a) * q > .45 && y < .62) continue; add([Math.cos(a) * q * big, y * big + .06, Math.sin(a) * q * big - .12], [Math.cos(a) * q * big, y * big + .06, Math.sin(a) * q * big - .12], .27 * big, .27 * big, i % 3 ? 1 : 1.18); } }
    const fem = o.is === 'girl' || o.is === 'woman', tied = ['ponytail', 'bun', 'braids', 'pigtails'].includes(style);
    if (fem && !['spiky', 'afro', 'curly', 'long', 'bob'].includes(style)) for (const s of [-1, 1]) add([s * .90, .30, .34], [s * (tied ? .96 : 1.02), tied ? -.52 : -.40, .40], .19, tied ? .07 : .15, 1.1);
    if (style === 'braids' || style === 'pigtails') { add([-.55, .80, .48], [.1, .92, .52], .22, .24, 1.12); add([.1, .92, .52], [.74, .50, .50], .24, .16, 1.12); for (const s of [-1, 1]) { add([s * .92, .30, -.10], [s * 1.42, .16, -.06], .16, .26); add([s * 1.42, .16, -.06], [s * 1.40, style === 'braids' ? -1.30 : -.70, .10], .27, .09, 1.12); } }
    if (['long', 'bob', 'ponytail', 'bun'].includes(style)) {
      add([-.55, .80, .48], [.1, .92, .52], .22, .24, 1.12); add([.1, .92, .52], [.74, .50, .50], .24, .16, 1.12); const drop = style === 'long' ? -1.9 : style === 'bob' ? -.72 : 0;
      if (drop) for (let i = 0; i < 15; i++) { const a = lerp(-.30, Math.PI + .30, i / 14), x = Math.cos(a), z = -Math.sin(a) * .86 - .02; add([x * .88, .10, z * .86], [x * (style === 'bob' ? 1.0 : .92), drop + .1 * (i % 3), z * .95], .30, style === 'bob' ? .22 : .12, i % 4 ? 1 : 1.18); }
      if (style === 'ponytail') { add([0, .62, -.98], [0, .5, -1.42], .24, .34); add([0, .5, -1.42], [0, -.85, -1.62], .34, .09, 1.1); }
      if (style === 'bun') add([0, 1.18, -.42], [0, 1.24, -.44], .42, .40, 1.08);
    }
    const mop = sculpt({ bones: { h: [null, 0, 0, 0] }, clay, detail: 72, blend: R * .07, material: paint(0xffffff, { vertex: true, rough: .52 }) }); boxed(mop.mesh); head.add(mop); rig.mop = mop;
  }
  const jaw = new THREE.Group(), lip = new THREE.Group(); head.add(jaw, lip); if (o.beard || o.moustache) rig.chew = open => { jaw.position.y = -.30 * R * open; lip.position.y = .06 * R * open; };
  if (o.beard) { const clay = []; for (let i = 0; i < 11; i++) { const a = lerp(-1.25, 1.25, i / 10); clay.push({ bone: 'h', a: [Math.sin(a) * R * .84, -R * .76 + Math.abs(a) * R * .42, Math.cos(a) * R * .66], b: [Math.sin(a) * R * .55, -R * (1.02 + .22 * Math.cos(a)), Math.cos(a) * R * .74], r: R * .15, r2: R * .10, color: c.beard ?? hair }); } jaw.add(sculpt({ bones: { h: [null, 0, 0, 0] }, clay, detail: 50, blend: R * .05, material: paint(0xffffff, { vertex: true, rough: .9 }) })); }
  if (o.moustache) for (const s of [-1, 1]) put(lip, new THREE.CapsuleGeometry(R * .075, R * .22, 8, 14), paint(c.beard ?? hair, { rough: .9 }), [s * R * .17, -R * .33, F.r[2] * .95], [0, s * .3, Math.PI / 2 - s * .32]);
  const wear = [].concat(o.wear || []), hat = paint(c.hat ?? 0xd9483b, { rough: .8 }), top = F.r[1];
  // What the toy figures can wear, everybody can: a film may be drawn again in another style.
  const like = { helmet: 'hardhat', turban: 'beanie', hood: 'beanie', goggles: 'glasses' };
  for (const w of wear.map(w => like[w] || w)) ({
    bucket: () => { put2(new THREE.CylinderGeometry(R * .78, R * 1.06, R * .78, 40), hat, [0, top * .86, -R * .06], [-.08, 0, 0]); put2(new THREE.CylinderGeometry(R * 1.06, R * 1.42, R * .24, 44, 1, true), Object.assign(hat, { side: THREE.DoubleSide }), [0, top * .42, -R * .04], [-.08, 0, 0]); },
    chain: () => { if (!rig.plan) return; put(rig.bone.chest, new THREE.TorusGeometry(Math.max(.05, o.W * .74), .009, 10, 44), paint(c.chain ?? 0xf2c14e, { rough: .3, metal: .7 }), [0, o.sh - o.chest - .03, .02], [Math.PI / 2 + .55, 0, 0]); },
    sash: () => { if (!rig.plan) return; put(rig.bone.chest, new THREE.TorusGeometry(o.W * 1.16, .02, 10, 48), paint(c.scarf ?? c.trim ?? 0xd9483b, { rough: .9 }), [0, -.01, 0], [Math.PI / 2, .75, 0]).scale.set(1, .92, 1); },
    glasses: () => { const m = paint(c.glasses ?? 0x1c1c26, { rough: .3 }); for (const e of rig.eyes) put2(new THREE.TorusGeometry(R * .31, R * .032, 12, 40), m, [e.position.x * 1.02, e.position.y, F.r[2] * 1.06], [0, e.side * .12, 0]); put2(new THREE.CapsuleGeometry(R * .028, R * .16, 4, 8), m, [0, rig.eyes[0].position.y, F.r[2] * 1.09], [0, 0, Math.PI / 2]); },
    cap: () => { put2(new THREE.SphereGeometry(R * 1.10, 40, 20, 0, TAU, 0, Math.PI * .47), hat, [0, top * .20, -R * .10], [-.10, 0, 0]); put2(slab(R * 1.25, R * .07, R * .95, R * .035, 4), hat, [0, top * .36, R * 1.18], [.16, 0, 0]); },
    beanie: () => { put2(new THREE.SphereGeometry(R * 1.13, 40, 20, 0, TAU, 0, Math.PI * .46), hat, [0, top * .22, -R * .09], [-.16, 0, 0]); put2(new THREE.TorusGeometry(R * 1.08, R * .12, 14, 48), hat, [0, top * .34, -R * .12], [Math.PI / 2 - .16, 0, 0]); put2(new THREE.SphereGeometry(R * .24, 20, 14), paint(0xfff6e8, { rough: 1 }), [0, top * 1.30, -R * .28]); },
    tophat: () => { const m = paint(c.hat ?? 0x1d1a2b, { rough: .5 }); put2(new THREE.CylinderGeometry(R * .68, R * .62, R * 1.1, 40), m, [0, top * 1.35, -R * .08]); put2(new THREE.CylinderGeometry(R * 1.05, R * 1.05, R * .07, 44), m, [0, top * .86, -R * .08]); },
    crown: () => { const m = paint(c.hat ?? 0xf2c14e, { rough: .25, metal: .7 }); put2(new THREE.CylinderGeometry(R * .62, R * .56, R * .30, 36, 1, true), Object.assign(m, { side: THREE.DoubleSide }), [0, top * 1.04, 0]); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; put2(new THREE.ConeGeometry(R * .13, R * .34, 12), m, [Math.sin(a) * R * .6, top * 1.30, Math.cos(a) * R * .6]); } },
    chef: () => { const m = paint(0xfffaf2, { rough: 1 }); put2(new THREE.CylinderGeometry(R * .74, R * .68, R * .5, 36), m, [0, top * 1.06, -R * .06]); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; put2(new THREE.SphereGeometry(R * .40, 20, 14), m, [Math.sin(a) * R * .46, top * 1.50, Math.cos(a) * R * .46 - R * .06]); } },
    hardhat: () => { const m = paint(c.hat ?? 0xf6b92c, { rough: .35 }); put2(new THREE.SphereGeometry(R * 1.12, 40, 20, 0, TAU, 0, Math.PI * .48), m, [0, top * .28, 0]); put2(new THREE.CylinderGeometry(R * 1.32, R * 1.32, R * .06, 44), m, [0, top * .30, R * .08]); },
    headphones: () => { const m = paint(c.hat ?? 0x22222e, { rough: .4 }); put2(new THREE.TorusGeometry(R * 1.12, R * .07, 12, 44, Math.PI), m, [0, 0, 0]); for (const s of [-1, 1]) put2(new THREE.CylinderGeometry(R * .28, R * .28, R * .2, 28), m, [s * R * 1.08, 0, 0], [0, 0, Math.PI / 2]); },
    horns: () => { for (const s of [-1, 1]) put2(new THREE.ConeGeometry(R * .14, R * .52, 18), paint(c.horns ?? 0xf3dfb4, { rough: .4 }), [s * R * .48, top * 1.12, 0], [0, 0, -s * .32]); },
    halo: () => { put2(new THREE.TorusGeometry(R * .6, R * .05, 12, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.5, 1.4) }), [0, top * 1.55, 0], [Math.PI / 2 - .15, 0, 0]).castShadow = false; },
    scarf: () => { if (!rig.plan) return; const m = paint(c.scarf ?? 0xd9483b, { rough: 1 }); put(rig.bone.chest, new THREE.TorusGeometry(Math.max(.055, o.W * .72), .026, 14, 44), m, [0, o.sh - o.chest + .012, .004], [Math.PI / 2 + .1, 0, 0]); put(rig.bone.chest, slab(.05, .17, .02, .01), m, [.03, o.sh - o.chest - .08, o.W * .96], [-.08, 0, .1]); },
    tie: () => { if (!rig.plan) return; const m = paint(c.tie ?? 0xc0392b, { rough: .6 }); put(rig.bone.chest, new THREE.ConeGeometry(.018, .03, 4), m, [0, o.sh - o.chest - .012, o.W * .80], [Math.PI, 0, 0]); put(rig.bone.chest, slab(.034, .13, .01, .005), m, [0, o.sh - o.chest - .09, o.W * .94], [-.10, 0, 0]); },
    apron: () => { if (!rig.plan) return; put(rig.bone.hips, new THREE.CylinderGeometry(o.W * .99, o.W * 1.12, .2, 30, 1, true, -.95, 1.9), paint(c.apron ?? 0xfff3dd, { rough: 1, side: THREE.DoubleSide }), [0, .02, .012]); },
    backpack: () => { if (!rig.plan) return; put(rig.bone.chest, slab(o.W * 1.7, .2, .1, .04, 5), paint(c.backpack ?? 0xe8735a, { rough: .9 }), [0, .02, -o.W * 1.15]); },
    cape: () => { if (!rig.plan) return; const g = new THREE.PlaneGeometry(1, 1, 16, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = .5 - p.getY(i), x = p.getX(i); p.setXYZ(i, x * lerp(o.S * 2, o.S * 3.4, v), -v * o.sh * .86, -o.W * .98 - v * .08 - .02 * Math.cos(x * 16) * v); } g.computeVertexNormals(); put(rig.bone.chest, g, paint(c.cape ?? 0xc0392b, { rough: .9, side: THREE.DoubleSide }), [0, o.sh - o.chest, 0]); },
  }[w] || (() => { throw new Error(`unknown thing to wear: "${w}"`); }))();
}

// ---------------------------------------------------------------- things with faces

/** The real front of a sculpted shape, measured from its vertices, so a face sits on the bumps and not inside them. */
function relief(mesh, F) {
  const N = 30, span = F.R * 1.3, p = mesh.geometry.attributes.position, idx = v => clamp(Math.round((v / span + 1) / 2 * (N - 1)), 0, N - 1), ball = (x, y) => F.r[2] * Math.sqrt(Math.max(.02, 1 - (x / F.r[0]) ** 2 - (y / F.r[1]) ** 2));
  let map = new Float32Array(N * N).fill(-1);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z <= 0 || Math.abs(x) > span || Math.abs(y) > span) continue; const k = idx(y) * N + idx(x); if (z > map[k]) map[k] = z; }
  const around = (from, how) => from.map((_, k) => { const x = k % N, y = (k - x) / N, v = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = x + a, d = y + b; if (c >= 0 && d >= 0 && c < N && d < N) v.push(from[d * N + c]); } return how(v); });
  map = around(map, v => Math.max(...v)); map.forEach((z, k) => { if (z < 0) map[k] = ball((k % N / (N - 1) * 2 - 1) * span, (Math.floor(k / N) / (N - 1) * 2 - 1) * span); });
  map = around(around(map, v => v.reduce((a, b) => a + b) / v.length), v => v.reduce((a, b) => a + b) / v.length);
  return (x, y) => { const u = clamp((x / span + 1) / 2 * (N - 1), 0, N - 1.001), v = clamp((y / span + 1) / 2 * (N - 1), 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i; return lerp(lerp(map[k], map[k + 1], a), lerp(map[k + N], map[k + N + 1], a), b); };
}

function thing(o) {
  const shape = o.shape || 'ball', c = o.colors || {}, skin = c.body ?? 0xffc04d, legs = o.legs !== false, arms = o.arms !== false, stand = legs ? .20 : 0;
  const size = { ball: [.4, .4, .4], egg: [.34, .42, .34], drop: [.35, .40, .35], box: [.36, .38, .26], disc: [.5, .15, .5], capsule: [.26, .42, .26], star: [.42, .42, .20], heart: [.42, .40, .24], brain: [.42, .36, .40], phone: [.24, .42, .07], cup: [.30, .36, .30], book: [.30, .40, .10], coin: [.42, .42, .10], cloud: [.48, .32, .30], germ: [.38, .38, .38], cell: [.42, .40, .36] }[shape] || [.4, .4, .4], [a, b, d] = size;
  const L = .028, y = stand + b, bones = { hips: [null, 0, stand + .05, 0], chest: ['hips', 0, stand + .06, 0], head: ['chest', 0, stand + .07, 0] }, clay = [], limb = c.limbs ?? tint(skin, .55), sh = y - b * .1, A = .30;
  for (const [s, n] of [[-1, 'L'], [1, 'R']]) {
    const z = d > .2 ? d * .5 : 0, p = [s * a * (z ? .84 : .93), sh, z], q = [s * (a + .07), sh - A * .46, z], h = [s * (a + .09), sh - A * .92, z + .03]; // round bodies wear their shoulders towards the front, or the hands never get there
    bones['arm' + n] = ['chest', ...p]; bones['fore' + n] = ['arm' + n, ...q]; bones['hand' + n] = ['fore' + n, ...h];
    const lx = Math.min(.13, a * .45), f = [s * lx, stand + .05, 0], k = [s * lx, stand * .55 + .01, .004], e = [s * lx, .045, 0]; bones['leg' + n] = ['hips', ...f]; bones['shin' + n] = ['leg' + n, ...k]; bones['foot' + n] = ['shin' + n, ...e];
    if (arms) clay.push({ bone: 'arm' + n, a: p, b: q, r: L, color: limb }, { bone: 'fore' + n, a: q, b: h, r: L, r2: L * .9, color: limb });
    if (legs) clay.push({ bone: 'leg' + n, a: f, b: k, r: L * 1.1, color: limb }, { bone: 'shin' + n, a: k, b: e, r: L * 1.1, color: limb }, { bone: 'foot' + n, a: [e[0], .032, 0], b: [e[0], .030, .075], r: .036, r2: .034, color: c.shoes ?? limb });
  }
  if (!clay.length) clay.push({ bone: 'hips', a: [0, y, 0], r: .02, color: skin });
  const rig = sculpt({ bones, clay, detail: 90, blend: .012, material: paint(0xffffff, { vertex: true, rough: .6 }) }), by = y - (stand + .07), soft = paint(skin, { rough: o.metal ? .25 : .55, metal: o.metal ? .6 : 0, wrap: o.metal ? 0 : .22, opacity: shape === 'cell' ? .92 : 1 }), hold = new THREE.Group(); hold.position.y = by; rig.bone.head.add(hold);
  const F = { bone: 'head', at: [0, by, 0], r: [a, b, d], R: Math.min(a, b) * .92 }, blob = list => { const m = sculpt({ bones: { h: [null, 0, 0, 0] }, clay: list.map(x => ({ bone: 'h', color: skin, ...x })), detail: 90, blend: .05, material: soft.clone ? paint(0xffffff, { vertex: true, rough: .5, wrap: .22 }) : soft }); hold.add(m); return m; };
  const flatTo = new THREE.Shape(), extrude = (s, depth, bevel = .05) => { const g = new THREE.ExtrudeGeometry(s, { depth: depth * 2 - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 6, curveSegments: 40 }); g.translate(0, 0, -depth + bevel); return put(hold, g, soft); };
  ({
    box: () => { put(hold, slab(a * 2, b * 2, d * 2, .07, 6), soft); F.flat = d + .002; }, phone: () => { put(hold, slab(a * 2, b * 2, d * 2, .06, 6), paint(0x1c1f2c, { rough: .3, metal: .3 })); put(hold, slab(a * 1.82, b * 1.86, .02, .01), paint(skin, { rough: .2, emissive: skin, glow: .55 }), [0, 0, d]); F.flat = d + .014; },
    disc: () => { put(hold, new THREE.CylinderGeometry(a, a * .96, b * 2, 64), soft); put(hold, new THREE.TorusGeometry(a * .985, b * .32, 14, 64), paint(c.trim ?? tint(skin, .45), { rough: .5 }), [0, -b * .62, 0], [Math.PI / 2, 0, 0]); put(hold, new THREE.CylinderGeometry(a * .42, a * .46, b * .5, 40), paint(c.trim ?? tint(skin, .7), { rough: .4 }), [0, b * 1.1, -a * .1]); F.r = [a * 1.0, b * 2.4, a]; F.R = b * 1.35; F.at = [0, by + b * .42, 0]; o = { eyeY: .22, mouthY: .34, mouthSize: .9, ...o }; },
    capsule: () => put(hold, new THREE.CapsuleGeometry(a, (b - a) * 2, 16, 48), soft), egg: () => { const m = put(hold, new THREE.SphereGeometry(1, 56, 40), soft); m.scale.set(a, b, d); },
    drop: () => blob([{ a: [0, -b * .18, 0], r: a * .95 }, { a: [0, b * .2, 0], b: [0, b * 1.15, 0], r: a * .6, r2: .03 }]),
    star: () => { for (let i = 0; i < 10; i++) { const q = i / 10 * TAU + Math.PI / 2, r = i % 2 ? a * .62 : a * 1.12; flatTo[i ? 'lineTo' : 'moveTo'](Math.cos(q) * r, Math.sin(q) * r); } flatTo.closePath(); extrude(flatTo, d * .62, .07); F.flat = d * .62 + .004; F.R = a * .62; },
    heart: () => { const k = a * 1.05; flatTo.moveTo(0, -k); flatTo.bezierCurveTo(-k * 1.5, -k * .1, -k * .95, k * 1.05, 0, k * .42); flatTo.bezierCurveTo(k * .95, k * 1.05, k * 1.5, -k * .1, 0, -k); extrude(flatTo, d * .75, .09); F.flat = d * .75 + .004; F.R = a * .72; },
    coin: () => { put(hold, new THREE.CylinderGeometry(a, a, d * 2, 72), soft, [0, 0, 0], [Math.PI / 2, 0, 0]); put(hold, new THREE.TorusGeometry(a * .9, .022, 12, 72), soft, [0, 0, d]); F.flat = d + .004; },
    book: () => { put(hold, slab(a * 2, b * 2, d * 2, .03), soft); put(hold, slab(a * 1.9, b * 1.9, d * 1.5, .01), paint(0xfff6e2, { rough: 1 }), [.035, 0, 0]); F.flat = d + .004; },
    cup: () => { put(hold, new THREE.CylinderGeometry(a, a * .8, b * 2, 56), soft); put(hold, new THREE.CylinderGeometry(a * .9, a * .9, .01, 48), paint(c.trim ?? 0x5a3522, { rough: .2 }), [0, b + .002, 0]); put(hold, new THREE.TorusGeometry(b * .42, .045, 14, 40), soft, [a * 1.05, 0, 0]); F.r = [a, b * 3, a * .92]; },
    cloud: () => blob([{ a: [0, 0, 0], r: b * .95 }, { a: [-a * .6, -b * .2, 0], r: b * .7 }, { a: [a * .6, -b * .2, 0], r: b * .68 }, { a: [a * .28, b * .42, 0], r: b * .6 }, { a: [-a * .3, b * .36, -.02], r: b * .55 }]),
    germ: () => { const l = [{ a: [0, 0, 0], r: a }]; for (let i = 0; i < 22; i++) { const v = 1 - i / 22 * 2, q = i * 2.399, r = Math.sqrt(1 - v * v); if (Math.sin(q) * r > .62) continue; const n = [Math.cos(q) * r, v, Math.sin(q) * r]; l.push({ a: n.map(x => x * a), b: n.map(x => x * a * 1.28), r: .035, r2: .05, color: tint(skin, .7) }); } blob(l); },
    brain: () => { const l = []; for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { const v = .95 - i / 26 * 1.8, q = i * 2.399, r = Math.sqrt(Math.max(0, 1 - v * v)); l.push({ a: [s * (.07 + Math.abs(Math.cos(q)) * r * a * .78), v * b * .86, Math.sin(q) * r * d * .80], r: .115, color: i % 2 ? skin : tint(skin, .9) }); } l.push({ a: [0, -b * .1, d * .28], r: a * .72 }); const m = blob(l); m.position.y = 0; F.r = [a * .98, b * .95, d * 1.06]; F.R = .30; },
  }[shape] || (() => { const m = put(hold, new THREE.SphereGeometry(1, 64, 44), soft); m.scale.set(a, b, d); }))();
  if (['cloud', 'brain'].includes(shape)) hold.children[0].traverse(m => { if (m.geometry && !F.relief) F.relief = relief(m, F); });
  const P = { R: F.R, hip: stand + .05, limb: L, torso: a, A: A * .92, sh, neck: stand + .07, headY: y, chest: stand + .06, kind: 'thing', legs, low: !legs, body: { at: [0, y, 0], r: [a, b, d] } }; rig.plan = P; rig.tall = o.height || .9; rig.scale.setScalar(rig.tall / (y + b)); rig.unit = y + b;
  if (arms) for (const n of ['L', 'R']) hand(rig, n, L * 1.25, c.hands ?? limb, 'thing', o); else rig.hands = null;
  addFace(rig, F, { ...o, kind: 'thing', skin, screen: shape === 'phone' && !c.eyes ? false : o.screen }); dress(rig, F, { ...o, kind: 'thing', skin }); finish(rig, o); rig.hold = hold; return rig;
}

// ---------------------------------------------------------------- acting

/** Where hands go, in arm lengths from the shoulder (x is outward), or at a named place on the body. */
export const GESTURES = {
  wave: u => ({ R: [.62 + .18 * Math.sin(u * 19), .74, .22], curl: 0 }), point: () => ({ R: [.05, .05, .99], point: true, curl: 1 }), point_up: () => ({ R: [.15, .97, .25], point: true, curl: 1 }), point_side: () => ({ R: [.97, .08, .2], point: true, curl: 1 }),
  shrug: () => ({ both: [.62, -.22, .42], curl: .1, shrug: .8, head: [0, 0, .12] }), offer: () => ({ both: [.05, -.22, .86], curl: .15 }), stop: () => ({ R: [.1, .12, .92], curl: 0, back: -.06 }), cheer: u => ({ both: [.30, .92 + .05 * Math.sin(u * 14), .08], curl: .9, back: -.1 }), arms_wide: () => ({ both: [.93, .12, .26], curl: 0, back: -.07 }),
  think: () => ({ R: 'chin', curl: .8, head: [.04, .10, .08] }), cover_mouth: () => ({ both: 'mouth', curl: .25 }), cover_eyes: () => ({ both: 'eyes', curl: .2, head: [.16, 0, 0] }), facepalm: () => ({ R: 'eyes', curl: .2, head: [.28, 0, .05] }), heart: () => ({ both: 'heart', curl: .2, head: [.06, 0, .08] }), hips: () => ({ both: [.30, -.80, .12], curl: .7, back: -.03 }), crossed: () => ({ L: 'ribs', R: 'ribs', curl: .6 }),
  hold: () => ({ both: [-.12, -.42, .74], curl: .45 }), hold_up: () => ({ both: [-.08, .06, .80], curl: .45 }), reach: () => ({ R: [0, .10, 1], curl: .1, back: .14 }), reach_down: () => ({ R: [0, -.82, .55], curl: .2, back: .42 }), pray: () => ({ both: [-.30, -.18, .62], curl: 0 }), type: u => ({ both: [-.06, -.52 + .03 * Math.sin(u * 31), .74], curl: .4 }),
  clap: u => ({ both: [-.32 + .22 * Math.abs(Math.sin(u * 13)), -.14, .68], curl: 0 }), salute: () => ({ R: 'temple', curl: 0, back: -.05 }), punch: u => ({ R: [.0, .04, .45 + .55 * Math.sin(Math.min(1, u * 5) * Math.PI / 2)], curl: 1, back: .1 }), hug: () => ({ both: [-.05, -.06, .86], curl: .3, back: .08 }),
  nod: u => ({ head: [.22 * Math.sin(u * 13) ** 2, 0, 0] }), shake: u => ({ head: [0, .34 * Math.sin(u * 12), 0] }), jump: u => ({ hop: Math.max(0, Math.sin(Math.min(1, u / .62) * Math.PI)), both: [.45, .45, .1], curl: .6 }), bounce: u => ({ hop: Math.abs(Math.sin(u * 7.5)) * .32 }), flinch: () => ({ back: -.24, both: [.1, .12, .62], curl: .3, shrug: .9 }), bow: () => ({ back: .72, head: [.2, 0, 0] }), lean_in: () => ({ back: .22 }), slump: () => ({ back: .34, head: [.30, 0, 0], shrug: -.6 }), spin: u => ({ turn: TAU * Math.min(1, u / .8) }),
  // A fight, readable and bloodless: guard up, strike, take it, get out of the way.
  guard: u => ({ both: [-.18, .34 + .03 * Math.sin(u * 9), .62], curl: 1, back: .12, head: [.08, 0, 0], hop: Math.abs(Math.sin(u * 6)) * .05 }),
  jab: u => { const e = Math.sin(Math.min(1, u * 6) * Math.PI / 2), r = Math.max(0, Math.min(1, (u - .35) * 4)); return { L: [-.05, .1, .5 + .5 * e * (1 - r)], R: [-.18, .34, .6], curl: 1, back: .14 + .06 * e }; },
  hook: u => { const e = Math.sin(Math.min(1, u * 4) * Math.PI / 2); return { R: [.75 - 1.0 * e, .22, .35 + .55 * Math.sin(e * Math.PI)], L: [-.18, .34, .6], curl: 1, back: .1, turn: -.5 * Math.sin(Math.min(1, u * 4) * Math.PI) }; },
  shove: u => { const e = Math.sin(Math.min(1, u * 5) * Math.PI / 2); return { both: [-.02, .12, .35 + .65 * e], curl: .05, back: .1 + .2 * e }; },
  swing: u => { const e = Math.min(1, u * 3), k = e * e * (3 - 2 * e); return { R: [.25, .95 - 1.3 * k, .25 + .7 * Math.sin(k * Math.PI)], curl: .9, back: -.1 + .45 * k }; },
  hit: u => { const k = Math.exp(-u * 5); return { back: -.42 * k, head: [-.35 * k, .25 * k, .2 * k], both: [.55, .25, .3], curl: .4, shrug: .7 * k }; },
  dodge: u => { const k = Math.sin(Math.min(1, u * 3.5) * Math.PI); return { back: .55 * k, head: [.3 * k, 0, .25 * k], both: [-.2, .3, .55], curl: 1, hop: -.0 }; },
  block: () => ({ both: [-.12, .62, .5], curl: .9, back: -.05, head: [.15, 0, 0] }),
  stagger: u => ({ back: -.25 * Math.exp(-u * 3), head: [-.2 * Math.exp(-u * 3), 0, .25 * Math.sin(u * 7) * Math.exp(-u * 2)], both: [.7, .1, .2], curl: .2, turn: .4 * Math.sin(u * 5) * Math.exp(-u * 2) }),
};
export const POSES = ['stand', 'sit', 'crouch', 'lie', 'slump', 'float'];

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
function finish(rig, o) {
  const P = rig.plan, unit = rig.unit || 1, joints = Object.keys(rig.bone), rest = {}; rig.seed = o.seed ?? Math.round((P.R * 977 + rig.tall * 613) % 97);
  rig.updateMatrixWorld(true); const s = rig.scale.x; for (const n of joints) rest[n] = rig.bone[n].getWorldPosition(new THREE.Vector3()).divideScalar(s); rig.rest = rest;
  /** World position of a part: head | eyes | chest | feet | handL | handR | top */
  rig.point = part => { if (part === 'head' || part === 'eyes') return rig.face.getWorldPosition(new THREE.Vector3()); if (part === 'top') return rig.face.localToWorld(new THREE.Vector3(0, P.body ? P.body.r[1] : rig.headAt.r[1], 0)); if (part === 'feet') return rig.getWorldPosition(new THREE.Vector3()); return rig.bone[part].getWorldPosition(new THREE.Vector3()); };
  /**
   * One frame of performance. Everything has a default, so act({ t, at, facing }) is already alive.
   * at [x,y,z], facing radians, feeling from feel(), gaze world point or null, mouth from T.mouth(),
   * talking 0..1, gestures [{ name, u, w }], step { d, w } metres walked and how much, pose, hold
   */
  rig.act = ({ t = 0, at = [0, 0, 0], facing = 0, feeling = feel('neutral'), gaze = null, mouth, talking = 0, gestures = [], step = null, beats = [], speak = talking, carry = null, pose = 'stand', poseW = 1, seat = null, lean = 0, shut = 0, squash = 0 }) => {
    const k = rig.scale.x, f = feeling, seed = rig.seed, L = f.life, breath = Math.sin(t * (1.5 + .35 * L) + seed) * .012, shiver = f.shiver * noise(t * 26, seed) * .02, w = step ? step.w : 0;
    for (const n of joints) { rig.bone[n].position.copy(rig.bone[n].home); rig.bone[n].quaternion.identity(); }
    let hop = 0, back = f.chest + lean, shrug = f.shrug, turn = 0, head = [...f.head], hipY = 0; const wants = [];
    for (const g of gestures) {
      const make = GESTURES[g.name]; if (!make) throw new Error(`unknown gesture "${g.name}"`); const m = make(Math.max(0, g.u)); hop = Math.max(hop, (m.hop || 0) * g.w); back += (m.back || 0) * g.w; shrug += (m.shrug || 0) * g.w; turn += g.u > 0 ? m.turn || 0 : 0; if (m.head) head = head.map((x, i) => x + m.head[i] * g.w);
      const pick = n => { const want = m[n] ?? m.both, side = g.left && !m.both && !m.L ? (n === 'L' ? m.R : null) : want; return side && g.target && !m.both ? 'target' : side; }; wants.push({ name: g.name, w: g.w, L: pick('L'), R: pick('R'), curl: m.curl, point: m.point, target: g.target });
    }
    const sit = pose === 'sit' ? poseW : 0, crouch = (pose === 'crouch' ? .55 : pose === 'slump' ? .06 : 0) * poseW, sag = pose === 'slump' ? poseW : 0, float = pose === 'float' ? poseW : 0, lie = pose === 'lie' ? poseW : 0;
    const gait = w ? step.d / (P.hip * k * 1.25) * Math.PI : 0, bob = w ? Math.abs(Math.cos(gait)) * .022 * w : 0; back += sag * .3 + crouch * .5 + w * .05 + (P.stoop || 0);
    const bounce = talking * .010 * Math.sin(t * 6.4 + seed) * L, weightShift = noise(t * .38, seed + 3) * .012 * (1 - w);
    const hover = P.low ? .012 * Math.max(0, Math.sin(t * 2.2)) * 0 : 0; rig.position.set(at[0], at[1] + hop * .34 * rig.tall + float * (.18 * rig.tall + Math.sin(t * 1.7) * .03 * rig.tall) + hover, at[2]); rig.rotation.set(0, facing + turn, 0);
    if (lie) { rig.rotation.order = 'YXZ'; rig.rotation.x = -Math.PI / 2 * lie; rig.position.y += P.torso * k * .9 * lie; }
    const hips = rig.bone.hips; if (P.hip > .12 && !lie) { hipY = -(breath * .25 + bounce * .4 + P.hip * crouch + bob) ; if (sit) hipY = lerp(hipY, (seat ?? P.hip * .56 * k) / k - P.hip + (P.kind === 'thing' ? .05 : P.torso * .55), sit); hips.position.y += hipY; hips.position.x += weightShift; }
    hips.rotation.set(w * .04, Math.sin(gait) * .10 * w, weightShift * 2.2);
    if (P.low) back *= .25; rig.bone.chest.rotation.set(back + breath * .8 + shiver, noise(t * .3, seed + 5) * .05 * L - Math.sin(gait) * .16 * w, -weightShift * 1.5 + shiver);
    // The head goes most of the way to what it looks at; the eyes get there first and cover the rest.
    let gx = 0, gy = 0; rig.updateMatrixWorld(true);
    if (gaze) { const eyes = rig.face.getWorldPosition(v1), dx = gaze[0] - eyes.x, dy = gaze[1] - eyes.y, dz = gaze[2] - eyes.z, yaw = Math.atan2(dx, dz) - facing - turn, pitch = Math.atan2(dy, Math.hypot(dx, dz)); gx = Math.atan2(Math.sin(yaw), Math.cos(yaw)); gy = pitch; if (Math.abs(gx) > 2.0) gx = Math.sign(gx) * 1.2; }
    const thingy = P.kind === 'thing', hx = clamp(gx, -1.25, 1.25) * (thingy ? .35 : .62), hy = clamp(gy, -.8, .8) * (thingy ? .25 : .55), small = noise(t * .55, seed + 9) * .035 * L;
    rig.bone.head.rotation.set((head[0] - hy - back * (thingy ? .2 : .72)) * (thingy ? .5 : 1) + - beats.reduce((sum, b) => sum + pulse(b.u) * b.a, 0) * .075 * talking * clamp(.6 + .3 * L, .5, 1.2), hx + small + head[1], (head[2] * (seed % 2 ? 1 : -1) * (thingy ? .7 : 1) + noise(t * .42, seed + 7) * .025) * (P.low ? .25 : 1) + shiver, 'YXZ'); if (P.low) rig.bone.head.rotation.x *= .25;
    if (thingy) { const q = squash + Math.sin(t * 2.4 + seed) * .012 * L + hop * .06 + (w ? Math.abs(Math.sin(gait)) * .03 * w : 0) + (mouth?.open || 0) * .02; rig.hold?.scale.set(1 - q * .5, 1 + q, 1 - q * .5); }
    const dart = Math.floor(t * 1.1 + seed), jump = [noise(dart, seed) * .05 * L, noise(dart, seed + 2) * .03 * L]; rig.express(f, { t, seed, shut, mouth: mouth || { open: 0, shape: 'X' }, gaze: [Math.tan(clamp(gx - hx, -.6, .6)) + jump[0], Math.tan(clamp(gy - hy, -.5, .5)) + jump[1]] });
    for (const n of ['L', 'R']) { const e = rig.bone['ear' + n]; if (e) e.rotation.set(noise(t * .9, seed + 11) * .05 + f.chest * .5, 0, (n === 'L' ? 1 : -1) * ((f.tilt > .4 || f.smile < -.4 ? .42 : 0) + Math.max(0, Math.sin(t * .7 + seed) - .985) * 14)); }
    if (rig.bone.tail) rig.bone.tail.rotation.set(0, Math.sin(t * (2 + 3.5 * Math.max(0, f.smile))) * (.16 + .34 * Math.max(0, f.smile)), 0);
    for (const n of ['L', 'R']) rig.bone['arm' + n].position.y += shrug * P.R * .20 + breath * .12;

    // A hand sent further than the arm is long takes the body with it.
    for (const g of gestures) if (g.target && rig.hands && !wants.find(x => x.name === g.name)?.point) { const b = rig.bone['arm' + (g.left ? 'L' : 'R')].getWorldPosition(v1), far = b.distanceTo(v2.set(...g.target)) / (P.A * k) - .96; if (far > 0) { const more = Math.min(P.kind === 'thing' ? .3 : .85, far * 1.1) * g.w; rig.bone.chest.rotation.x += more; rig.bone.head.rotation.x -= more * .5; } }
    // Feet first: they stay where they are planted and the knees work out the rest.
    if (P.legs !== false) for (const n of ['L', 'R']) {
      const s = n === 'L' ? -1 : 1, sole = rest['foot' + n]; let x = sole.x, y = sole.y, z = sole.z, roll = 0;
      if (w) { const len = P.hip * 1.25, p = ((gait / Math.PI + (s > 0 ? 0 : 1)) / 2 % 1 + 1) % 1, swing = p > .5, u = swing ? (p - .5) * 2 : p * 2, e = u * u * (3 - 2 * u); z += w * (swing ? lerp(-.5, .5, e) : lerp(.5, -.5, u)) * len; y += w * (swing ? Math.sin(u * Math.PI) * P.hip * .22 : 0); roll = w * (swing ? lerp(.6, -.35, u) : u > .8 ? (u - .8) * 3 : lerp(-.25, 0, clamp(u * 5))); x *= lerp(1, .8, w); }
      if (sit) { z = lerp(z, P.hip * .92, sit); y = lerp(y, Math.max(sole.y, hips.position.y * 0 + sole.y), sit); }
      if (hop || float) { y += (hop * .03 + float * 0); z -= hop * .06; roll += hop * .7 + float * .5; }
      if (lie) continue;
      reach(rig, ['leg' + n, 'shin' + n, 'foot' + n], rig.localToWorld(v2.set(x, y, z)).toArray(), [s * .12, 0, 1]);
      rig.bone['shin' + n].updateWorldMatrix(true, false); rig.bone['shin' + n].getWorldQuaternion(q1).invert(); rig.getWorldQuaternion(q2).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, s * .12, 0))); rig.bone['foot' + n].quaternion.copy(q1.multiply(q2));
    }
    if (rig.hands) arms(rig, { t, seed, life: L, w, gait, sit, speak, beats, carry, gestures: wants });
    rig.updateMatrixWorld(true); rig.strange?.(t); return rig;
  };
  rig.traverse(m => { if (m.isMesh && m.material?.transparent) m.castShadow = false; });
}
export { tint, pick };
