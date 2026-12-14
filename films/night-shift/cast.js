// Night Shift: the cast. Each character is a list of bones and the clay on them.
import { THREE, sculpt, paint, put, eye, tube, lerp, clamp, noise, reach, TAU, look } from '/stage/kit.js';

const FUR = 0x3a3488, BELLY = 0x5f57b4, TIP = 0x9c98ea, SKIN = 0xf0b592, HAIR = 0x4a2519;

/** Mun: two and a half metres of midnight plush. Faces +z. */
export function mun() {
  const bones = {
    hips: [null, 0, .55, 0], chest: ['hips', 0, 1.2, 0], head: ['chest', 0, 1.68, .02], earL: ['head', -.30, 2.22, 0], earR: ['head', .30, 2.22, 0],
    armL: ['chest', -.46, 1.42, 0], foreL: ['armL', -.86, 1.02, .06], handL: ['foreL', -1.06, .56, .16],
    armR: ['chest', .46, 1.42, 0], foreR: ['armR', .86, 1.02, .06], handR: ['foreR', 1.06, .56, .16],
  };
  const clay = [
    { bone: 'hips', a: [0, .52, 0], r: .56, color: FUR, squash: [1.08, .9, .95] }, { bone: 'chest', a: [0, 1.2, 0], r: .52, color: FUR, squash: [1, 1.05, .9] },
    { bone: 'hips', a: [0, .68, .22], r: .37, color: BELLY }, { bone: 'head', a: [0, 1.86, .02], r: .5, color: FUR, squash: [1.08, .9, .95] },
    { bone: 'hips', a: [-.3, .1, .16], b: [-.32, .1, .34], r: .15, color: FUR }, { bone: 'hips', a: [.3, .1, .16], b: [.32, .1, .34], r: .15, color: FUR },
  ];
  for (const [s, n] of [[-1, 'L'], [1, 'R']]) {
    clay.push({ bone: 'ear' + n, a: [s * .27, 2.18, 0], b: [s * .38, 2.44, -.03], r: .12, r2: .05, color: FUR });
    clay.push({ bone: 'arm' + n, a: [s * .46, 1.42, 0], b: [s * .86, 1.02, .06], r: .2, r2: .16, color: FUR }, { bone: 'fore' + n, a: [s * .86, 1.02, .06], b: [s * 1.06, .56, .16], r: .16, r2: .15, color: FUR });
    clay.push({ bone: 'hand' + n, a: [s * 1.06, .5, .17], r: .17, color: FUR });
    for (const f of [-1, 0, 1]) clay.push({ bone: 'hand' + n, a: [s * 1.07 + f * .09, .42, .2], b: [s * 1.08 + f * .13, .25, .25], r: .062, r2: .05, color: FUR });
  }
  const rig = sculpt({ bones, clay, detail: 84, blend: .07, material: paint(0xffffff, { vertex: true, rough: 1 }), fur: { length: .085, density: 62, layers: 26, droop: .45, tip: TIP, root: .3 } });
  const horn = paint(0xf3dfb4, { rough: .45 });
  for (const [s, n] of [[-1, 'L'], [1, 'R']]) for (const f of [-1, 0, 1]) {
    const c = put(rig.bone['hand' + n], new THREE.ConeGeometry(.034, .14, 12), horn, [s * .02 + f * .135, -.38, .11], [Math.PI * .94, 0, 0]); c.castShadow = true;
  }
  const eyes = [-1, 1].map(s => { const e = eye(.155, { lid: 0x2a2566 }); e.position.set(s * .2, .27, .44); e.rotation.y = s * .16; rig.bone.head.add(e); return e; });
  // Mouth: a lip line that can smile, a dark well behind it, teeth and a tongue that ride the lips.
  const mouth = new THREE.Group(); rig.bone.head.add(mouth);
  const CUT = 32, hole = new THREE.PlaneGeometry(1, 1, CUT, 10), gum = new THREE.Mesh(hole, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); gum.frustumCulled = false; mouth.add(gum);
  hole.setAttribute('color', new THREE.BufferAttribute(new Float32Array((CUT + 1) * 11 * 3), 3));
  const tongue = put(mouth, new THREE.SphereGeometry(1, 28, 18), paint(0xd0496a, { rough: .45, wrap: .3 })), ivory = paint(0xfff3d6, { rough: .35, emissive: 0xfff0d0, glow: .16 });
  const teeth = [1, -1].flatMap(row => Array.from({ length: row > 0 ? 8 : 6 }, (_, i) => ({ m: put(mouth, new THREE.ConeGeometry(.026, .1, 12), ivory), row, x: ((i + .5) / (row > 0 ? 8 : 6)) * 2 - 1, big: row > 0 && (i === 1 || i === 6) ? 1.6 : 1 })));
  rig.eyes = eyes; rig.mouth = mouth;
  /** open 0..1 (a roar), wide = half width, smile -1..1 lifts the corners */
  rig.talk = (open, wide = .15, smile = 0) => {
    mouth.visible = open > .012; if (!mouth.visible) return;
    const h = open * .5, top = x => .035 + smile * .10 * (x * x - .35) + open * .02 * (1 - x * x), low = x => top(x) - h * Math.sqrt(Math.max(0, 1 - x * x)), skin = (x, y) => .605 - x * x * 1.05 - Math.max(0, -y) * .22 - Math.max(0, y) * .3;
    const p = hole.attributes.position, c = hole.attributes.color;
    for (let j = 0, i = 0; j <= 10; j++) for (let k = 0; k <= CUT; k++, i++) { const x = k / CUT * 2 - 1, v = j / 10, y = lerp(top(x), low(x), v), d = .25 + .75 * Math.abs(v * 2 - 1) ** 3; p.setXYZ(i, x * wide, y, skin(x * wide, y)); c.setXYZ(i, .085 * d, .012 * d, .03 * d); }
    p.needsUpdate = c.needsUpdate = true;
    tongue.visible = open > .12; tongue.scale.set(wide * .58, h * .24, .03); tongue.position.set(0, low(0) + h * .22, skin(0, low(0)) + .004);
    for (const { m, row, x, big } of teeth) { const q = x * .9, s = clamp(h * 7, 0, 1) * big * lerp(1, .6, Math.abs(x)) * (.55 + open * .75), y = row > 0 ? top(q) - .045 * s : low(q) + .045 * s; m.visible = s > .06 && (row > 0 || open > .2); m.scale.setScalar(Math.max(s, .001)); m.position.set(q * wide, y, skin(q * wide, y) + .012); m.rotation.x = row > 0 ? Math.PI : 0; }
  };
  rig.act = o => eyes.forEach((e, i) => e.act({ ...o, slant: (o.slant || 0) * (i ? -1 : 1), look: o.look || [0, 0] }));
  rig.reach = (side, target, amount = 1) => reach(rig, ['arm' + side, 'fore' + side, 'hand' + side], target, [side === 'L' ? -1 : 1, -.5, -.4], amount);
  rig.talk(0); return rig;
}

