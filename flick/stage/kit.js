// Scene kit: time, easing, materials, sculpted characters, rooms and cameras.
// Everything here is a pure function of time and a seed, so any frame can be
// rendered alone and always looks the same.
import * as THREE from 'three';

// ---------------------------------------------------------------- numbers
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, u) => a + (b - a) * u;
export const TAU = Math.PI * 2;
export const ease = {
  linear: u => u,
  inOut: u => u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2,
  in: u => u ** 3,
  out: u => 1 - (1 - u) ** 3,
  soft: u => u * u * (3 - 2 * u),
  snap: u => 1 - (1 - u) ** 5,
  back: u => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2,
  spring: u => u >= 1 ? 1 : 1 - Math.exp(-6 * u) * Math.cos(11 * u),
};
/** 0 before `start`, 1 after `start + length`, eased between. */
export const ramp = (t, start, length = .6, e = ease.soft) => e(clamp((t - start) / Math.max(length, 1e-4)));
/** Rises over `inn`, falls over `out` before `end`. */
export const between = (t, start, end, inn = .4, out = .4) => ramp(t, start, inn) * (1 - ramp(t, end - out, out));
/** Keyframes [[time, value, ease?], ...]; values may be numbers or arrays. */
export function keys(t, frames) {
  if (t <= frames[0][0]) return frames[0][1];
  for (let i = 1; i < frames.length; i++) {
    const [t1, b, e = ease.inOut] = frames[i], [t0, a] = frames[i - 1];
    if (t < t1) {
      const u = e((t - t0) / (t1 - t0));
      return Array.isArray(a) ? a.map((x, k) => lerp(x, b[k], u)) : lerp(a, b, u);
    }
  }
  return frames.at(-1)[1];
}
export function random(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
/** Smooth 1D noise, -1..1. Use it for breath, drift and handheld cameras. */
export const noise = (t, seed = 0) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return lerp(hash(i + seed * 57.3), hash(i + 1 + seed * 57.3), u) * 2 - 1; };
/** A natural blink track: 1 open, 0 shut. */
export function blink(t, seed = 0, every = 3.4) {
  const n = Math.floor(t / every), at = (n + .25 + .6 * hash(n + seed * 13)) * every, d = t - at;
  return 1 - (d > -.07 && d < .13 ? Math.sin(clamp((d + .07) / .2) * Math.PI) : 0);
}

// ---------------------------------------------------------------- materials
export const look = { cel: false, toy: false, ink: true, ramp: [70, 150, 255] };
let steps;
function celRamp() {
  if (!steps) { steps = new THREE.DataTexture(new Uint8Array(look.ramp), 3, 1, THREE.RedFormat); steps.minFilter = steps.magFilter = THREE.NearestFilter; steps.needsUpdate = true; }
  return steps;
}
/** One material for both looks. `wrap` fakes light bleeding through skin and wax. */
export function paint(color, o = {}) {
  const { rough = .78, metal = 0, emissive = 0, glow = 1, map = null, wrap = 0, side = THREE.FrontSide, vertex = false, opacity = 1 } = o;
  const common = { color, map, side, vertexColors: vertex, emissive, emissiveIntensity: emissive ? glow : 0, transparent: opacity < 1, opacity };
  const m = look.cel ? new THREE.MeshToonMaterial({ ...common, gradientMap: celRamp() }) : new THREE.MeshStandardMaterial({ ...common, roughness: rough, metalness: metal });
  if (wrap && !look.cel) m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = 1. - saturate(dot(normal, normalize(vViewPosition)));
      outgoingLight += diffuseColor.rgb * vec3(1., .42, .3) * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * ${wrap.toFixed(2)} * (.35 + edge);
      #include <opaque_fragment>`);
  };
  return m;
}
/** A canvas-drawn texture: draw(ctx, width, height). */
export function texture(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// ---------------------------------------------------------------- meshes
export function put(parent, geometry, material, at = [0, 0, 0], turn = [0, 0, 0]) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...at); m.rotation.set(...turn); m.castShadow = m.receiveShadow = true;
  parent.add(m); return m;
}
/** Box with rounded edges. Real objects never have razor edges; they catch light. */
export function slab(w, h, d, r = .02, seg = 3) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, nn = g.attributes.normal, half = [w / 2 - r, h / 2 - r, d / 2 - r];
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const s = [p.getX(i), p.getY(i), p.getZ(i)].map((x, k) => {
      const cell = Math.round((x + .5) * n);              // 0..n; the middle cell is the flat face
      return cell <= seg ? -half[k] - r * (1 - cell / seg) : half[k] + r * ((cell - seg - 1) / seg);
    });
    c.set(...s.map((x, k) => clamp(x, -half[k], half[k])));
    v.set(...s).sub(c);
    if (v.lengthSq() < 1e-12) v.set(nn.getX(i), nn.getY(i), nn.getZ(i));
    v.normalize();
    p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r); nn.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
