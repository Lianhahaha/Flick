// A crowd: up to a few hundred little people who are all somebody, drawn as eight instanced parts.
// They share one face, and it can change its mind: { mood, doing, face } come from the plan, one cue for all of them.
import { THREE, paint, slab, random, noise, lerp, clamp, TAU } from '../kit.js';
import { toyActor } from './toy.js';
import { feel } from './actor.js';

export const DOING = ['stand', 'walk', 'run', 'panic', 'cheer', 'dance', 'wave', 'point', 'dig', 'look_up', 'sleep', 'sit', 'bow'];
const SKINS = [0xf6c79b, 0xe8b080, 0xc98a5e, 0x9a6240, 0x6b4228, 0xf9d6b4], HAIR = [0x2a1c18, 0x5a2f1c, 0x8a4a24, 0xd9a84a, 0x3a3a44, 0xc25a1e, 0xd8d4cc], TOPS = [0xe0483f, 0x3b7fd1, 0xf0b52c, 0x46a86a, 0xf4f1ea, 0x9a5fc0, 0xf08a3c, 0x2fa8a0, 0xf27ba5, 0x4a4f6a], LEGS = [0x34466b, 0x5a4632, 0x3a3a44, 0x6a6f7a, 0x7a3f34];
const B = { hip: .335, torso: .178, deep: .092, neck: .70, R: .15, A: .083, L: .085 };