/** Mun's forearm for close-ups: thick fur, three blunt fingers, claws he keeps filed. Points +y. */
export function paw() {
  const bones = { fore: [null, 0, -.5, 0], palm: ['fore', 0, 0, 0] }, clay = [{ bone: 'fore', a: [0, -.62, -.1], b: [0, -.05, 0], r: .085, r2: .07, color: FUR }, { bone: 'palm', a: [0, .03, 0], r: .078, color: FUR, squash: [1.12, 1, .75] }];
  const at = [[-.062, .07, 0, -.16], [0, .088, 0, 0], [.062, .07, 0, .16]];
  at.forEach(([x, y, z, lean], i) => {
    const x2 = x + Math.sin(lean) * .055, x3 = x2 + Math.sin(lean * 1.3) * .05;
    bones['a' + i] = ['palm', x, y, z]; bones['b' + i] = ['a' + i, x2, y + .055, z]; bones['c' + i] = ['b' + i, x3, y + .105, z];
    clay.push({ bone: 'a' + i, a: [x, y, z], b: [x2, y + .055, z], r: .033, r2: .030, color: FUR }, { bone: 'b' + i, a: [x2, y + .055, z], b: [x3, y + .10, z], r: .030, r2: .025, color: FUR });
  });
  bones.t1 = ['palm', -.075, .01, .03]; bones.t2 = ['t1', -.12, .045, .045];
  clay.push({ bone: 't1', a: [-.06, .0, .025], b: [-.12, .045, .045], r: .032, r2: .028, color: FUR }, { bone: 't2', a: [-.12, .045, .045], b: [-.137, .085, .05], r: .028, r2: .024, color: FUR });
  const rig = sculpt({ bones, clay, detail: 120, blend: .02, material: paint(0xffffff, { vertex: true, rough: 1 }), fur: { length: .017, density: 290, layers: 20, droop: .2, tip: TIP, root: .35 } });
  const horn = paint(0xf3dfb4, { rough: .35 });
  const claw = (bone, a) => { const c = put(rig.bone[bone], new THREE.ConeGeometry(.0135, .052, 14), horn, [Math.sin(a) * .022, .022, 0], [0, 0, -a]); c.scale.z = .8; };
  claw('c0', -.2); claw('c1', 0); claw('c2', .2); claw('t2', .3); rig.bone.t2.children.at(-1).position.set(-.02, .052, .006);
  rig.curl = c => { for (const i of [0, 1, 2]) rig.pose({ ['a' + i]: [c * .55, 0, 0], ['b' + i]: [c * .9, 0, 0], ['c' + i]: [c * .4, 0, 0] }); rig.pose({ t1: [0, 0, -c * .55], t2: [0, 0, -c * .5] }); };
  return rig;
}