/** Tube that can be re-bent every frame: limb.bend([[x,y,z], ...], radius => r). */
export function tube(material, rings = 28, sides = 12) {
  const g = new THREE.BufferGeometry(), count = (rings + 1) * (sides + 1), pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), index = [];
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(index);
  const m = new THREE.Mesh(g, material); m.castShadow = true; m.frustumCulled = false;
  m.bend = (points, radius) => {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), f = curve.computeFrenetFrames(rings, false), n = new THREE.Vector3();
    for (let i = 0, k = 0; i <= rings; i++) {
      const c = curve.getPointAt(i / rings), r = radius(i / rings);
      for (let j = 0; j <= sides; j++, k += 3) {
        const a = j / sides * TAU;
        n.copy(f.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(f.binormals[i], Math.sin(a));
        pos[k] = c.x + n.x * r; pos[k + 1] = c.y + n.y * r; pos[k + 2] = c.z + n.z * r;
        nor[k] = n.x; nor[k + 1] = n.y; nor[k + 2] = n.z;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  };
  return m;
}

// ---------------------------------------------------------------- sculpting
// bones:  { name: [parent|null, x, y, z] }         rest positions, character space
// clay:   [{ bone, a:[x,y,z], b:[x,y,z], r, r2, color, squash:[x,y,z] }]
// Blobs melt together into one smooth skin and follow their bones.
const _v = new THREE.Vector3();
/** The distance from a point to every lump at once, out of plain numbers: this is asked for millions of times. */
function distances(clay) {
  const n = clay.length, K = new Float64Array(n * 15), D = new Float64Array(n);
  clay.forEach((c, i) => { const b = c.b.map((v, k) => v - c.a[k]), q = c.squash || [1, 1, 1]; K.set([...c.a, ...b, b[0] * b[0] + b[1] * b[1] + b[2] * b[2], c.r, c.r2 - c.r, 1 / q[0], 1 / q[1], 1 / q[2], Math.min(...q)], i * 15); });
  /** Fills D and returns the smallest. */
  const measure = (x, y, z) => { let m = 1e9;
    for (let i = 0, o = 0; i < n; i++, o += 15) {
      const px = (x - K[o]) * K[o + 9], py = (y - K[o + 1]) * K[o + 10], pz = (z - K[o + 2]) * K[o + 11], bx = K[o + 3], by = K[o + 4], bz = K[o + 5], L = K[o + 6];
      let h = L > 1e-12 ? (px * bx + py * by + pz * bz) / L : 0; h = h < 0 ? 0 : h > 1 ? 1 : h; const dx = px - bx * h, dy = py - by * h, dz = pz - bz * h;
      const d = D[i] = (Math.sqrt(dx * dx + dy * dy + dz * dz) - K[o + 7] - K[o + 8] * h) * K[o + 12]; if (d < m) m = d;
    } return m; };
  return { D, measure };
}
/** The camera asks thousands of times whether a body is in the way. It gets a box for every limb instead of every triangle, bent by hand. */
export function boxed(mesh) {
  const { position: p, skinIndex: si, skinWeight: sw } = mesh.geometry.attributes, bones = mesh.skeleton.bones, back = mesh.skeleton.boneInverses, boxes = bones.map(() => new THREE.Box3()), v = new THREE.Vector3(), M = new THREE.Matrix4(), local = new THREE.Ray(), at = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { let best = 0; for (let q = 1; q < 4; q++) if (sw.getComponent(i, q) > sw.getComponent(i, best)) best = q; const b = si.getComponent(i, best); boxes[b].expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(back[b])); }
  mesh.raycast = (ray, hits) => { boxes.forEach((box, i) => {
    if (box.isEmpty()) return; local.copy(ray.ray).applyMatrix4(M.copy(bones[i].matrixWorld).invert()); if (!local.intersectBox(box, at)) return;
    const point = at.clone().applyMatrix4(bones[i].matrixWorld), distance = ray.ray.origin.distanceTo(point); if (distance >= ray.near && distance <= ray.far) hits.push({ distance, point, object: mesh });
  }); };
  return mesh;
}
export function sculpt({ bones, clay, detail = 64, blend = .03, material, fur = null, skin = 14 }) {
  clay = clay.map(c => ({ ...c, b: c.b || c.a, r2: c.r2 ?? c.r, tint: new THREE.Color(c.color ?? 0xffffff) }));
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const c of clay) for (const [p, r] of [[c.a, c.r], [c.b, c.r2]]) for (let k = 0; k < 3; k++) {
    const e = r * (c.squash ? c.squash[k] : 1) + blend + .01; lo[k] = Math.min(lo[k], p[k] - e); hi[k] = Math.max(hi[k], p[k] + e);
  }
  const cell = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / detail;
  const N = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / cell) + 2), id = (i, j, k) => i + N[0] * (j + N[1] * k);
  const { D, measure } = distances(clay), soft = blend * .5, none = soft * 24;   // further than that a lump adds nothing
  const field = (x, y, z) => { const m = measure(x, y, z); if (m > blend * 5) return m; let sum = 0; for (let i = 0; i < D.length; i++) if (D[i] - m < none) sum += Math.exp((m - D[i]) / soft); return m - Math.log(sum) * soft; };
  const F = new Float32Array(N[0] * N[1] * N[2]);
  // Most of the grid is air: a cube of cells whose middle is further from the skin than its corners can be is filled in one go.
  const B = 4, reach = (B + 1) * cell * .867 + blend * .5 * Math.log(clay.length + 1);
  for (let k = 0; k < N[2]; k += B) for (let j = 0; j < N[1]; j += B) for (let i = 0; i < N[0]; i += B) {
    const c = (B - 1) / 2, mid = field(lo[0] + (i + c) * cell, lo[1] + (j + c) * cell, lo[2] + (k + c) * cell), far = Math.abs(mid) > reach;
    for (let z = k; z < Math.min(N[2], k + B); z++) for (let y = j; y < Math.min(N[1], j + B); y++) for (let x = i; x < Math.min(N[0], i + B); x++) F[id(x, y, z)] = far ? mid : field(lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell);
  }
  // Surface nets: one vertex per crossed cell, placed at the mean of its edge crossings.
  const at = new Int32Array(F.length).fill(-1), P = [], index = [];
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map(n => [n & 1, n >> 1 & 1, n >> 2 & 1]), edges = [];
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
  for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
    const f = corner.map(c => F[id(i + c[0], j + c[1], k + c[2])]);
    let n = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of edges) if ((f[a] < 0) !== (f[b] < 0)) { const u = f[a] / (f[a] - f[b]); x += lerp(corner[a][0], corner[b][0], u); y += lerp(corner[a][1], corner[b][1], u); z += lerp(corner[a][2], corner[b][2], u); n++; }
    if (n) { at[id(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / n) * cell, lo[1] + (j + y / n) * cell, lo[2] + (k + z / n) * cell); }
  }
  for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) {
    const here = F[id(i, j, k)] < 0;
    for (let axis = 0; axis < 3; axis++) {
      const o = [0, 0, 0]; o[axis] = 1;
      if (here === F[id(i + o[0], j + o[1], k + o[2])] < 0) continue;
      const u = [0, 0, 0], v = [0, 0, 0]; u[(axis + 1) % 3] = 1; v[(axis + 2) % 3] = 1;
      const q = [at[id(i, j, k)], at[id(i - u[0], j - u[1], k - u[2])], at[id(i - u[0] - v[0], j - u[1] - v[1], k - u[2] - v[2])], at[id(i - v[0], j - v[1], k - v[2])]];
      if (!here) q.reverse();
      index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  const names = Object.keys(bones), count = P.length / 3, normal = [], color = [], si = new Uint16Array(count * 4), sw = new Float32Array(count * 4), e = cell * .5;
  for (let n = 0; n < count; n++) {
    const [x, y, z] = P.slice(n * 3, n * 3 + 3);
    _v.set(field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)).normalize();
    normal.push(_v.x, _v.y, _v.z);
    const weight = {}, m = measure(x, y, z); let r = 0, g = 0, b = 0, sum = 0;
    for (let i = 0; i < clay.length; i++) {
      const c = clay[i], off = D[i] - m, w = Math.exp(-off * skin / blend * .12); if (w < 1e-9) continue; const w2 = Math.exp(-off / (blend * .04));
      weight[c.bone] = (weight[c.bone] || 0) + w; r += c.tint.r * w2; g += c.tint.g * w2; b += c.tint.b * w2; sum += w2;
    }
    color.push(r / sum, g / sum, b / sum);
    const top = Object.entries(weight).sort((p, q) => q[1] - p[1]).slice(0, 4), total = top.reduce((s, w) => s + w[1], 0);
    top.forEach(([name, w], q) => { si[n * 4 + q] = names.indexOf(name); sw[n * 4 + q] = w / total; });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(index);
  const bone = {}, list = names.map(n => (bone[n] = new THREE.Bone())), root = new THREE.Group();
  for (const n of names) {
    const [parent, x, y, z] = bones[n], o = parent ? bones[parent].slice(1) : [0, 0, 0];
    bone[n].position.set(x - o[0], y - o[1], z - o[2]); bone[n].home = bone[n].position.clone(); bone[n].name = n;
    (parent ? bone[parent] : root).add(bone[n]);
  }
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list), mesh = new THREE.SkinnedMesh(g, material || paint(0xffffff, { vertex: true }));
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh); mesh.bind(skeleton, new THREE.Matrix4());
  if (fur) for (const shell of shells(g, fur)) { root.add(shell); shell.bind(skeleton, new THREE.Matrix4()); }
  if (look.cel && look.ink) { const line = new THREE.SkinnedMesh(g, outline(.006)); line.frustumCulled = false; line.raycast = () => {}; root.add(line); line.bind(skeleton, new THREE.Matrix4()); }
  root.bone = bone; root.mesh = mesh; if (names.length > 1) boxed(mesh);
  /** Set joint rotations in radians: pose({ head: [x, y, z], ... }) */
  root.pose = p => { for (const n in p) bone[n].rotation.set(...p[n]); return root; };
  return root;
}
/** Ink line: the same form, inside out and slightly larger. */
export function outline(width = .008, color = 0x1b1220) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${width.toFixed(4)};`); };
  return m;
}
/** Fur as stacked shells. Strands live in object space, so they stay put when the body moves. */
function shells(geometry, { length = .06, density = 95, layers = 22, droop = .5, tip = 0x8a86c8, root = .35 } = {}) {
  if (look.cel) return [];
  return Array.from({ length: layers }, (_, i) => {
    const h = (i + 1) / layers, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
        .replace('#include <begin_vertex>', `vRest = position;
          vec3 comb = normalize(normal + vec3(sin(position.y * 9. + position.x * 5.), -${(droop * h * 1.6).toFixed(3)}, cos(position.x * 8. + position.z * 6.)) * vec3(.28, 1., .28) * ${h.toFixed(3)});
          vec3 transformed = position + comb * ${(length * h).toFixed(4)};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vRest;
          vec3 hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 q = vRest * ${density.toFixed(1)}, cell = floor(q); float near = 9., tall = 0.;
          for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
            vec3 o = vec3(a, b, c), r = hash3(cell + o); float d = length(q - cell - o - r); if (d < near) { near = d; tall = r.x; }
          }
          float h = ${h.toFixed(3)};
          if (h > .35 + .65 * tall || near > mix(.62, .10, h)) discard;
          diffuseColor.rgb *= mix(${root.toFixed(2)}, 1., h);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${new THREE.Color(tip).toArray().map(x => x.toFixed(3))}), h * h * .55);`)
        .replace('#include <opaque_fragment>', `float rimF = pow(1. - saturate(abs(dot(normal, normalize(vViewPosition)))), 2.);
          outgoingLight += diffuseColor.rgb * reflectedLight.directDiffuse * rimF * 2.2 * h;
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `fur${h}-${length}-${density}-${droop}-${tip}-${root}`;
    const shell = new THREE.SkinnedMesh(geometry, m); shell.frustumCulled = false; shell.receiveShadow = true; shell.raycast = () => {};
    return shell;
  });
}

