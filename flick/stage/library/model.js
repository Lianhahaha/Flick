// Anything a story needs and no library has: a giant lever, a clock tower, a machine that eats houses.
// The plan lists its parts; the parts that have names can be moved, turned and hidden by the cues of a shot.
import { THREE, paint, texture, slab, TAU, lerp } from '../kit.js';
import { surface, unitOf, metres } from './land.js';

const RAD = Math.PI / 180, three = (x, d = 0) => Array.isArray(x) ? x : x === undefined ? [d, d, d] : [x, x, x];
const outline = (pts, depth, holes = []) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); s.holes.push(...holes); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -depth / 2); };
/** Every shape fills the box of its size, standing on its own middle. */
const SHAPE = {
  box: ([w, h, d]) => slab(w, h, d, Math.min(w, h, d) * .06, 2), cylinder: ([w, h, d]) => new THREE.CylinderGeometry(.5, .5, 1, 40).scale(w, h, d), cone: ([w, h, d]) => new THREE.ConeGeometry(.5, 1, 40).scale(w, h, d), pyramid: ([w, h, d]) => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed().scale(w, h, d), ball: ([w, h, d]) => new THREE.SphereGeometry(.5, 40, 26).scale(w, h, d), dome: ([w, h, d]) => new THREE.SphereGeometry(.5, 40, 16, 0, TAU, 0, Math.PI / 2).translate(0, -.25, 0).scale(w, h * 2, d),
  ring: ([w, h, d]) => new THREE.TorusGeometry(.5 - d / w / 2, d / w / 2, 14, 56).scale(w, h, w), arch: ([w, h, d]) => { const hole = new THREE.Path(); hole.moveTo(-w * .32, -h / 2); hole.lineTo(-w * .32, h * .06); hole.absarc(0, h * .06, w * .32, Math.PI, 0, true); hole.lineTo(w * .32, -h / 2); return outline([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, [hole]); },
  wedge: ([w, h, d]) => outline([[-d / 2, -h / 2], [d / 2, -h / 2], [-d / 2, h / 2]], w).rotateY(-Math.PI / 2), roof: ([w, h, d]) => outline([[-w / 2, -h / 2], [w / 2, -h / 2], [0, h / 2]], d), stairs: ([w, h, d]) => { const n = Math.max(3, Math.round(h / .3)), p = [[d / 2, -h / 2]]; for (let i = 0; i < n; i++) p.push([d / 2 - i * d / n, -h / 2 + (i + 1) * h / n], [d / 2 - (i + 1) * d / n, -h / 2 + (i + 1) * h / n]); p.push([-d / 2, -h / 2]); return outline(p, w).rotateY(-Math.PI / 2); },
  gear: ([w, h, d]) => { const n = Math.max(8, Math.min(24, Math.round(w * 6))), p = []; for (let i = 0; i < n; i++) for (const [a, q] of [[-.30, .41], [-.18, .5], [.18, .5], [.30, .41]]) p.push([Math.cos((i + a) / n * TAU) * q, Math.sin((i + a) / n * TAU) * q]); const hole = new THREE.Path(); hole.absarc(0, 0, .12, 0, TAU, true); return outline(p, 1, [hole]).scale(w, h, d); },
  star: ([w, h, d]) => outline(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU + Math.PI / 2, q = i % 2 ? .22 : .52; return [Math.cos(a) * q, Math.sin(a) * q]; }), 1).scale(w, h, d), panel: ([w, h]) => new THREE.PlaneGeometry(w, h),
  hollow: ([w, h, d]) => new THREE.CylinderGeometry(.5, .5, 1, 44, 1, true).scale(w, h, d),
};
const MADE = { plain: { rough: .7 }, shiny: { rough: .22 }, metal: { rough: .34, metal: .75 }, gold: { rough: .25, metal: .85, color: 0xffc93c }, glass: { rough: .08, opacity: .38 }, glow: { glow: 1.6 }, cloth: { rough: 1 } }, LAID = ['wood', 'brick', 'stone', 'tiles', 'cobble', 'shingle', 'soft', 'panel', 'plaster', 'water'];
export const SHAPES = [...Object.keys(SHAPE), 'ladder', 'lattice', 'rope', 'group'], MATERIALS = [...Object.keys(MADE), ...LAID];

