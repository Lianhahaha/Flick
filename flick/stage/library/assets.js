// The shelf: hundreds of ready-made models, packed by scripts/pack_assets.py. A plan names one as the `kind` of a prop.
// Everything a film uses is fetched before its sets are built, so building stays as plain as it is for any other prop.
import { THREE, paint, random, TAU } from '../kit.js';
import { movable } from './model.js';
import { creature, unpack } from './creatures.js';

const HOME = '/stage/assets/', packs = {}, made = {}; let list = null;
const LINEAR = Uint16Array.from({ length: 256 }, (_, i) => { const c = i / 255; return Math.round(65535 * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)); });
const get = async file => { const r = await fetch(HOME + file); if (!r.ok) throw new Error(`the asset library has no ${file}`); return r; };

/** Everything these names need, ready to be built. Names that are not on the shelf are left for `prop` to complain about. */
export async function fetchAssets(names) {
  if (!names.length) return; list ||= (await (await get('index.json')).json()).assets;
  const wanted = new Set(names.filter(n => Object.hasOwn(list, n)).map(n => list[n].pack));
  await Promise.all([...wanted].map(async p => { packs[p] ||= await new Response((await get(p + '.bin.gz')).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }));
}
/** How far round its middle a prop needs the ground for itself. */
export const roomOf = o => { const a = isAsset(o.kind) && list[o.kind], s = a ? (o.height ?? a.tall) / a.size[1] : 0; return a ? Math.max(a.size[0], a.size[2]) * s * .5 : .6; };
export const isAsset = name => !!list && Object.hasOwn(list, name);

function geometries(name) {
  if (made[name]) return made[name]; const a = list[name], raw = packs[a.pack]; let at = a.at; const take = (Kind, n) => { const out = new Kind(raw, at, n); at += Math.ceil(out.byteLength / 4) * 4; return out; };
  return made[name] = a.parts.map(([part, points, corners, pivot = [0, 0, 0]]) => {
    const place = take(Int16Array, points * 3), normal = take(Int8Array, points * 3), rgb = take(Uint8Array, points * 4), index = take(points < 65536 ? Uint16Array : Uint32Array, corners), pos = new Float32Array(points * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = place[i] * a.unit - pivot[i % 3];
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3, true)); geo.setIndex(new THREE.BufferAttribute(index, 1)); geo.computeBoundingBox(); geo.computeBoundingSphere();
    return { part, geo, rgb, pivot };
  });
}

/** Another colour for whatever there is most of: a blue car turns red, and its tyres and windows stay as they are. */
function recoloured(all, color) {
  const count = new Map(), hsl = {}, c = new THREE.Color(), to = new THREE.Color(color).convertLinearToSRGB().getHSL({}), hues = new Array(24).fill(0);
  const of = (r, g, b) => c.setRGB(r / 255, g / 255, b / 255).getHSL(hsl); // the numbers as a screen shows them; only their relation matters here
  for (const { rgb, geo } of all) { // by how much of the surface has it, not by how many points: a door knob has more of those than a wall
    const p = geo.attributes.position.array, at = geo.index.array, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (let i = 0; i < at.length; i += 3) { const [a, b, d] = [at[i], at[i + 1], at[i + 2]]; A.fromArray(p, a * 3); B.fromArray(p, b * 3).sub(A); C.fromArray(p, d * 3).sub(A); const k = rgb[a * 4] << 16 | rgb[a * 4 + 1] << 8 | rgb[a * 4 + 2]; count.set(k, (count.get(k) || 0) + B.cross(C).length()); }
  }
  for (const [k, n] of count) { const q = of(k >> 16, k >> 8 & 255, k & 255); if (q.s > .12 && q.l > .1 && q.l < .93) hues[Math.floor(q.h * 24) % 24] += n; }
  const most = hues.some(x => x) ? (hues.indexOf(Math.max(...hues)) + .5) / 24 : null; let light = 0, n = 0; const mine = new Map();
  for (const [k, m] of count) { const q = of(k >> 16, k >> 8 & 255, k & 255), off = Math.abs(q.h - (most ?? 0)); if (most === null || q.s > .12 && Math.min(off, 1 - off) < .07) { mine.set(k, q.l); light += q.l * m; n += m; } }
  const turned = new Map(); for (const [k, l] of mine) { c.setHSL(to.h, to.s, Math.min(.96, Math.max(.03, to.l + (l - light / n) * .8))); turned.set(k, [c.r, c.g, c.b].map(x => Math.round(x * 255))); }
  return all.map(p => { const rgb = p.rgb.slice(); for (let i = 0; i < rgb.length; i += 4) { const q = turned.get(rgb[i] << 16 | rgb[i + 1] << 8 | rgb[i + 2]); if (q) rgb.set(q, i); } return { ...p, rgb }; });
}