// ---------------------------------------------------------------- eyes
/** A glowing, wet, expressive eye that faces +z. Most acting happens here. */
export function eye(radius = .1, { iris = 0xffc94d, lid = 0x1c1838, white = 0xfdf6e3, glow = 1 } = {}) {
  const g = new THREE.Group(), u = { pupil: { value: .4 }, look: { value: new THREE.Vector2() }, tear: { value: 0 }, glow: { value: glow }, iris: { value: new THREE.Color(iris) }, white: { value: new THREE.Color(white) } };
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec3 p; varying vec3 n; varying vec3 v; void main(){ p = normalize(position); n = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); v = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
    fragmentShader: `uniform float pupil, tear, glow; uniform vec2 look; uniform vec3 iris, white; varying vec3 p, n, v;
      void main() {
        vec3 gaze = normalize(vec3(look, 1.)); float a = acos(clamp(dot(p, gaze), -1., 1.));
        float R = .78, hole = R * pupil; vec3 side = normalize(p - gaze * dot(p, gaze) + 1e-5); float ang = atan(side.y, side.x);
        float ray = .82 + .18 * sin(ang * 26. + sin(ang * 9.) * 2.);
        vec3 c = white * (.55 + .45 * smoothstep(1.5, .6, a));
        vec3 ir = iris * ray * mix(1.45, .5, smoothstep(hole, R, a)) * (1. + .5 * smoothstep(.2, -.6, side.y));
        c = mix(ir, c, smoothstep(R - .02, R + .03, a)); c *= 1. - .6 * smoothstep(.09, .0, abs(a - R));
        c = mix(vec3(.012, .008, .02), c, smoothstep(hole - .025, hole + .025, a));
        c *= glow * (.45 + .55 * max(dot(n, v), 0.));
        vec3 k1 = normalize(gaze + vec3(-.34, .40, .12)), k2 = normalize(gaze + vec3(.30, -.34, .1));
        c += vec3(1., .98, .94) * 2.2 * smoothstep(.20, .15, distance(p, k1)) + vec3(.7, .8, 1.) * .7 * smoothstep(.11, .07, distance(p, k2));
        float pool = smoothstep(-.42 - .10 * sin(p.x * 7.), -.62, p.y) * tear;
        c = mix(c, c * 1.3 + vec3(.35, .45, .6), pool * .7) + vec3(.9, .95, 1.) * tear * 1.3 * smoothstep(.05, .0, abs(p.y + .50 + .05 * sin(p.x * 7.))) * step(abs(p.x), .6);
        gl_FragColor = vec4(c, 1.);
      }` }));
  g.add(ball);
  // The lower lid gets hardly any light from the sky; without some of its own it looks like a bag under the eye.
  const cover = paint(new THREE.Color(lid).multiplyScalar(.88), { rough: .95, side: THREE.DoubleSide }), under = paint(lid, { rough: .95, side: THREE.DoubleSide, emissive: lid, glow: .3 }), cap = new THREE.SphereGeometry(radius * 1.045, 40, 20, 0, TAU, 0, Math.PI / 2);
  const upper = new THREE.Group(), lower = new THREE.Group();
  upper.add(new THREE.Mesh(cap, cover)); lower.add(new THREE.Mesh(cap, under)); lower.children[0].rotation.x = Math.PI;
  const tilt = new THREE.Group(); tilt.add(upper, lower); g.add(tilt);
  g.uniforms = u; g.lids = cover; g.ball = ball;
  /** open 0..1.2, squint 0..1 raises the lower lid, slant tilts the brow (+ worried, - angry) */
  g.act = ({ open = 1, squint = 0, slant = 0, look = [0, 0], pupil = .45, tear = 0, glow = null }) => {
    upper.rotation.x = lerp(.10, -1.18, clamp(open, 0, 1.25)); lower.rotation.x = lerp(1.10, -.08, clamp(squint + (1 - clamp(open)) * .9));
    tilt.rotation.z = slant; u.look.value.set(look[0] * .75, look[1] * .75); u.pupil.value = pupil; u.tear.value = tear;
    if (glow !== null) u.glow.value = glow;
  };
  g.act({});
  return g;
}

