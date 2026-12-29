// Something that is pretending to be a person. In a world of simple printed faces it has a real one: wet eyes, too many teeth, a jaw
// that is cut out like a puppet's, a neck that goes on. It hardly breathes, it blinks one eye at a time, and its elbows do as they like.
import { THREE, clamp, lerp, eye, paint, put, slab, noise, sculpt } from '../kit.js';

export const FORMS = {
  smiler: { skin: 0xd9a27c, eyes: 'real', teeth: 26, smile: 1, gap: .62 },
  hollow: { skin: 0xb9bdb4, eyes: 'black', teeth: 0, smile: -.25, gap: .06, pale: true },
  blank: { skin: 0xd8c9ba, eyes: 'none', teeth: 34, smile: .9, gap: .30 },
};
export const ODD = { neck: 0, jaw: 0, smile: null, bend: 0, to: null };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), gauss = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);

/** The head: a ball pushed about until it has a forehead, sockets, cheekbones, a nose and a chin. n is a direction, R = 1. */
function skull(n) {
  const { x, y, z } = n, f = Math.max(0, z), X = Math.abs(x), low = clamp(-y - .05), p = V(x * (1 - .24 * low ** 1.3), y * (y < 0 ? 1.12 : 1.04), z * .98);
  let out = -.115 * gauss(X, y, .37, .10, .20, .15) + .05 * gauss(X, y, .36, .33, .30, .08) + .075 * gauss(X, y, .56, -.20, .20, .16) - .05 * gauss(X, y, .62, -.52, .18, .20) + .085 * gauss(x, y, 0, -.86, .26, .16) + .035 * gauss(x, y, 0, -.42, .42, .20);
  const ridge = clamp((.22 - y) / .46); out += (.05 + .20 * ridge ** 1.5) * Math.exp(-((x / (.075 + .055 * ridge)) ** 2)) * (y < .26 && y > -.27 ? Math.min(1, (y + .27) / .07) * Math.min(1, (.26 - y) / .16) : 0) + .06 * gauss(X, y, .10, -.20, .055, .055);
  return p.addScaledVector(V(x * .3, 0, 1), out * f ** .6);
}
const at = (x, y) => skull(V(x, y, Math.sqrt(Math.max(.02, 1 - x * x - y * y))).normalize());
const WIDE = .60;
/** The line between the lips, from the middle to the corner and on to the hinge at the ear. */
const lipLine = (x, smile) => { const X = Math.abs(x), k = Math.min(1, X / WIDE); return -.50 + (.27 * k * k - .05) * smile + Math.max(0, X - WIDE) * lerp(1.0, .55, clamp(smile)); };

/** Where the head goes when the neck lets out `state.neck` metres: straight up, or over to `state.to` and down in front of it. */
export function craned(here, state, r) {
  const out = here.clone(); if (state.neck <= .001) return out; out.y += state.neck;
  if (state.to) {   // beside the face it wants to look into, as near as the neck allows; from a high chair that is downwards
    const flat = V(state.to[0] - here.x, 0, state.to[2] - here.z), d = flat.length(), goal = here.clone().addScaledVector(flat.normalize(), Math.max(0, d - r * 3.4)); goal.y = state.to[1] - r * .1;
    const way = goal.sub(here), far = way.length(), go = Math.min(far, state.neck * 1.35); out.lerp(here.clone().addScaledVector(way.normalize(), go), state.lean ?? 1);
  }
  return out;
}
/** Real fingers, a joint too long. */
export function fingers(rig, n, L, color) {
  const s = n === 'L' ? -1 : 1, r = L * 1.05, bones = { palm: [null, 0, 0, 0], thumb: ['palm', -s * r * .4, -r * .3, r * .7] }, clay = [{ bone: 'palm', a: [0, -r * .15, 0], b: [0, -r * 1.0, 0], r: r * .72, r2: r * .84, color, squash: [.55, 1, 1.15] }, { bone: 'thumb', a: [-s * r * .4, -r * .3, r * .7], b: [-s * r * .75, -r * 1.35, r * 1.35], r: r * .25, r2: r * .19, color }];
  const nail = new THREE.Color(color).lerp(new THREE.Color(0x5a2c2c), .45).getHex();
  [.62, .21, -.21, -.60].forEach((z, i) => { const len = [1.25, 1.5, 1.4, 1.05][i], a = [0, -r * 1.45, r * z], b = [0, -r * (1.45 + len), r * z * 1.25], c = [0, -r * (1.45 + len * 1.9), r * z * 1.35]; bones['f' + i] = ['palm', ...a]; bones['g' + i] = ['f' + i, ...b]; clay.push({ bone: 'f' + i, a, b, r: r * .22, r2: r * .20, color }, { bone: 'g' + i, a: b, b: c, r: r * .20, r2: r * .14, color }, { bone: 'g' + i, a: [s * r * .08, c[1] + r * .06, c[2]], r: r * .11, color: nail }); });
  const m = sculpt({ bones, clay, detail: 74, blend: r * .09, material: paint(0xffffff, { vertex: true, rough: .32 }) }); rig.bone['hand' + n].add(m); (rig.hands ||= {})[n] = m;
  m.curl = (v, point = 0) => { const p = { thumb: [0, 0, -s * v * .8] }; for (let i = 0; i < 4; i++) { const k = v * (i === 0 ? 1 - point : 1) * (.9 + .07 * i); p['f' + i] = [0, 0, -s * k * 1.5]; p['g' + i] = [0, 0, -s * k * 1.5]; } m.pose(p); }; m.curl(.22);
}