/** A hanging human hand, wrist at the origin, fingers toward -y, back of the hand toward +z. */
export function hand({ grown = false, skin = SKIN } = {}) {
  const k = grown ? 1.24 : 1, thin = grown ? .84 : 1.06, L = grown ? 1.16 : .92;
  const bones = { fore: [null, 0, .02, 0], palm: ['fore', 0, 0, 0] }, clay = [{ bone: 'fore', a: [0, .075, 0], b: [0, 0, 0], r: .028 * thin, r2: .0235 * thin, color: skin, squash: [1.1, 1, .9] }];
  [[-.030, .052, .030], [-.010, .060, .034], [.011, .056, .032], [.030, .043, .026]].forEach(([x, l1, l2], i) => {
    l1 *= .62 * L; l2 *= .86 * L; const y = -.074 - (i === 1 ? .006 : i === 3 ? -.007 : .002), s = x * .16, r = (.0122 - (i === 3 ? .0014 : 0)) * thin;
    clay.push({ bone: 'palm', a: [x * .42, -.012, 0], b: [x, y, 0], r: .0185 * thin, r2: .0158 * thin, color: skin, squash: [1, 1, .82] });
    bones['a' + i] = ['palm', x, y, 0]; bones['b' + i] = ['a' + i, x + s, y - l1, 0]; bones['c' + i] = ['b' + i, x + s * 1.7, y - l1 - l2 * .55, 0];
    clay.push({ bone: 'a' + i, a: [x, y, 0], b: [x + s, y - l1, 0], r, r2: r * .95, color: skin }, { bone: 'b' + i, a: [x + s, y - l1, 0], b: [x + s * 1.7, y - l1 - l2 * .55, 0], r: r * .95, r2: r * .9, color: skin }, { bone: 'c' + i, a: [x + s * 1.7, y - l1 - l2 * .55, 0], b: [x + s * 2.1, y - l1 - l2, 0], r: r * .9, r2: r * .78, color: 0xf2a88c });
  });
  bones.t1 = ['palm', -.02, -.022, .006]; bones.t2 = ['t1', -.048, -.052, .014];
  clay.push({ bone: 't1', a: [-.016, -.018, .004], b: [-.048, -.052, .014], r: .0175 * thin, r2: .0135 * thin, color: skin }, { bone: 't2', a: [-.048, -.052, .014], b: [-.058, -.086, .018], r: .0135 * thin, r2: .0108 * thin, color: 0xf2a88c });
  const rig = sculpt({ bones, clay, detail: 150, blend: .0075, material: paint(0xffffff, { vertex: true, rough: .55, wrap: .5 }) });
  // The red thread bracelet: the one thing that says whose hand this is, both times.
  for (const [y, c] of [[.030, 0xe23b3b], [.037, 0xb9202c]]) { const b = put(rig.bone.fore, new THREE.TorusGeometry(.0262 * thin, .0034, 10, 40), paint(c, { rough: .9 }), [0, y, 0], [Math.PI / 2, .1, 0]); b.scale.set(1.12, .95, 1); }
  put(rig.bone.fore, new THREE.SphereGeometry(.0068, 16, 12), paint(0xffd257, { rough: .3, metal: .3 }), [.006, .033, .0262 * thin]);
  rig.scale.setScalar(k);
  /** c bends the fingers, spread opens them, seed keeps them from moving as one */
  rig.curl = (c, spread = 0, t = 0) => { for (let i = 0; i < 4; i++) { const w = c * (.75 + i * .14) + noise(t * .5, i + 3) * .035; rig.pose({ ['a' + i]: [-w * .55, 0, (i - 1.5) * spread * .11], ['b' + i]: [-w * .95, 0, 0], ['c' + i]: [-w * .6, 0, 0] }); } rig.pose({ t1: [-c * .2, 0, -spread * .35 + c * .15], t2: [-c * .3, 0, c * .2] }); };
  rig.curl(.5); return rig;
}