// ---------------------------------------------------------------- light and air
/** Visible shaft of light. Additive, soft at the ends. */
export function shaft(from, to, r0, r1, color = 0x9fc0ff, strength = .12) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), h = a.distanceTo(b), g = new THREE.CylinderGeometry(r0, r1, h, 48, 1, true);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength } },
    vertexShader: 'varying vec2 u; varying vec3 n, v; void main(){ u = uv; n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 color; uniform float strength; varying vec2 u; varying vec3 n, v; void main(){ float f = pow(abs(dot(normalize(n), normalize(v))), 2.2); gl_FragColor = vec4(color * strength * f * smoothstep(0., .35, u.y) * smoothstep(1., .85, u.y), 1.); }',
  }));
  m.position.copy(a).lerp(b, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());
  m.level = v => { m.material.uniforms.strength.value = v; m.visible = v > .001; };
  return m;
}
/** Dust that catches the light. box = [cx, cy, cz, w, h, d] */
export function dust(count, box, { size = .012, color = 0xffffff, seed = 4, speed = .03 } = {}) {
  const r = random(seed), base = Array.from({ length: count }, () => [r(), r(), r(), r() * TAU]), g = new THREE.BufferGeometry(), p = new Float32Array(count * 3);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const dot = texture(64, 64, (c) => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); });
  const m = new THREE.Points(g, new THREE.PointsMaterial({ size, map: dot, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .5 }));
  m.frustumCulled = false;
  m.drift = t => {
    base.forEach(([x, y, z, f], i) => {
      p[i * 3] = box[0] + (x - .5) * box[3] + Math.sin(t * .31 + f) * .07; p[i * 3 + 1] = box[1] + (((y + t * speed * (.4 + .6 * x)) % 1) - .5) * box[4]; p[i * 3 + 2] = box[2] + (z - .5) * box[5] + Math.cos(t * .23 + f) * .07;
    });
    g.attributes.position.needsUpdate = true;
  };
  m.drift(0);
  return m;
}