/** A small lamp glows; a wall that glows as much would only be white. A window is clear; a wall of glass as clear would be gone. */
function dress(p) {
  const kind = p.material ?? 'plain', color = p.color ?? MADE[kind]?.color ?? (kind === 'water' ? 0x3a9ee0 : 0xc9ccd4), vast = three(p.size, 1).filter(x => x > 6).length > 1; if (!MATERIALS.includes(kind)) throw new Error(`unknown material "${kind}"; there are: ${MATERIALS.join(', ')}`);
  const m = LAID.includes(kind) ? paint(color, { rough: kind === 'water' ? .3 : .9, map: surface(kind) }) : paint(color, { ...MADE[kind], ...(kind === 'glow' ? { emissive: color, glow: Math.max(...three(p.size, 1)) > 5 ? .42 : 1.6 } : kind === 'glass' && vast ? { opacity: .8 } : {}) });
  if (['panel', 'hollow'].includes(p.shape)) m.side = THREE.DoubleSide; return m;
}
/** Words painted on the front of a part, as large as they fit. */
function writing(p, [w, h, d]) {
  const W = 1024, H = Math.max(64, Math.min(1024, Math.round(W * h / w))), map = texture(W, H, x => { const rows = String(p.text).split('|'); let s = H / rows.length * .72; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#' + new THREE.Color(p.ink ?? 0x2a211c).getHexString(); do x.font = `800 ${s}px "Baloo 2", sans-serif`; while (rows.some(q => x.measureText(q).width > W * .9) && --s > 12); rows.forEach((q, i) => x.fillText(q, W / 2, H * (i + .5) / rows.length + s * .06)); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * .98, h * .98), paint(0xffffff, { map, rough: .8, ...(p.material === 'glow' ? { emissive: 0xffffff, glow: .0 } : {}) })); m.material.transparent = true; m.material.depthWrite = false; m.position.z = d / 2 + .006 + Math.max(w, h) * .001; return m;
}
/** A lit window or an open doorway in a wall: warm in the middle and deeper at the edges, a curtain on each side, and a frame with bars. Nothing for other lamps. */
const hue = {}, panes = new Map();
function litWindow(p, [w, h, d]) {
  if (p.material !== 'glow' || p.text || (p.shape ?? 'box') !== 'box' || d > .13 || Math.min(w, h) < .35 || Math.max(w, h) > 3.2) return null;
  const c = new THREE.Color(p.color ?? 0xc9ccd4); c.getHSL(hue); if (hue.h < .06 || hue.h > .17 || hue.s < .4) return null;
  const door = h > w * 1.6, key = c.getHexString() + door, css = (l, s = 1, by = 0) => '#' + new THREE.Color().setHSL(hue.h + by, Math.min(1, hue.s * s), l).getHexString();
  if (!panes.has(key)) panes.set(key, texture(256, 256, (x, W, H) => {
    const g = x.createRadialGradient(W * .5, H * .42, W * .05, W * .5, H * .5, W * .72); g.addColorStop(0, css(.70)); g.addColorStop(.45, css(.52)); g.addColorStop(1, css(.27, 1, -.045)); x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (door) { const f = x.createLinearGradient(0, H * .72, 0, H); f.addColorStop(0, 'rgba(70,24,4,0)'); f.addColorStop(1, 'rgba(70,24,4,.55)'); x.fillStyle = f; x.fillRect(0, H * .72, W, H * .28); }
    else for (const s of [0, 1]) for (let i = 0; i < 4; i++) { const at = s ? W - (i + 1) * W * .055 : i * W * .055; x.fillStyle = `rgba(120,44,10,${.42 - i * .07 + (i % 2) * .08})`; x.fillRect(at, 0, W * .055 + 1, H); }
  }));
  const map = panes.get(key), m = paint(0x1a1008, { rough: .35, emissive: 0xffffff, glow: door ? 1.15 : 1.5 }); m.emissiveMap = map; m.needsUpdate = true;
  const frame = []; if (!door) { const b = Math.min(w, h) * .065, z = d / 2 + .012; for (const s of [-1, 1]) frame.push([[b, h + b * 2, .06], [s * (w + b) / 2, 0, z]], [[w, b, .06], [0, s * (h + b) / 2, z]]); frame.push([[b * .7, h, .04], [0, 0, z]], [[w, b * .7, .04], [0, h * .08, z]], [[w + b * 4, b * 1.1, .16], [0, -(h + b * 2.6) / 2, z + .04]]); }
  return { m, frame };
}
let wood; const FRAME = () => wood ||= paint(0xf3ead8, { rough: .6 });
function piece(p) {
  const size = three(p.size, 1), g = new THREE.Group(), add = (geo, m, at = [0, 0, 0]) => { const q = new THREE.Mesh(LAID.includes(p.material) ? metres(geo, unitOf(p.material)) : geo, m); q.position.set(...at); q.castShadow = p.material !== 'glow' && p.material !== 'glass'; q.receiveShadow = true; q.solid = !['panel', 'hollow', 'glass'].includes(p.shape) && p.material !== 'glass'; g.add(q); return q; };
  if (p.shape === 'group') return g; const pane = litWindow(p, size), m = pane?.m ?? dress(p), [w, h, d] = size;
  if (p.shape === 'rope') { // from a point to a point, or from a ring of points on the ground to one: `fan`
    const r = (typeof p.size === 'number' ? p.size : .08) / 2, to = new THREE.Vector3(...three(p.to)), n = Math.min(400, p.fan?.count ?? 1), start = new THREE.Vector3(...three(p.from)), up = new THREE.Vector3(0, 1, 0), all = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r, 1, 6), m, n * 8), M = new THREE.Matrix4(); all.castShadow = true; all.raycast = () => {}; all.frustumCulled = false;
    for (let i = 0; i < n; i++) { const a = i / n * TAU, R = (p.fan?.radius ?? 0) * (.6 + .4 * ((i * 7919 % 13) / 12)), A = start.clone().add(new THREE.Vector3(Math.sin(a) * R, 0, Math.cos(a) * R)), away = new THREE.Vector3().subVectors(A, to).setY(0).normalize().multiplyScalar(p.fan?.top ?? 0), Z = to.clone().add(away), at = u => A.clone().lerp(Z, u).setY(lerp(A.y, Z.y, u) - (p.sag ?? 0) * 4 * u * (1 - u));
      for (let k = 0; k < 8; k++) { const q = at(k / 8), e = at((k + 1) / 8), way = e.clone().sub(q), len = way.length(); M.compose(q.add(e).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(up, way.normalize()), new THREE.Vector3(1, len, 1)); all.setMatrixAt(i * 8 + k, M); } }
    g.add(all); return g;
  }
  if (p.shape === 'ladder') { for (const s of [-1, 1]) add(slab(w * .12, h, d, .01, 2), m, [s * w * .44, 0, 0]); for (let y = .15; y < h; y += .34) add(slab(w * .8, .06, d * .7, .01, 2), m, [0, y - h / 2, 0]); }
  else if (p.shape === 'lattice') { const q = Math.min(w, d) * .10; for (const x of [-1, 1]) for (const z of [-1, 1]) add(slab(q, h, q, .01, 2), m, [x * (w - q) / 2, 0, z * (d - q) / 2]); const n = Math.max(1, Math.round(h / w)); for (let i = 0; i < n; i++) for (const z of [-1, 1]) for (const s of [-1, 1]) { const b = add(slab(q * .7, Math.hypot(w, h / n), q * .7, .01, 2), m, [0, (i + .5) * h / n - h / 2, z * (d - q) / 2]); b.rotation.z = s * Math.atan2(w, h / n); } }
  else { const make = SHAPE[p.shape ?? 'box']; if (!make) throw new Error(`unknown shape "${p.shape}"; there are: ${SHAPES.join(', ')}`); add(make(size), m); if (pane) { const glass = new THREE.PlaneGeometry(w * .99, h * .99); add(glass, m, [0, 0, d / 2 + .004]); add(glass, m, [0, 0, -d / 2 - .004]).rotation.y = Math.PI; } if (pane) for (const [s, at] of pane.frame) add(slab(...s, .008, 2), FRAME(), at).castShadow = true; }
  if (p.text) g.add(writing(p, size)); return g;
}