const arc = (w, h, r, color) => { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-w, 0, 0), new THREE.Vector3(0, -h, w * .25), new THREE.Vector3(w, 0, 0)); return new THREE.Mesh(new THREE.TubeGeometry(c, 14, r, 8), paint(color, { rough: .9 })); };
/** A sleeping head lying on its side, face toward +z, crown toward -x. Units: the head is 0.30 tall. */
export function sleeper({ hair = HAIR, skin = SKIN, long = true, cheek = 0xf08d7c } = {}) {
  const bones = { head: [null, 0, 0, 0] };
  const face = sculpt({ bones, detail: 70, blend: .025, material: paint(0xffffff, { vertex: true, rough: .6, wrap: .45 }), clay: [
    { bone: 'head', a: [0, 0, 0], r: .135, color: skin, squash: [1, 1, .95] }, { bone: 'head', a: [.055, 0, .022], r: .098, color: skin }, { bone: 'head', a: [.036, 0, .124], r: .0135, color: 0xf2a78a },
    { bone: 'head', a: [.052, .062, .078], r: .032, color: skin }, { bone: 'head', a: [.052, -.062, .078], r: .032, color: skin }, { bone: 'head', a: [.02, .135, -.005], r: .026, color: skin, squash: [1.1, .55, .8] }] });
  const locks = [{ bone: 'head', a: [-.035, 0, -.03], r: .142, color: hair }, { bone: 'head', a: [-.085, .06, .045], b: [-.04, .118, .035], r: .05, r2: .035, color: hair }, { bone: 'head', a: [-.095, -.01, .06], b: [-.055, -.1, .055], r: .052, r2: .036, color: hair }, { bone: 'head', a: [-.088, .035, .075], b: [-.062, -.045, .092], r: .034, r2: .022, color: hair }];
  if (long) for (let i = 0; i < 6; i++) { const z = -.02 - i * .016; locks.push({ bone: 'head', a: [-.05, -.08 + i * .02, z], b: [-.17 - i * .022 + (i % 2) * .05, -.115 + i * .004, z + .05 - i * .028], r: .052, r2: .016, color: i % 2 ? hair : new THREE.Color(hair).multiplyScalar(1.25) }); locks.push({ bone: 'head', a: [-.02, .115 - i * .012, -.02 - i * .012], b: [.12 + i * .018, .03 - i * .022, -.085 - i * .006], r: .038, r2: .018, color: hair }); }
  const mop = sculpt({ bones, clay: locks, detail: 80, blend: .02, material: paint(0xffffff, { vertex: true, rough: .5 }) });
  const g = new THREE.Group(); g.add(face, mop);
  for (const s of [-1, 1]) {
    const lash = arc(.029, .02, .0052, 0x2b1512); lash.position.set(.022, s * .052, .121); lash.rotation.set(0, 0, Math.PI / 2); lash.rotation.y = 0; g.add(lash);
    const brow = arc(.024, -.008, .0048, hair); brow.position.set(-.022, s * .054, .124); brow.rotation.z = Math.PI / 2; g.add(brow);
    const blush = new THREE.Mesh(new THREE.SphereGeometry(.026, 20, 14), paint(cheek, { opacity: .42 })); blush.position.set(.058, s * .07, .093); blush.scale.set(.75, 1, .35); g.add(blush);
  }
  const lips = arc(.015, .006, .004, 0xb9564f); lips.position.set(.084, 0, .108); lips.rotation.z = Math.PI / 2; g.add(lips); g.face = face; g.hair = mop;
  return g;
}