// ---------------------------------------------------------------- camera
/** Frame so `size` world units fill the SHORT side at `at`, in any aspect ratio. */
export function frame(camera, { from, at, size = null, fov = null, roll = 0, shake = 0, t = 0 }) {
  camera.position.set(...from);
  if (shake) camera.position.add(_v.set(noise(t * 17, 1), noise(t * 19, 2), noise(t * 15, 3)).multiplyScalar(shake));
  camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.lookAt(...at);
  if (size) { const d = Math.hypot(...from.map((x, i) => x - at[i])), tall = camera.aspect < 1 ? size / camera.aspect : size; fov = 2 * Math.atan(tall / 2 / d) * 180 / Math.PI; }
  if (fov) camera.fov = fov;
  camera.updateProjectionMatrix();
}
/** The breath of a held camera, so a still shot never looks frozen. */
export const handheld = (t, amount = .012) => [noise(t * .5, 21) * amount, noise(t * .43, 22) * amount, noise(t * .37, 23) * amount * .5];
export { THREE };

// ---------------------------------------------------------------- inverse kinematics
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();
/** Point a two-bone limb (upper, lower) so its tip bone lands on a world-space target. */
export function reach(rig, [upper, lower, tip], target, pole = [0, 0, 1], amount = 1) {
  const A = rig.bone[upper], B = rig.bone[lower], C = rig.bone[tip], L1 = B.home.length(), L2 = C.home.length();
  rig.updateWorldMatrix(true, true);
  const goal = A.parent.worldToLocal(_a.set(...target)).clone().sub(A.position), dist = clamp(goal.length(), Math.abs(L1 - L2) + .01, (L1 + L2) * .999);
  const dir = goal.clone().normalize(), side = _b.set(...pole).clone().addScaledVector(dir, -_b.dot(dir)).normalize();
  const cos = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1), sin = Math.sqrt(1 - cos * cos);
  const elbow = dir.clone().multiplyScalar(cos * L1).addScaledVector(side, sin * L1), rest = B.home.clone().normalize();
  const qa = new THREE.Quaternion().setFromUnitVectors(rest, elbow.clone().normalize());
  A.quaternion.slerp(qa, amount);
  const hand = dir.multiplyScalar(dist).sub(elbow).applyQuaternion(_q.copy(qa).invert()).normalize();
  B.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(_c.copy(C.home).normalize(), hand), amount);
}