/** model(group, [{ shape, size, at, turn, color, material, text, name, on, repeat, circle, spin, swing }]) */
export function model(g, parts) {
  const named = g.parts = {}, moving = [];
  for (const p of parts) {
    const holder = new THREE.Group(), home = three(p.at), turn = Array.isArray(p.turn) ? p.turn : [0, p.turn ?? 0, 0], n = p.circle?.count ?? p.repeat?.count ?? 1;
    if (p.on && !named[p.on]) throw new Error(`a part is on "${p.on}", which has to come before it and have that name`);
    // `pivot`: where it turns, seen from its own middle; a lever turns at its foot.
    const pivot = three(p.pivot); holder.position.set(...home.map((x, i) => x + pivot[i])); holder.rotation.set(...turn.map(x => x * RAD));
    for (let i = 0; i < Math.min(n, 200); i++) { const q = piece(p); q.position.set(...pivot.map(x => -x)); if (p.circle) { const a = i / n * TAU, R = p.circle.radius; q.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); if (p.circle.up) q.position.set(Math.sin(a) * R, Math.cos(a) * R, 0); q.rotation[p.circle.up ? 'z' : 'y'] = p.circle.up ? -a : a; } else if (p.repeat) { const s = three(p.repeat.step); q.position.x += s[0] * i; q.position.y += s[1] * i; q.position.z += s[2] * i; q.rotation.y += (p.repeat.turn ?? 0) * RAD * i; } holder.add(q); }
    (p.on ? named[p.on] : g).add(holder); holder.own = three(p.size, 1); holder.rest = { at: holder.position.clone(), turn: holder.rotation.clone() }; if (p.name) named[p.name] = holder; if (p.spin || p.swing) moving.push([holder, three(p.spin), p.swing]);
  }
  return movable(g, named, moving);
}
/** Gives a group with named parts its `pose(t, cues)`. Each part is a holder that knows how it rests and how large it is. */
export function movable(g, named, moving = []) {
  g.parts = named;
  /** cues: [{ u: 0..1 how far, part: { name: { move, turn, size, show } } }], told in order; each starts where the last one got to. */
  g.pose = (t, cues) => {
    const now = {}; for (const c of cues) for (const [name, to] of Object.entries(c.parts || {})) { if (!named[name]) throw new Error(`no part called "${name}"; there are: ${Object.keys(named).join(', ')}`); const s = now[name] ||= { move: [0, 0, 0], turn: [0, 0, 0], size: [1, 1, 1], show: true }; for (const k of ['move', 'turn']) if (to[k]) s[k] = s[k].map((x, i) => lerp(x, (k === 'turn' && !Array.isArray(to[k]) ? [0, to[k], 0] : three(to[k]))[i], c.u)); if (to.size !== undefined) { const goal = Array.isArray(to.size) ? to.size.map((x, i) => x / named[name].own[i]) : three(to.size); s.size = s.size.map((x, i) => lerp(x, goal[i], c.u)); } /* one number: times as big; three: metres */ if (to.show !== undefined) s.show = to.show; }
    for (const [name, h] of Object.entries(named)) { const s = now[name]; h.position.copy(h.rest.at); h.rotation.copy(h.rest.turn); if (s) h.scale.set(...s.size.map(x => Math.max(.001, x))); else h.scale.setScalar(1); h.visible = s ? s.show : true; if (s) { h.position.x += s.move[0]; h.position.y += s.move[1]; h.position.z += s.move[2]; h.rotation.x += s.turn[0] * RAD; h.rotation.y += s.turn[1] * RAD; h.rotation.z += s.turn[2] * RAD; } }
    for (const [h, spin, swing] of moving) { if (!Object.values(named).includes(h)) h.rotation.copy(h.rest.turn); h.rotation.x += spin[0] * RAD * t; h.rotation.y += spin[1] * RAD * t; h.rotation.z += spin[2] * RAD * t; if (swing) h.rotation[swing.axis ?? 'z'] += Math.sin(t * TAU / (swing.every ?? 2)) * (swing.by ?? 20) * RAD; }
  };
  g.pose(0, []); return g;
}