/** Sixteen: folded up as small as she can get, face hidden in her knees. Sits at the origin, faces +z. */
export function folded() {
  const shirt = 0xd9787c, jeans = 0x4b5f9a;
  const bones = { hips: [null, 0, .1, -.06], back: ['hips', 0, .3, -.08], head: ['back', 0, .52, .06] };
  const body = sculpt({ bones, detail: 110, blend: .03, material: paint(0xffffff, { vertex: true, rough: .85, wrap: .12 }), clay: [
    { bone: 'hips', a: [0, .12, -.07], r: .14, color: jeans }, { bone: 'back', a: [0, .2, -.1], b: [0, .42, -.04], r: .125, r2: .115, color: shirt },
    ...[-1, 1].flatMap(s => [
      { bone: 'hips', a: [s * .08, .12, -.02], b: [s * .085, .42, .2], r: .075, r2: .06, color: jeans }, { bone: 'hips', a: [s * .085, .42, .2], b: [s * .08, .07, .27], r: .058, r2: .042, color: jeans }, { bone: 'hips', a: [s * .08, .04, .27], b: [s * .085, .03, .37], r: .042, r2: .034, color: 0xf7efe0 },
      { bone: 'back', a: [s * .14, .42, -.03], b: [s * .2, .3, .14], r: .052, r2: .044, color: shirt }, { bone: 'back', a: [s * .2, .3, .14], b: [s * .03, .27, .30], r: .044, r2: .034, color: shirt }, { bone: 'back', a: [s * .03, .27, .305], b: [-s * .04, .265, .305], r: .03, r2: .022, color: SKIN }])] });
  const locks = [{ bone: 'head', a: [0, .585, .075], r: .142, color: HAIR }, { bone: 'back', a: [0, .56, -.02], b: [.01, .27, -.17], r: .095, r2: .035, color: HAIR }];
  for (let i = 0; i < 18; i++) { const a = (i / 17 - .5) * 4.4, s = Math.sin(a), c = Math.cos(a), long = .33 + (i * 7 % 5) * .022; locks.push({ bone: 'head', a: [s * .025, .69, .07 + c * .02], b: [s * .142, .56, .085 + c * .112], r: .036, r2: .036, color: i % 3 ? HAIR : 0x6e3b28 }, { bone: 'head', a: [s * .142, .56, .085 + c * .112], b: [s * .168 + Math.sin(i * 5) * .012, long, .10 + c * .135], r: .036, r2: .009, color: i % 3 ? HAIR : 0x6e3b28 }); }
  const mop = sculpt({ bones, detail: 120, blend: .009, material: paint(0xffffff, { vertex: true, rough: .62 }), clay: locks });
  const band = put(body.bone.back, new THREE.TorusGeometry(.028, .0045, 10, 30), paint(0xe23b3b), [.025, -.03, .385], [0, Math.PI / 2, 0]); band.castShadow = false;
  const g = new THREE.Group(); g.add(body, mop); g.sob = v => { for (const r of [body, mop]) r.pose({ back: [v, 0, 0], head: [v * 1.4, 0, v * .4] }); }; return g;
}

/** Stuffed rabbit, sixty percent ear. Sits at the origin, faces +z, 0.34 tall. */
export function rabbit() {
  const c = 0xeadcc6, d = 0xd6bfa4, bones = { body: [null, 0, .08, 0], head: ['body', 0, .17, 0], earL: ['head', -.035, .27, 0], earR: ['head', .035, .27, 0] };
  const r = sculpt({ bones, detail: 90, blend: .014, material: paint(0xffffff, { vertex: true, rough: 1 }), fur: { length: .011, density: 420, layers: 12, droop: .2, tip: 0xfff6e6, root: .6 }, clay: [
    { bone: 'body', a: [0, .08, 0], r: .07, color: c }, { bone: 'head', a: [0, .205, .01], r: .066, color: c, squash: [1.1, .95, 1] }, { bone: 'head', a: [0, .188, .062], r: .024, color: 0xfaf1e2 },
    { bone: 'earL', a: [-.034, .26, 0], b: [-.062, .40, -.01], r: .022, r2: .021, color: d }, { bone: 'earR', a: [.034, .26, 0], b: [.062, .39, -.01], r: .022, r2: .021, color: d },
    ...[-1, 1].flatMap(s => [{ bone: 'body', a: [s * .055, .12, .02], b: [s * .085, .055, .045], r: .021, color: c }, { bone: 'body', a: [s * .04, .035, .04], b: [s * .055, .026, .105], r: .027, color: c }])] });
  for (const s of [-1, 1]) put(r.bone.head, new THREE.SphereGeometry(.0088, 16, 12), paint(0x1a1014, { rough: .15 }), [s * .032, .046, .069]);
  put(r.bone.head, new THREE.SphereGeometry(.008, 16, 12), paint(0xd98080, { rough: .5 }), [0, .031, .092]).scale.set(1.2, .8, .7);
  return r;
}