/** One paint for the whole thing: every point has its own colour, and what shines in it shines by itself. */
function coat() {
  const m = paint(0xffffff, { vertex: true, rough: .72 });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * (1. - vColor.a) * 1.5;'); };
  return m;
}

/** Where many of them stand: strewn over an area, or in a row; never where the people play. */
function places(o, round) {
  const own = (o.turn ?? 0) * Math.PI / 180, local = (x, z) => ({ x: x * Math.cos(own) - z * Math.sin(own), z: x * Math.sin(own) + z * Math.cos(own) }); // `turn` is for each of them; the row and the area lie as the set does
  if (o.repeat) { const step = o.repeat.step ?? [2, 0]; return Array.from({ length: Math.min(200, o.repeat.count ?? 2) }, (_, i) => ({ ...local(step[0] * i, step.at(-1) * i), y: step.length > 2 ? step[1] * i : 0, turn: (o.repeat.turn ?? 0) * i * Math.PI / 180, size: 1 })); }
  const n = Math.min(400, o.count), [w, d] = Array.isArray(o.area) ? o.area : [o.area ?? 20, o.area ?? 20], R = random(o.seed ?? n * 7 + Math.round(w)), at = o.at || [0, 0], clear = o.clear ?? 3.5, taken = o.others || [], out = [];
  const gap = Math.sqrt(w * d / n) * .62;
  for (let i = 0; i < n * 14 && out.length < n; i++) { const x = (R() - .5) * w, z = (R() - .5) * d, X = at[0] + x, Z = at.at(-1) + z; if (Math.hypot(X, Z) < clear || taken.some(q => Math.hypot(q[0] - X, q[1] - Z) < q[2] + round) || out.some(p => Math.hypot(p.x - x, p.z - z) < gap * (i < n * 7 ? 1 : .5))) continue; out.push({ x, y: 0, z, turn: R() * TAU, size: .8 + R() * .45 }); }
  return out.map(p => ({ ...p, ...local(p.x, p.z) }));
}

/** asset(group, { kind, color?, height?, count?, area?, repeat? }) in real metres, with its named parts ready to move. */
export function asset(g, o) {
  const name = o.kind, a = list[name], scale = a.tall / a.size[1], coatOf = coat(), many = o.count > 1 || o.repeat, screen = rgb => { const out = new Uint16Array(rgb.length); for (let i = 0; i < rgb.length; i++) out[i] = i % 4 === 3 ? 65535 - rgb[i] * 257 : LINEAR[rgb[i]]; return new THREE.BufferAttribute(out, 4, true); };
  if (a.moves) {
    const kind = unpack(name, a, packs[a.pack]), [{ rgb }] = o.color ? recoloured([kind], o.color) : [kind], geo = kind.geo.clone(), spots = many ? places(o, Math.max(a.size[0], a.size[2]) * scale * .4).map(s => ({ ...s, size: (.9 + s.size * .1) * (o.height ? o.height / a.tall : 1) })) : null;
    geo.setAttribute('color', screen(rgb)); g.many = !!many; return creature(g, { ...kind, geo }, a, coatOf, o, spots);
  }
  let all = geometries(name); if (o.color) all = recoloured(all, o.color);
  const named = {}, spots = many ? places(o, Math.min(2.2, Math.max(a.size[0], a.size[2]) * scale * .36)) : null, M = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  for (const { part, geo, rgb, pivot } of all) {
    const own = geo.clone(); own.setAttribute('color', screen(rgb));
    if (many) {
      const q = new THREE.InstancedMesh(own.translate(...pivot), coatOf, spots.length); q.castShadow = q.receiveShadow = true; q.frustumCulled = false;
      spots.forEach((s, i) => q.setMatrixAt(i, M.compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromAxisAngle(up, s.turn), new THREE.Vector3().setScalar(s.size * scale * (o.height ? o.height / a.tall : 1)))));
      q.computeBoundingBox(); q.computeBoundingSphere(); g.add(q); continue;
    }
    const holder = new THREE.Group(), q = new THREE.Mesh(own, coatOf); q.scale.setScalar(scale); q.castShadow = q.receiveShadow = q.solid = true; holder.add(q); holder.position.set(...pivot.map(x => x * scale));
    holder.rest = { at: holder.position.clone(), turn: holder.rotation.clone() }; holder.own = own.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(scale).toArray().map(x => Math.max(.001, x));
    let as = part; for (let i = 2; named[as]; i++) as = `${part}_${i}`; named[as] = holder; g.add(holder);
  }
  if (many) { g.many = true; return g; } return movable(g, named);
}