/** crowd(group, { count, area: [w, d], ring: radius, gap: radius, colors: { tops, skin, hair }, pale, hats, seed }) */
export function crowd(g, o) {
  const n = Math.min(400, Math.max(1, o.count ?? 30)), r = random(o.seed ?? 21), [w, d] = o.area ?? [Math.sqrt(n) * 1.5, Math.sqrt(n) * 1.3], c = o.colors || {}, tops = [].concat(c.tops ?? c.top ?? TOPS), skins = [].concat(c.skin ?? (o.pale ? [0x9fb3ab, 0x8fa896] : SKINS)), hairs = [].concat(c.hair ?? HAIR), people = [];
  for (let i = 0; i < n; i++) {
    let x = 0, z = 0; for (let k = 0; k < 40; k++) { if (o.ring) { const a = r() * TAU, q = o.ring + r() * (o.deep ?? 3); x = Math.sin(a) * q; z = Math.cos(a) * q; } else { x = (r() - .5) * w; z = (r() - .5) * d; } if (Math.hypot(x, z) >= (o.gap ?? 0) && people.every(p => Math.hypot(p.x - x, p.z - z) > .74 * (1 - k / 60))) break; }
    const child = r() > .82; people.push({ x, z, tall: child ? 1.12 + r() * .12 : 1.56 + r() * .24, k: child ? 1.14 : 1, top: tops[r() * tops.length | 0], skin: skins[r() * skins.length | 0], hair: hairs[r() * hairs.length | 0], legs: LEGS[r() * LEGS.length | 0], hat: o.hats === false ? -1 : r(), beat: r(), turn: (r() - .5) * .5 });
  }
  const white = () => paint(0xffffff, { rough: .8 }), S = (a, b, c2, q = .02) => slab(a, b, c2, q, 2), parts = {}, make = (name, geo, colour, material = white()) => { const m = new THREE.InstancedMesh(geo, material, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; people.forEach((p, i) => m.setColorAt(i, new THREE.Color(colour(p)))); g.add(m); parts[name] = m; };
  make('torso', S(B.torso * 2, B.neck - B.hip, B.deep * 2), p => p.top); for (const s of ['L', 'R']) { make('arm' + s, S(B.A * 1.9, .34, B.A * 1.9).translate(0, -.14, 0), p => p.top); make('hand' + s, S(B.A * 1.88, .075, B.A * 1.88).translate(0, -.335, 0), p => p.skin); make('leg' + s, S(B.L * 1.96, B.hip, B.deep * 1.86).translate(0, -B.hip / 2, 0), p => p.legs); }
  make('head', S(B.R * 1.94, B.R * 1.92, B.R * 1.8, .045), p => p.skin); make('hair', S(B.R * 2.1, B.R * .74, B.R * 2.0, .05), p => p.hair); make('back', S(B.R * 2.06, B.R * 1.5, B.R * .5, .04), p => p.hair); make('hat', new THREE.CylinderGeometry(B.R * .95, B.R * 1.0, B.R * .9, 16), p => tops[(p.beat * 97 | 0) % tops.length]); make('brim', new THREE.CylinderGeometry(B.R * 1.5, B.R * 1.5, B.R * .12, 20), p => tops[(p.beat * 97 | 0) % tops.length]);
  const model = toyActor({ age: 'adult', hair: 'bald', pale: o.pale, colors: { skin: skins[0] } }); let sheet = null; model.face.traverse(m => { if (!sheet && m.isMesh && m.material.map) sheet = m; }); make('face', new THREE.PlaneGeometry(B.R * 1.92, B.R * 1.92), () => 0xffffff, sheet.material); parts.face.castShadow = false; parts.face.instanceColor = null;
  const M = new THREE.Matrix4(), root = new THREE.Matrix4(), tip = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), none = new THREE.Matrix4().makeScale(0, 0, 0);
  const set = (name, i, x, y, z, rx = 0, ry = 0, rz = 0, k = one) => { M.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), k); parts[name].setMatrixAt(i, M.premultiply(tip)); };
  /** Everybody at time t. `aim` is a point in the crowd's own space, an angle, or nothing. */
  g.act = ({ t, mood = 'neutral', was = mood, blend = 1, doing = 'stand', since = 0, aim = 0 }) => {
    model.express(feel(was, mood, blend), { t }); const moving = doing === 'walk' || doing === 'run' || doing === 'panic', pace = { walk: 1.15, run: 3.4, panic: 3.0 }[doing] || 0;
    people.forEach((p, i) => {
      const u = t + p.beat * 9, s = p.tall; let x = p.x, z = p.z, y = 0, ry = typeof aim === 'number' ? aim + p.turn * .5 : Math.atan2(aim[0] - x, aim[1] - z) + p.turn * .25, lean = 0, armL = .06, armR = -.06, swingL = 0, swingR = 0, stepL = 0, stepR = 0, nod = noise(u * .35, i) * .06, tilt = 0;
      if (moving) { const go = Math.max(0, t - since), wild = doing === 'panic' ? (p.beat * TAU) : typeof aim === 'number' ? aim : Math.atan2(aim[0], aim[1]), far = go * pace * (.8 + p.beat * .4), wrap = (a, m) => ((a + m / 2) % m + m) % m - m / 2; if (doing === 'panic') { const a = wild + go * (p.beat > .5 ? 1.6 : -1.6), R = 1.0 + p.beat; x += (Math.sin(a) - Math.sin(wild)) * R; z += (Math.cos(a) - Math.cos(wild)) * R; ry = a + (p.beat > .5 ? 1 : -1) * Math.PI / 2; } else { x = wrap(x + Math.sin(wild) * far, Math.max(w, 2)); z = wrap(z + Math.cos(wild) * far, Math.max(d, 2)); ry = wild + p.turn * .2; } const f = u * pace * 3.1; stepL = Math.sin(f) * (doing === 'walk' ? .55 : .95); stepR = -stepL; y = Math.abs(Math.cos(f)) * .03 * s; swingL = -stepL; swingR = -stepR; lean = doing === 'walk' ? .03 : .16; }
      const hop = Math.max(0, Math.sin(u * 7.5));
      if (doing === 'panic') { swingL = swingR = 0; armL = 2.75 + Math.sin(u * 21) * .25; armR = -2.75 + Math.sin(u * 19) * .25; }
      if (doing === 'cheer') { y = hop * .14 * s; armL = 2.6 + Math.sin(u * 9) * .3; armR = -2.6 + Math.sin(u * 8.3) * .3; } if (doing === 'dance') { tilt = Math.sin(t * 5.6 + i % 2 * Math.PI) * .13; y = Math.abs(Math.sin(t * 5.6)) * .05; armL = 1.3 + Math.sin(t * 5.6 + i) * .9; armR = -1.3 + Math.sin(t * 5.6 + i) * .9; ry += Math.sin(t * 2.8 + i) * .3; }
      if (doing === 'wave') armR = -2.55 + Math.sin(u * 9) * .4; if (doing === 'point') swingR = -1.5; if (doing === 'dig') { const a = (u * 1.5) % 1, k = a < .6 ? a / .6 : 1 - (a - .6) / .4; swingL = swingR = -.5 - k * 1.9; lean = .34 - k * .3; } if (doing === 'look_up') nod = -.45; if (doing === 'bow') { lean = .9; } if (doing === 'sit') { y = -B.hip * .78 * s; stepL = stepR = -1.45; }
      e.set(lean, ry, tilt); root.compose(v.set(x, y, z), q.setFromEuler(e), new THREE.Vector3(s, s, s)); if (doing === 'sleep') { e.set(-Math.PI / 2, 0, ry); root.compose(v.set(x, B.deep * s, z), q.setFromEuler(e), new THREE.Vector3(s, s, s)); }
      tip.copy(root); const sh = B.neck - .03, hy = B.neck + B.R * .93; set('torso', i, 0, (B.neck + B.hip) / 2, 0); set('armL', i, -(B.torso + B.A), sh, 0, swingL, 0, -armL); set('handL', i, -(B.torso + B.A), sh, 0, swingL, 0, -armL); set('armR', i, B.torso + B.A, sh, 0, swingR, 0, -armR); set('handR', i, B.torso + B.A, sh, 0, swingR, 0, -armR); set('legL', i, -B.torso / 2, B.hip, 0, stepL); set('legR', i, B.torso / 2, B.hip, 0, stepR);
      tip.multiply(M.compose(v.set(0, hy, 0), q.setFromEuler(e.set(nod, noise(u * .3, i + 60) * .25, 0)), new THREE.Vector3(p.k, p.k, p.k))); const hatted = p.hat > .78; set('head', i, 0, 0, 0); set('face', i, 0, 0, B.R * .91); if (p.hat > .97) parts.hair.setMatrixAt(i, none); else set('hair', i, 0, B.R * .80, -B.R * .06); set('back', i, 0, B.R * .16, -B.R * .80); if (hatted) { set('hat', i, 0, B.R * 1.42, 0); set('brim', i, 0, B.R * 1.0, B.R * .1); } else { parts.hat.setMatrixAt(i, none); parts.brim.setMatrixAt(i, none); }
    });
    for (const k in parts) parts[k].instanceMatrix.needsUpdate = true;
  };
  g.act({ t: 0 }); const R = o.ring ? o.ring + (o.deep ?? 3) : 0, X = R || w / 2, Z = R || d / 2; g.space = [X, Z];
  /** The one nearest to us, for a close picture of the crowd. */
  g.front = () => people.reduce((a, b) => b.z - Math.abs(b.x) * .8 > a.z - Math.abs(a.x) * .8 ? b : a); return g;
}
