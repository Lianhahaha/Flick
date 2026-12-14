// Night Shift: one bedroom, four ages. The bed's long side faces +z; the wardrobe is at the right, the door at the left.
import { THREE, paint, texture, slab, put, random, shaft, dust, lerp, clamp, noise, TAU } from '/stage/kit.js';

export const BED = { x0: -1.25, x1: .85, back: -1.62, front: -.5, top: .66, gap: .35 };
export const DOOR = { x: -1.9, z: 1.0, w: .86, h: 2.05 };
const WOOD = 0xb57a4c, round = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

const boards = () => texture(1024, 1024, (c, w, h) => {
  const r = random(3), n = 9;
  for (let i = 0; i < n; i++) { const y = i * h / n; let x = -r() * 400; while (x < w) { const L = 420 + r() * 380, v = .82 + r() * .3; c.fillStyle = `rgb(${150 * v},${101 * v},${68 * v})`; c.fillRect(x, y, L, h / n); c.strokeStyle = 'rgba(70,38,22,.22)'; for (let k = 0; k < 9; k++) { const q = y + r() * h / n; c.lineWidth = .6 + r() * 1.6; c.beginPath(); c.moveTo(x, q); c.bezierCurveTo(x + L * .3, q + r() * 12 - 6, x + L * .6, q + r() * 12 - 6, x + L, q); c.stroke(); } c.fillStyle = 'rgba(32,16,12,.75)'; c.fillRect(x, y, 3, h / n); x += L; } c.fillRect(0, y, w, 4); }
});
const wallpaper = () => texture(512, 512, (c, w, h) => { c.fillStyle = '#7f90c6'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 4; i++) c.fillRect(i * 128, 0, 64, h); c.fillStyle = 'rgba(255,240,200,.5)'; for (const [x, y, r] of [[64, 70, 11], [320, 190, 11], [190, 330, 8], [450, 440, 9]]) star(c, x, y, r); }, [3, 2]);
function star(c, x, y, r) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * .45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fill(); }
const quilt = (colors, seed) => texture(1024, 1024, (c, w) => { const r = random(seed), n = 8, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { c.fillStyle = colors[Math.floor(r() * colors.length)]; c.fillRect(i * s, j * s, s, s); const kind = r(); c.fillStyle = 'rgba(255,250,235,.75)'; if (kind < .3) star(c, i * s + s / 2, j * s + s / 2, s * .28); else if (kind < .5) { c.globalAlpha = .4; for (let k = 0; k < 9; k++) { c.beginPath(); c.arc(i * s + (k % 3 + .5) * s / 3, j * s + (Math.floor(k / 3) + .5) * s / 3, s * .05, 0, TAU); c.fill(); } c.globalAlpha = 1; } c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; c.setLineDash([11, 8]); c.strokeRect(i * s + 9, j * s + 9, s - 18, s - 18); } });