/** The thing in the wardrobe: a spill of dark with too many joints. Every limb is re-bent each frame. */
export function thing() {
  const g = new THREE.Group(), dark = paint(0x0b0a14, { rough: .42, metal: .1 }); dark.envMapIntensity = 0;
  const body = tube(dark, 40, 20), head = put(g, new THREE.SphereGeometry(.15, 40, 30), dark); head.scale.set(.8, 1.35, .85); g.add(body);
  const arms = [0, 1].map(() => ({ arm: tube(dark, 36, 12), fingers: Array.from({ length: 5 }, () => tube(dark, 16, 8)) })); arms.forEach(a => g.add(a.arm, ...a.fingers));
  const slit = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.6, 6) }), eyes = [-1, 1].map(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(.03, 20, 12), slit); e.position.set(s * .058, .015, .128); e.rotation.z = s * .32; head.add(e); return e; });
  /** spine: points foot to head. hands: [{ from, via, to, aim, spread, curl }]. stare 0..1 opens the eyes. */
  g.act = ({ spine, hands = [], stare = 1, face = [0, 0, 0], t = 0 }) => {
    body.bend(spine.map((p, i) => [p[0] + noise(t * 1.3, i) * .02, p[1], p[2] + noise(t * 1.1, i + 9) * .02]), u => lerp(.25, .07, u) * (1 + .22 * Math.sin(u * 21 + t * 2.5)));
    head.position.set(...spine.at(-1)); head.rotation.set(...face); eyes.forEach(e => e.scale.set(1.25, Math.max(.01, stare * .34), .4));
    arms.forEach(({ arm, fingers }, i) => {
      const h = hands[i]; arm.visible = !!h; fingers.forEach(f => f.visible = !!h); if (!h) return;
      arm.bend([h.from, ...h.via, h.to], u => lerp(.055, .026, u) * (1 + .3 * Math.max(0, Math.sin(u * 15))));
      const aim = new THREE.Vector3(...h.aim).normalize(), up = new THREE.Vector3(...(h.up || [0, 1, 0])), side = aim.clone().cross(up).normalize(); up.copy(side).cross(aim);
      fingers.forEach((f, n) => { const s = (n - 2) * .5 * (h.spread ?? 1), L = .30 - Math.abs(n - 1.8) * .035, c = (h.curl ?? .4) + noise(t * 3, n + i * 7) * .16, P = (a, b, q) => [0, 1, 2].map(k => h.to[k] + aim.getComponent(k) * a + side.getComponent(k) * b + up.getComponent(k) * q);
        f.bend([P(0, 0, 0), P(L * .34, s * L * .42, L * .22), P(L * .72, s * L * .66, L * (.22 - c * .25)), P(L * (1.02 - c * .3), s * L * .74, L * (.02 - c * .75))], u => lerp(.0195, .0035, u) * (1 + .4 * Math.max(0, Math.sin(u * 10)))); });
    });
  };
  return g;
}

/** Legs for the view from under the bed. Grown: socks and a long cardigan. Small: footed pyjamas. */
export function legs({ grown = true } = {}) {
  const s = grown ? 1 : .56, cloth = grown ? 0x5c6f93 : 0xf2c14e, foot = grown ? 0xe8dccb : 0xf7d67c, g = new THREE.Group(), pair = [-1, 1].map(side => {
    const r = sculpt({ bones: { leg: [null, 0, 0, 0], foot: ['leg', 0, .07 * s, 0] }, detail: 80, blend: .02, material: paint(0xffffff, { vertex: true, rough: .95 }), clay: [
      { bone: 'foot', a: [0, .05 * s, -.02 * s], b: [0, .038 * s, .13 * s], r: .046 * s, r2: .04 * s, color: foot, squash: [1.05, .9, 1] }, { bone: 'leg', a: [0, .1 * s, -.02 * s], b: [0, .18 * s, -.02 * s], r: .042 * s, color: foot }, { bone: 'leg', a: [0, .2 * s, -.02 * s], b: [0, .95 * s, 0], r: (grown ? .075 : .1) * s, r2: .1 * s, color: cloth }] });
    r.position.x = side * .085 * s; g.add(r); return r;
  });
  /** d = distance walked. Feet plant and roll; they never slide. */
  g.walk = (d, moving = 1) => pair.forEach((r, i) => { const step = .46 * s, p = (d / step / 2 + i * .5) % 1, swing = p > .5, u = swing ? (p - .5) * 2 : p * 2; r.position.z = moving * (swing ? lerp(-.5, .5, u * u * (3 - 2 * u)) : lerp(.5, -.5, u)) * step; r.position.y = moving * (swing ? Math.sin(u * Math.PI) * .075 * s : 0); r.pose({ foot: [moving * (swing ? lerp(.55, -.3, u) : 0), 0, 0] }); });
  return g;
}