export function uncanny(rig, F, o, hairDress) {
  const form = FORMS[o.form ?? 'smiler']; if (!form) throw new Error(`no anomaly "${o.form}"; there are: ${Object.keys(FORMS).join(', ')}`);
  const c = o.colors || {}, { R } = F, skin = c.skin ?? form.skin, head = rig.bone.head, g = new THREE.Group(); g.position.set(...F.at); head.add(g); rig.face = g; rig.headAt = F;
  const own = { smile: { value: form.smile }, gap: { value: form.gap }, side: { value: 1 } }, geo = new THREE.SphereGeometry(1, 150, 110), p = geo.attributes.position, dir = new Float32Array(p.array), tone = new Float32Array(p.count * 3), base = new THREE.Color(skin), red = new THREE.Color(form.pale ? 0x6d6a78 : 0xc2412f), dark = new THREE.Color(form.pale ? 0x2a2a34 : 0x5b2a26), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const n = V(p.getX(i), p.getY(i), p.getZ(i)), X = Math.abs(n.x), q = skull(n).multiplyScalar(R); p.setXYZ(i, q.x, q.y, q.z); k.copy(base).lerp(red, n.z > 0 ? .30 * gauss(X, n.y, .55, -.20, .22, .16) + .26 * gauss(n.x, n.y, 0, -.18, .13, .10) : 0).lerp(dark, n.z > 0 ? (form.pale ? .85 : .50) * gauss(X, n.y, .37, .06, .17, .13) : 0); tone.set([k.r, k.g, k.b], i * 3); }
  geo.setAttribute('dir', new THREE.BufferAttribute(dir, 3)); geo.setAttribute('color', new THREE.BufferAttribute(tone, 3)); geo.computeVertexNormals();
  /** Upper or lower part: the same head, and each throws away what belongs to the other. Inside it is dark and red. */
  const flesh = side => { const m = paint(0xffffff, { vertex: true, rough: .30, side: THREE.DoubleSide }); m.shadowSide = THREE.FrontSide; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { smile_: own.smile, gap_: own.gap }); s.vertexShader = 'attribute vec3 dir; varying vec3 dir_;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n dir_ = dir;');
    s.fragmentShader = 'varying vec3 dir_; uniform float smile_, gap_;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n = normalize(dir_); float X = abs(n.x), k = min(1., X / ${WIDE.toFixed(2)}), y = -.50 + (.27 * k * k - .05) * smile_ + max(0., X - ${WIDE.toFixed(2)}) * mix(1., .55, clamp(smile_, 0., 1.)), open = .006 + gap_ * .15 * sqrt(max(0., 1. - k * k)) * step(X, ${WIDE.toFixed(2)}), d = n.y - y;
        bool face = n.z > -.10; ${side > 0 ? 'if (face && d < open) discard;' : 'if (!face || d > -open) discard;'}
        float lip = smoothstep(.075, .0, abs(d) - open) * step(X, ${(WIDE + .03).toFixed(2)}); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .36, .34), lip * .55); if (!gl_FrontFacing) diffuseColor.rgb = vec3(.10, .008, .012); }`); }; m.customProgramCacheKey = () => 'uncanny' + side; return m; };
  put(g, geo, flesh(1)); const jaw = new THREE.Group(), hinge = [0, -.10 * R, -.10 * R]; jaw.position.set(...hinge); g.add(jaw); put(jaw, geo, flesh(-1), hinge.map(x => -x));
  const throat = put(g, new THREE.SphereGeometry(R * .60, 32, 20), new THREE.MeshBasicMaterial({ color: 0x120204 }), [0, -R * .36, R * .02]); throat.castShadow = false; throat.scale.set(1, .8, .9);
  const tongue = put(jaw, new THREE.SphereGeometry(R * .26, 28, 18), paint(0xa83a44, { rough: .25 }), [0, -R * .46, R * .62]); tongue.scale.set(1.1, .32, 1.35); tongue.castShadow = false;
  for (const s of [-1, 1]) { const e = put(g, new THREE.SphereGeometry(R * .20, 24, 18), paint(skin, { rough: .35 }), [s * R * .97, -R * .02, -R * .02], [0, s * .5, 0]); e.scale.set(.42, 1.15, .75); }
  // ---- teeth, one by one, a little uneven
  const N = o.teeth ?? form.teeth, enamel = paint(form.pale ? 0xcfcbb8 : 0xf3ead2, { rough: .18 }), tooth = slab(1, 1, 1, .22, 3), rows = N ? [new THREE.InstancedMesh(tooth, enamel, N), new THREE.InstancedMesh(tooth, enamel, N)] : []; if (N) { g.add(rows[0]); jaw.add(rows[1]); }
  const gums = N ? [0, 1].map(j => { const m = put(j ? jaw : g, new THREE.BufferGeometry(), paint(0x8f3138, { rough: .3, side: THREE.DoubleSide })); m.castShadow = false; m.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(41 * 2 * 3), 3)); const ix = []; for (let i = 0; i < 40; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); m.geometry.setIndex(ix); m.frustumCulled = false; return m; }) : [];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); let set = null;
  const bite = smile => { if (!N || set === smile) return; set = smile; rows.forEach((row, j) => { const up = j ? -1 : 1, tall = .155; for (let i = 0; i < N; i++) { const x = ((i + .5) / N * 2 - 1) * WIDE * .97, y = lipLine(x, smile), w = WIDE * 2 / N * (.93 + .1 * Math.sin(i * 7.1 + j)), h = tall * (1 - .35 * (x / WIDE) ** 2) * (.94 + .12 * Math.sin(i * 3.7 + j * 2)); const root = at(x, y + up * h), tip = at(x, y), q = root.clone().add(tip).multiplyScalar(.5 * .925), pos = q.multiplyScalar(R), pitch = Math.atan2(root.z - tip.z, (root.y - tip.y)) * .8; if (j) pos.sub(V(...hinge)); row.setMatrixAt(i, M.compose(pos, Q.setFromEuler(E.set(pitch, Math.asin(clamp(x * .95, -1, 1)), .05 * Math.sin(i * 5.3 + j), 'YXZ')), V(w * R, h * R, .09 * R))); } row.instanceMatrix.needsUpdate = true; row.frustumCulled = false;
    const a = gums[j].geometry.attributes.position; for (let i = 0; i <= 40; i++) { const x = (i / 40 * 2 - 1) * WIDE, y = lipLine(x, smile); for (let v = 0; v < 2; v++) { const pos = at(x, y + up * (v ? .24 : .10)).multiplyScalar(R * .905); if (j) pos.sub(V(...hinge)); a.setXYZ(i * 2 + v, pos.x, pos.y, pos.z); } } a.needsUpdate = true; gums[j].geometry.computeVertexNormals(); }); };
  // ---- eyes
  const kindOf = o.eyes ?? form.eyes, size = R * .205; rig.eyes = [];
  if (kindOf !== 'none') rig.eyes = [-1, 1].map(s => { const q = at(s * .36, .08), e = eye(size, { iris: kindOf === 'black' ? 0x050507 : c.eyes ?? 0x4f9ad6, lid: new THREE.Color(skin).multiplyScalar(form.pale ? .62 : .84).getHex(), white: kindOf === 'black' ? 0x08080a : 0xf6efe4, glow: kindOf === 'black' ? .2 : 1.0 }); e.position.set(q.x * R, q.y * R, q.z * R - size * .52); e.rotation.y = s * .16; e.side = s; g.add(e); if (kindOf === 'black') { e.ball.material = paint(0x040405, { rough: .22 }); const dot = put(e, new THREE.SphereGeometry(size * .055, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.7) }), [0, 0, size * .99]); dot.castShadow = false; } return e; });
  const hairy = c.brows ?? c.hair ?? 0x5a2f18; rig.brows = kindOf === 'none' || form.pale ? [] : [-1, 1].map(s => { const b = put(g, new THREE.CapsuleGeometry(R * .030, R * .25, 6, 14), paint(hairy, { rough: .9 })); b.side = s; return b; });
  // ---- the neck: as many rings as it takes
  const RINGS = 60, ring = new THREE.InstancedMesh(new THREE.TorusGeometry(R * .235, R * .085, 12, 28), paint(new THREE.Color(skin).multiplyScalar(.93), { rough: .34 }), RINGS), pipe = new THREE.InstancedMesh(new THREE.CylinderGeometry(R * .24, R * .24, R * .12, 24), ring.material, RINGS); ring.castShadow = pipe.castShadow = true; ring.frustumCulled = pipe.frustumCulled = false; rig.add(ring, pipe);
  hairDress(rig, { ...F, r: [R * .98, R * 1.02, R * .98] }, { ...o, kind: 'person', skin });

  const state = rig.odd = { ...ODD }; rig.smile = form.smile;
  rig.express = (f, { t = 0, gaze = [0, 0], mouth = { open: 0 }, seed = 0, shut = 0 } = {}) => {
    const smile = clamp(state.smile ?? form.smile, -1, 1), jawOpen = Math.max(state.jaw, mouth.open * .30), wink = s => { const every = 4.7 + s, n = Math.floor(t / every), d = t - (n + .35 + .1 * s) * every; return d > 0 && d < .42 ? Math.sin(d / .42 * Math.PI) : 0; };   // one eye, then, much later, the other
    own.smile.value = smile; own.gap.value = N ? lerp(form.gap * clamp(.25 + smile), 1, clamp(jawOpen * 1.6)) : lerp(form.gap, 1, clamp(jawOpen * 2)); bite(smile); jaw.rotation.x = jawOpen * .82; jaw.position.y = hinge[1] - jawOpen * R * .20; tongue.visible = jawOpen > .06; throat.visible = true;
    for (const e of rig.eyes) e.act({ open: clamp(1.02 + .12 * state.jaw - wink(e.side)) * (1 - shut), squint: .10 * clamp(smile), slant: 0, look: [clamp(gaze[0] / .6, -1, 1), clamp(gaze[1] / .6, -.9, .9)], pupil: lerp(.40, .20, clamp(state.jaw + state.neck * .5)), tear: 0 });
    for (const b of rig.brows) { const q = at(b.side * .37, .40 + .03 * f.brow); b.position.set(q.x * R, q.y * R, q.z * R); b.rotation.set(0, b.side * .30, Math.PI / 2 - b.side * (.10 + f.tilt * .35)); }
  };
  /** After the ordinary acting: what an ordinary body cannot do. */
  rig.strange = t => {
    const up = V(0, 1, 0), root = rig.bone.chest.localToWorld(V(...head.home.toArray())), kx = rig.scale.x; head.updateWorldMatrix(true, false);
    if (state.neck > .001) { const here = head.getWorldPosition(V()), goal = craned(here, state, R * kx); goal.x += noise(t * .5, 3) * .05 * state.neck; goal.z += noise(t * .43, 8) * .05 * state.neck; head.position.copy(head.parent.worldToLocal(goal)); head.updateWorldMatrix(false, true); }
    // The rings follow a curve: up out of the collar first, then into the head from below.
    const a = rig.worldToLocal(root.clone()).addScaledVector(up, -R * .10), b = rig.worldToLocal(head.localToWorld(V(0, F.at[1] - R * .55, -R * .10))), far = a.distanceTo(b), c1 = a.clone().addScaledVector(up, far * .55), c2 = b.clone().addScaledVector(up, state.to ? far * .25 : -far * .35).add(V(0, 0, state.to ? -far * .12 : 0)), curve = new THREE.CubicBezierCurve3(a, c1, c2, b), n = clamp(Math.round(curve.getLength() / (R * .15)), 3, RINGS), slim = 1 - .28 * clamp(state.neck / 1.4);
    for (let i = 0; i < n; i++) { const u = i / (n - 1), q = curve.getPointAt(u), way = curve.getTangentAt(u); Q.setFromUnitVectors(V(0, 0, 1), way); ring.setMatrixAt(i, M.compose(q, Q, V(slim, slim, slim))); Q.setFromUnitVectors(up, way); pipe.setMatrixAt(i, M.compose(q, Q, V(slim, curve.getLength() / n / (R * .10), slim))); } ring.count = pipe.count = n; ring.instanceMatrix.needsUpdate = pipe.instanceMatrix.needsUpdate = true;
    // Elbows: the arm turns about the line from shoulder to hand, so the hand stays and the elbow goes where none should.
    if (state.bend > .01) for (const s of ['L', 'R']) { const arm = rig.bone['arm' + s], hand = rig.bone['hand' + s]; arm.updateWorldMatrix(true, true); const p0 = arm.getWorldPosition(V()), axis = hand.getWorldPosition(V()).sub(p0).normalize(), turn = new THREE.Quaternion().setFromAxisAngle(axis, state.bend * Math.PI * (s === 'L' ? 1 : -1)), was = arm.getWorldQuaternion(new THREE.Quaternion()), par = arm.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); arm.quaternion.copy(par.multiply(turn).multiply(was)); }
    rig.updateMatrixWorld(true);
  };
}