/** Blanket over a sleeping body. Re-draped every frame so it breathes and can be pulled up. */
function blanket(map) {
  const A = 96, B = 72, g = new THREE.PlaneGeometry(1, 1, A, B), m = new THREE.Mesh(g, paint(0xffffff, { map, rough: .95, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  const p = g.attributes.position, uv = g.attributes.uv;
  m.drape = (t, { from = -.62, body = 1, length = 1, two = false, flat = 0 } = {}) => {
    const breath = Math.sin(t * 1.55) * .009 * (1 - flat);
    for (let j = 0, i = 0; j <= B; j++) for (let k = 0; k <= A; k++, i++) {
      const u = k / A, v = j / B, x = lerp(from, BED.x1 - .02, u), s = v * 1.36, topw = BED.front - BED.back - .04;        // s walks from the wall, across, then down the side
      const over = clamp((s - topw) / .07), z = BED.back + .04 + Math.min(s, topw) + Math.sin(over * Math.PI / 2) * .035, drop = Math.max(0, s - topw - .05);
      const across = (z + (two ? 1.28 : 1.06)) / .23, lump = Math.exp(-across * across) * (.155 + breath) * body, lump2 = two ? Math.exp(-(((z + .86) / .2) ** 2)) * .2 : 0;
      const along = clamp((u + .12) * 3) * lerp(1, .5, clamp((u * (1 / length)) ** 1.5)) * (1 - clamp((u - .84 * length) * 9)), feet = Math.exp(-(((u - .78 * length) / .05) ** 2)) * .05 * Math.exp(-across * across) * body;
      const fold = (Math.sin(x * 23 + z * 9) * Math.sin(z * 17 - x * 6) * .006 + Math.sin(x * 9 + 1.3) * Math.sin(x * 31 + z * 5) * .004) * (1 - flat * .6), hang = Math.sin(x * 19 + 2) * .016 * clamp(drop * 5) + Math.sin(x * 41) * .006 * clamp(drop * 5);
      const roll = Math.exp(-(((x - from) / .035) ** 2)) * .022;
      p.setXYZ(i, x, BED.top + .02 + (lump + lump2) * along + feet + fold + roll - drop - (1 - Math.cos(over * Math.PI / 2)) * .035, z + hang); uv.setXY(i, u * 1.1, v);
    }
    p.needsUpdate = uv.needsUpdate = true; g.computeVertexNormals();
  };
  m.drape(0); return m;
}

export function buildRoom(scene) {
  const R = { age: {} }, group = n => { const g = new THREE.Group(); scene.add(g); R.age[n] = g; return g; };
  const wall = paint(0xffffff, { map: wallpaper(), rough: .95 }), trim = paint(0xf1ead9, { rough: .6 }), wood = paint(WOOD, { rough: .55 }), deep = paint(0x8a5634, { rough: .6 });
  const floorMap = boards(); floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping; floorMap.repeat.set(1.6, 1.6);
  put(scene, new THREE.PlaneGeometry(4.4, 5), paint(0xffffff, { map: floorMap, rough: .5 }), [.3, 0, .8], [-Math.PI / 2, 0, 0]);

  // Back wall with a real hole for the window, so moonlight is shaped by it.
  const WIN = { x: -.25, y: 1.72, w: .92, h: 1.02 }, shape = new THREE.Shape([[-1.9, 0], [2.5, 0], [2.5, 2.9], [-1.9, 2.9]].map(p => new THREE.Vector2(...p))), hole = new THREE.Path([[WIN.x - WIN.w / 2, WIN.y - WIN.h / 2], [WIN.x - WIN.w / 2, WIN.y + WIN.h / 2], [WIN.x + WIN.w / 2, WIN.y + WIN.h / 2], [WIN.x + WIN.w / 2, WIN.y - WIN.h / 2]].map(p => new THREE.Vector2(...p)));
  shape.holes.push(hole); const back = new THREE.ExtrudeGeometry(shape, { depth: .12, bevelEnabled: false }); const uv = back.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4.4, uv.getY(i) / 2.9);
  put(scene, back, wall, [0, 0, -1.8]);
  const side = put(scene, new THREE.PlaneGeometry(5, 2.9), wall, [2.5, 1.45, .7], [0, -Math.PI / 2, 0]); side.castShadow = false;
  const L = new THREE.Shape([[-1.8, 0], [DOOR.z - DOOR.w / 2, 0], [DOOR.z - DOOR.w / 2, DOOR.h], [DOOR.z + DOOR.w / 2, DOOR.h], [DOOR.z + DOOR.w / 2, 0], [3.3, 0], [3.3, 2.9], [-1.8, 2.9]].map(([z, y]) => new THREE.Vector2(-z, y))), lg = new THREE.ShapeGeometry(L), luv = lg.attributes.uv; for (let i = 0; i < luv.count; i++) luv.setXY(i, luv.getX(i) / 4.4, luv.getY(i) / 2.9);
  wall.side = THREE.DoubleSide; put(scene, lg, wall, [DOOR.x, 0, 0], [0, Math.PI / 2, 0]);
  const front = put(scene, new THREE.PlaneGeometry(4.4, 2.9), wall.clone(), [.3, 1.45, 3.3], [0, Math.PI, 0]); front.material.side = THREE.FrontSide; front.castShadow = false;
  const roof = put(scene, new THREE.PlaneGeometry(4.4, 5.2), paint(0xaab4d8), [.3, 2.9, .75], [Math.PI / 2, 0, 0]); roof.castShadow = false;
  put(scene, slab(4.4, .13, .03, .01), trim, [.3, .065, -1.665]); put(scene, slab(.03, .13, 2.35, .01), trim, [-1.885, .065, -.6]);
  for (const s of [-1, 1]) put(scene, slab(.07, DOOR.h + .06, .09, .015), trim, [DOOR.x + .02, DOOR.h / 2, DOOR.z + s * (DOOR.w / 2 + .03)].map((v, i) => v), [0, 0, 0]);
  put(scene, slab(.07, .09, DOOR.w + .18, .015), trim, [DOOR.x + .02, DOOR.h + .04, DOOR.z]);

  // Window, sky, moon
  for (const [x, y, w, h] of [[0, WIN.h / 2 + .03, WIN.w + .16, .07], [0, -WIN.h / 2 - .03, WIN.w + .24, .07], [-WIN.w / 2 - .03, 0, .07, WIN.h + .1], [WIN.w / 2 + .03, 0, .07, WIN.h + .1]]) put(scene, slab(w, h, .1, .015), trim, [WIN.x + x, WIN.y + y, -1.66]);
  put(scene, slab(.028, WIN.h, .03, .008), trim, [WIN.x, WIN.y, -1.72]); put(scene, slab(WIN.w, .028, .03, .008), trim, [WIN.x, WIN.y + .06, -1.72]);
  const sky = new THREE.ShaderMaterial({ uniforms: { day: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `uniform float day; varying vec2 u; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
    void main(){ vec3 n = mix(vec3(.06, .12, .34), vec3(.015, .035, .13), u.y); vec2 q = u * vec2(60., 60.), c = floor(q); float s = h(c); n += step(.93, s) * smoothstep(.22, .0, length(fract(q) - .5)) * (1. + 3. * h(c + 7.));
      float m = length((u - vec2(.565, .62)) * vec2(1., 1.)); n += vec3(1., .95, .82) * 3.2 * smoothstep(.036, .034, m) + vec3(.35, .45, .8) * .5 * exp(-m * 16.); vec3 d = mix(vec3(1.5, 1.15, .85), vec3(.55, .85, 1.5), u.y) * 1.3; gl_FragColor = vec4(mix(n, d, day), 1.); }` });
  const out = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), sky); out.position.set(-.25, 1.9, -4); scene.add(out); R.sky = v => { sky.uniforms.day.value = v; };
  const cloth = paint(0xf4ead2, { rough: 1, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(.36, 1.42, 40, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), pinch = 1 - .45 * Math.exp(-(((y + .12) / .3) ** 2)); p.setXYZ(i, p.getX(i) * pinch + s * (1 - pinch) * .12, y, Math.sin(p.getX(i) * 62) * .024 * pinch); } g.computeVertexNormals(); put(scene, g, cloth, [WIN.x + s * .6, 1.68, -1.6]); }
  const rod = put(scene, new THREE.CylinderGeometry(.013, .013, 1.7, 14), deep, [WIN.x, 2.39, -1.6], [0, 0, Math.PI / 2]); rod.castShadow = false;

  // Bed
  const bed = new THREE.Group(); scene.add(bed); R.bed = bed;
  const w = BED.x1 - BED.x0, cx = (BED.x0 + BED.x1) / 2, cz = (BED.back + BED.front) / 2, d = BED.front - BED.back;
  put(bed, slab(w, .13, .05, .018), wood, [cx, BED.gap + .065, BED.front + .015]); put(bed, slab(w, .13, .05, .018), wood, [cx, BED.gap + .065, BED.back + .02]); put(bed, slab(w, .04, d, .01), deep, [cx, BED.gap + .05, cz]);
  put(bed, slab(.07, 1.14, d + .1, .03), wood, [BED.x0 - .02, .6, cz]); put(bed, slab(.07, .78, d + .1, .03), wood, [BED.x1 + .03, .42, cz]);
  for (const x of [BED.x0, BED.x1 + .02]) for (const z of [BED.back + .04, BED.front - .02]) put(bed, new THREE.CylinderGeometry(.034, .026, BED.gap, 18), wood, [x, BED.gap / 2, z]);
  for (const x of [BED.x0 - .02, BED.x1 + .03]) for (const z of [BED.back - .02, BED.front + .03]) put(bed, new THREE.SphereGeometry(.052, 24, 18), wood, [x, x < 0 ? 1.2 : .84, z]);
  const mattress = put(bed, slab(w - .04, .21, d - .02, .06, 5), paint(0xf5efe2, { rough: .95 }), [cx, BED.top - .105, cz]);
  const pillowShape = slab(.36, .15, .66, .075, 8), pp = pillowShape.attributes.position; for (let i = 0; i < pp.count; i++) { const e = Math.max(Math.abs(pp.getX(i)) / .18, Math.abs(pp.getZ(i)) / .33); pp.setY(i, pp.getY(i) * lerp(1.12, .42, clamp((e - .25) / .75) ** 2)); } pillowShape.computeVertexNormals();
  R.pillow = put(bed, pillowShape, paint(0xfffaf0, { rough: 1 }), [BED.x0 + .27, BED.top + .05, -.98], [0, .06, .10]);
  // Under the bed it is darker than physics allows.
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x04040a, side: THREE.DoubleSide }); for (const [a, b, x, y, z, ry] of [[w, BED.gap, cx, BED.gap / 2, BED.back + .02, 0], [d, BED.gap, BED.x0 + .02, BED.gap / 2, cz, Math.PI / 2], [d, BED.gap, BED.x1 - .01, BED.gap / 2, cz, Math.PI / 2]]) { const v = new THREE.Mesh(new THREE.PlaneGeometry(a, b), voidMat); v.position.set(x, y, z); v.rotation.y = ry; bed.add(v); }
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: texture(8, 256, (c, a, b) => { const g = c.createLinearGradient(0, 0, 0, b); g.addColorStop(0, 'rgba(3,3,9,.98)'); g.addColorStop(.6, 'rgba(3,3,9,.93)'); g.addColorStop(1, 'rgba(3,3,9,0)'); c.fillStyle = g; c.fillRect(0, 0, a, b); }) })); shade.rotation.x = -Math.PI / 2; shade.position.set(cx, .004, cz); bed.add(shade); R.shade = shade;
  R.dip = v => { mattress.scale.y = 1 - v * .12; };
  R.blanketChild = blanket(quilt(['#e8836b', '#f2c166', '#6fa8a0', '#f0dcc0', '#8e7cc3'], 5)); scene.add(R.blanketChild); R.blanketTeen = blanket(quilt(['#3f4a78', '#5a5f9c', '#7a6aa8', '#34406b'], 8)); scene.add(R.blanketTeen); R.blanketTheo = blanket(quilt(['#f2b35e', '#5fa8c9', '#f6e3b8', '#e8735a', '#7cc08d'], 12)); scene.add(R.blanketTheo);

  // Wardrobe: hollow, with one door that swings
  const K = { x: 1.72, z: -1.3, w: 1.0, h: 2.15, d: .66 }, box = new THREE.Group(); box.position.set(K.x, 0, K.z); scene.add(box); R.wardrobe = box; const paintW = paint(0x8fb0b5, { rough: .6 }), dark = paint(0x0a0a12, { rough: 1 });
  put(box, slab(.05, K.h, K.d, .012), paintW, [-K.w / 2, K.h / 2, 0]); put(box, slab(.05, K.h, K.d, .012), paintW, [K.w / 2, K.h / 2, 0]); put(box, slab(K.w + .12, .07, K.d + .08, .02), paintW, [0, K.h, 0]); put(box, slab(K.w, .1, K.d, .01), paintW, [0, .05, 0]); put(box, new THREE.PlaneGeometry(K.w, K.h), dark, [0, K.h / 2, -K.d / 2 + .02]);
  for (const s of [-1, 1]) put(box, new THREE.PlaneGeometry(K.d, K.h), dark, [s * (K.w / 2 - .028), K.h / 2, 0], [0, -s * Math.PI / 2, 0]);
  const leaf = s => { const h = new THREE.Group(); h.position.set(s * (K.w / 2 - .01), K.h / 2 + .03, K.d / 2 + .02); box.add(h); put(h, slab(K.w / 2 - .015, K.h - .14, .035, .01), paintW, [-s * K.w / 4, 0, 0]); for (const y of [.5, -.45]) put(h, slab(K.w / 2 - .14, .78, .02, .008), paint(0xa4c2c5, { rough: .6 }), [-s * K.w / 4, y, .014]); put(h, new THREE.SphereGeometry(.026, 20, 14), paint(0xe0b050, { rough: .25, metal: .7 }), [-s * (K.w / 2 - .06), 0, .045]); return h; };
  const doorL = leaf(-1); leaf(1); R.wardrobeDoor = a => { doorL.rotation.y = -a; };

  // Room door
  const hinge = new THREE.Group(); hinge.position.set(DOOR.x, 0, DOOR.z - DOOR.w / 2); scene.add(hinge); put(hinge, slab(.045, DOOR.h - .02, DOOR.w - .01, .012), trim, [0, DOOR.h / 2, DOOR.w / 2]); put(hinge, new THREE.SphereGeometry(.03, 20, 14), paint(0xe0b050, { rough: .25, metal: .7 }), [.05, .98, DOOR.w - .08]); R.door = a => { hinge.rotation.y = -a; };
  const hall = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.35, .72) })); hall.position.set(DOOR.x - .9, 1.3, DOOR.z); hall.rotation.y = Math.PI / 2; scene.add(hall); R.hall = v => { hall.material.color.setRGB(2.1 * v, 1.35 * v, .72 * v); };

  // Things that say how old she is
  const rug = (g, a, b, x = .1, z = .75) => { const m = put(g, new THREE.CylinderGeometry(.82, .82, .018, 64), paint(0xffffff, { rough: 1, map: texture(512, 512, (c, w) => { c.translate(w / 2, w / 2); for (let i = 7; i > 0; i--) { c.fillStyle = i % 2 ? a : b; c.beginPath(); c.arc(0, 0, w / 2 * i / 7, 0, TAU); c.fill(); } }) }), [x, .009, z]); m.castShadow = false; };
  const picture = (g, x, y, w, h, draw, turn = 0, glow = 0) => put(g, new THREE.PlaneGeometry(w, h), paint(0xffffff, { map: texture(256, Math.round(256 * h / w), draw), rough: .9 }), [x, y, -1.672], [0, 0, turn]);
  const child = group('child'), teen = group('teen'), home = group('home'), theo = group('theo'), kid = g => {
    for (const [i, c] of [[0, 0xe8735a], [1, 0x5fa8c9], [2, 0xf2c14e]]) put(g, slab(.13, .13, .13, .018), paint(c, { rough: .5 }), [[-.95, -.8, -.885][i], [.065, .065, .195][i], [.35, .42, .39][i]], [0, [.3, -.2, .6][i], 0]);
    const ball = put(g, new THREE.SphereGeometry(.13, 40, 28), paint(0xffffff, { rough: .35, map: texture(256, 128, (c, w, h) => { ['#e8735a', '#fff6e0', '#5fa8c9', '#fff6e0', '#f2c14e', '#fff6e0'].forEach((q, i) => { c.fillStyle = q; c.fillRect(i * w / 6, 0, w / 6 + 1, h); }); }) }), [1.0, .13, .35], [.5, .3, .6]); ball.castShadow = true;
  };
  kid(child); rug(child, '#e6b9a0', '#f4e3cf');
  picture(child, .62, 1.62, .34, .27, (c, w, h) => { c.fillStyle = '#fffdf2'; c.fillRect(0, 0, w, h); c.fillStyle = '#4b45a5'; c.beginPath(); c.arc(90, 115, 58, 0, TAU); c.fill(); c.fillStyle = '#ffd54a'; c.beginPath(); c.arc(70, 100, 16, 0, TAU); c.arc(112, 100, 16, 0, TAU); c.fill(); c.strokeStyle = '#d9483b'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.arc(192, 92, 18, 0, TAU); c.moveTo(192, 110); c.lineTo(192, 158); c.lineTo(174, 188); c.moveTo(192, 158); c.lineTo(210, 188); c.moveTo(140, 140); c.lineTo(192, 126); c.lineTo(222, 136); c.stroke(); }, .06);
  picture(child, .98, 1.86, .24, .28, (c, w, h) => { c.fillStyle = '#fff8e6'; c.fillRect(0, 0, w, h); c.fillStyle = '#f5b730'; c.beginPath(); c.arc(60, 66, 34, 0, TAU); c.fill(); c.fillStyle = '#6cab6d'; c.fillRect(0, 226, w, 80); c.fillStyle = '#e26b5a'; c.fillRect(92, 150, 100, 84); c.beginPath(); c.moveTo(78, 152); c.lineTo(142, 92); c.lineTo(206, 152); c.fill(); }, -.08);
  // The drawing above is the clue: four-year-old Maya drew him, holding her hand.
  picture(home, .62, 1.62, .34, .27, (c, w, h) => { c.fillStyle = '#93a2cf'; c.fillRect(0, 0, w, h); }, .06);
  rug(teen, '#56598e', '#6d70a6');
  picture(teen, .66, 1.66, .36, .5, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2b1c4d'); g.addColorStop(1, '#e2607a'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd98a'; c.beginPath(); c.arc(w / 2, h * .62, 62, 0, TAU); c.fill(); c.fillStyle = '#1b1235'; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 16) c.lineTo(x, h * .7 - Math.abs(Math.sin(x * .031)) * 60); c.lineTo(w, h); c.fill(); }, .02);
  picture(teen, 1.03, 1.78, .26, .34, (c, w, h) => { c.fillStyle = '#f2e6cf'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a2a3a'; c.beginPath(); c.arc(w / 2, h * .42, 74, 0, TAU); c.fill(); c.fillStyle = '#e8735a'; c.beginPath(); c.arc(w / 2, h * .42, 24, 0, TAU); c.fill(); c.fillStyle = '#2a2a3a'; c.fillRect(44, h * .82, w - 88, 14); }, -.04);
  for (let i = 0; i < 4; i++) put(teen, slab(.2, .035, .27, .006), paint([0x9c4a4a, 0x43648c, 0xd9a441, 0x5b7f62][i]), [-1.0, .02 + i * .037, .28], [0, .2 + i * .23, 0]);
  const bulbs = []; { const pts = Array.from({ length: 19 }, (_, i) => { const u = i / 18; return new THREE.Vector3(lerp(-1.2, 1.1, u), 2.48 - Math.abs(Math.sin(u * Math.PI * 3)) * .17, -1.62); }); teen.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, .004, 6), paint(0x22223a))); for (const p of pts) { const b = new THREE.Mesh(new THREE.SphereGeometry(.018, 14, 10), new THREE.MeshBasicMaterial()); b.position.copy(p).y -= .02; teen.add(b); bulbs.push(b); } }
  const fairy = new THREE.PointLight(0xffb469, 0, 4, 1.6); fairy.position.set(0, 2.1, -1.25); teen.add(fairy); R.fairy = (v, t = 0) => { fairy.intensity = v * 3.2; bulbs.forEach((b, i) => { const k = v * (2.4 + .7 * noise(t * 1.4, i)); b.material.color.setRGB(k * 1.5, k * .82, k * .34); }); };
  const boxes = group('boxes'), card = paint(0xc69a68, { rough: .95 }), tape = paint(0xe8d3a8, { rough: .5 }); for (const [x, y, z, s, a] of [[.75, .17, .35, .34, .2], [1.12, .2, .05, .4, -.25], [.8, .47, .3, .26, .5]]) { const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = a; boxes.add(b); put(b, slab(s * 1.15, s, s, .008), card); put(b, slab(s * 1.16, .004, .06, .001), tape, [0, s / 2, 0]); put(b, slab(s * 1.155, s * .4, .06, .001), tape, [0, s * .31, 0]); }
  kid(theo); rug(theo, '#8fc4c0', '#f4ead2'); picture(theo, .64, 1.62, .32, .28, (c, w, h) => { c.fillStyle = '#fffdf2'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8735a'; c.beginPath(); c.moveTo(128, 20); c.quadraticCurveTo(176, 80, 160, 160); c.lineTo(96, 160); c.quadraticCurveTo(80, 80, 128, 20); c.fill(); c.fillStyle = '#5fa8c9'; c.beginPath(); c.arc(128, 92, 18, 0, TAU); c.fill(); c.fillStyle = '#f5b730'; c.beginPath(); c.moveTo(104, 164); c.lineTo(128, 215); c.lineTo(152, 164); c.fill(); }, .05);

  // Light
  const moon = new THREE.DirectionalLight(0x9dbcff, 3); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: .5, far: 12 }); moon.shadow.bias = -.0006; moon.shadow.normalBias = .02; moon.shadow.radius = 5; scene.add(moon, moon.target);
  const fill = new THREE.HemisphereLight(0x8fa6f0, 0x33284e, .8); scene.add(fill);
  const lamp = new THREE.PointLight(0xff9d52, 2, 6, 1.7); lamp.position.set(1.02, .42, -.28); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.004; lamp.shadow.radius = 6; scene.add(lamp);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.062, 30, 20), new THREE.MeshBasicMaterial()); bulb.scale.y = 1.15; bulb.position.set(1.08, .10, -.22); const base = put(scene, new THREE.CylinderGeometry(.05, .064, .045, 30), trim, [1.08, .0225, -.22]); scene.add(bulb);
  const glow = new THREE.SpotLight(0xffb066, 0, 9, .62, .55, 1.2); glow.position.set(DOOR.x - 1.5, 1.75, DOOR.z + .25); glow.target.position.set(.4, .1, DOOR.z - 1.0); glow.castShadow = true; glow.shadow.mapSize.set(2048, 2048); glow.shadow.bias = -.0008; glow.shadow.radius = 5; scene.add(glow, glow.target);
  const key = new THREE.SpotLight(0xbfd0ff, 0, 9, .5, .9, 1.1); key.position.set(-.6, 2.4, 2.6); scene.add(key, key.target);
  const beam = shaft([-.25, 1.95, -1.75], [.25, .0, .6], .42, .8, 0x8fb2ff, .1); scene.add(beam); const motes = dust(150, [0, 1.15, -.2, 2.6, 2.1, 2.2], { size: .011, color: 0xbcd0ff }); scene.add(motes);
  /** The whole lighting plan for a moment. Every value is optional. */
  R.light = ({ t = 0, moonlight = 2.6, from = [-.75, 3.6, -5.2], to = [.1, 0, -.1], color = 0x9dbcff, ambient = .75, sky: top = 0x8fa6f0, ground = 0x33284e, night = 1, hall = 0, air = .09, keyLight = 0, keyFrom = [-.6, 2.4, 2.6], keyTo = [0, .8, -.9], keyColor = 0xbfd0ff }) => {
    moon.intensity = moonlight; moon.color.set(color); moon.position.set(...from); moon.target.position.set(...to); fill.intensity = ambient; fill.color.set(top); fill.groundColor.set(ground);
    const f = night * (1 + .04 * noise(t * 5, 2)); lamp.intensity = 1.5 * f; bulb.material.color.setRGB(.06 + 5 * f, .05 + 2.6 * f, .04 + 1.0 * f); bulb.visible = base.visible = night > 0; glow.intensity = 46 * hall; R.hall(hall); beam.level(air); beam.material.uniforms.color.value.set(color);
    motes.drift(t); motes.material.opacity = Math.min(.8, air * 4.2); key.intensity = keyLight * 12; key.position.set(...keyFrom); key.target.position.set(...keyTo); key.color.set(keyColor);
  };
  /** Dress the set: child | teen | boxes | home | theo */
  R.dress = age => { for (const n in R.age) R.age[n].visible = n === age || (n === 'teen' && age === 'boxes-teen'); R.blanketChild.visible = age === 'child'; R.blanketTeen.visible = age === 'teen'; R.blanketTheo.visible = age === 'theo'; R.pillow.visible = age !== 'boxes' && age !== 'home'; };
  return R;
}
