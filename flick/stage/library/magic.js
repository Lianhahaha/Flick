// Great magic: circles that fill the sky, a strike of light, cracks, rocks that forget their weight, shells of light, storms, embers.
// Everything is a pure function of t. What is drawn by hand in a cartoon (bolts, cuts, cracks) changes twelve times a second here too.
import { THREE, clamp, lerp, ease, noise, random, look } from '../kit.js';

export const MAGIC = ['sky', 'strike', 'storm', 'nova', 'slash', 'cracks', 'rocks', 'stars', 'embers'];
export const MAGIC_LONG = { sky: 4, strike: 2.8, storm: 2, nova: 1, slash: .55, cracks: 3, rocks: 3, stars: 2, embers: 5 };
/** Seconds after the start of a cue at which its blow lands: the picture turns into a drawing, the camera shakes. */
export const BLOW = { strike: .32, nova: .02, slash: .17 };
const TAU = Math.PI * 2, HAND = 12, wave = x => x * x * (3 - 2 * x);

/** Magic has two colours, a cold one and a warm one. */
export function second(color) { const h = {}; new THREE.Color(color).getHSL(h); return h.h > .42 && h.h < .86 ? '#ffc25e' : '#86b2ff'; }

// ---------------------------------------------------------------- drawn circles
// Red is drawn in the first colour, green in the second.
const sheets = {};
function sheet(kind) {
  if (sheets[kind]) return sheets[kind];
  const N = 2048, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = N; g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.translate(N / 2, N / 2); g.globalCompositeOperation = 'lighter'; g.lineJoin = g.lineCap = 'round';
  const R = N * .485, one = '#f00', two = '#0f0', r = random(kind.length * 31 + 5);
  const ring = (k, w, s = one) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.arc(0, 0, R * k, 0, TAU); g.stroke(); };
  const poly = (n, step, k, w, s, turn = 0) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); for (let j = 0; j < (n % step === 0 ? step : 1); j++) for (let i = 0; i <= n; i++) { const a = (j + i * step) / n * TAU + turn; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R * k, Math.sin(a) * R * k); } g.stroke(); };
  const ticks = (n, a0, a1, w, s) => { g.strokeStyle = s; g.lineWidth = w; for (let i = 0; i < n; i++) { const a = i / n * TAU, l = i % 5 ? a0 : lerp(a0, a1, -.5); g.beginPath(); g.moveTo(Math.cos(a) * R * l, Math.sin(a) * R * l); g.lineTo(Math.cos(a) * R * a1, Math.sin(a) * R * a1); g.stroke(); } };
  const marks = (n, k, size, s) => { g.strokeStyle = g.fillStyle = s; for (let i = 0; i < n; i++) { g.save(); g.rotate(i / n * TAU); g.translate(0, -R * k); g.lineWidth = size * .11; g.beginPath(); // marks no alphabet has: a stem, two strokes, and now and then a dot or a lozenge
    const h = size / 2, q = Math.floor(r() * 5); g.moveTo(0, -h); g.lineTo(0, h); for (let j = 0; j < 2; j++) { const y = (r() - .5) * size * .8, d = r() < .5 ? -1 : 1; g.moveTo(0, y); g.lineTo(d * h * .7, y + (r() - .5) * h); } if (q === 1) { g.moveTo(-h * .5, 0); g.lineTo(0, -h * .5); g.lineTo(h * .5, 0); g.lineTo(0, h * .5); g.closePath(); } if (q === 2) { g.moveTo(h * .4, 0); g.arc(0, 0, h * .4, 0, TAU); } g.stroke(); g.restore(); } };
  if (kind === 'lace') { // circles through each other, as a compass draws them
    ring(.99, 6); ring(.97, 2.5, two); for (const [n, at, k, w, s] of [[24, .48, .50, 2.2, one], [16, .62, .36, 2.2, two], [12, .30, .32, 2.6, one], [32, .80, .17, 1.8, two]]) for (let i = 0; i < n; i++) { const a = i / n * TAU; g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.arc(Math.cos(a) * R * at, Math.sin(a) * R * at, R * k, 0, TAU); g.stroke(); }
    poly(16, 7, .97, 2, one); poly(12, 5, .80, 2.4, two, .13); poly(8, 3, .62, 3, one, .2); ring(.16, 4, two); ring(.12, 2); poly(6, 2, .16, 3, one);
  } else if (kind === 'band') { // the frame round it: rings, ticks, marks, points
    ring(.985, 9, two); ring(.955, 3, two); ring(.80, 6, two); ring(.775, 2.5); ticks(180, .955, .985, 3, two); ticks(72, .775, .80, 3, one); marks(28, .877, R * .085, two);
    g.fillStyle = two; for (let i = 0; i < 28; i++) { const a = (i + .5) / 28 * TAU; g.save(); g.rotate(a); g.translate(0, -R * .877); g.rotate(Math.PI / 4); g.fillRect(-9, -9, 18, 18); g.restore(); }
  } else { // seal: small ones that hang in the air
    ring(.98, 10, two); ring(.90, 4, two); marks(18, .94, R * .055, two); ring(.80, 6); poly(6, 2, .80, 6, one); poly(12, 5, .80, 2.6, one); ring(.40, 5); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.strokeStyle = one; g.lineWidth = 3; g.beginPath(); g.arc(Math.cos(a) * R * .40, Math.sin(a) * R * .40, R * .40, 0, TAU); g.stroke(); } ring(.14, 7, two);
  }
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.NoColorSpace; x.anisotropy = 8; x.generateMipmaps = true; return sheets[kind] = x;
}
const FLAT = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false };
const plain = 'varying vec2 u_; void main() { u_ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** A drawn circle that is being drawn: `grown` 0..1 sweeps round it, the pen glowing white where it is. */
export function rune(kind, one, two, bright = 1.7) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...FLAT, uniforms: { map: { value: sheet(kind) }, one: { value: new THREE.Color(one).multiplyScalar(bright) }, two: { value: new THREE.Color(two).multiplyScalar(bright) }, grown: { value: 1 }, alpha: { value: 1 }, hot: { value: 0 } }, vertexShader: plain,
    fragmentShader: `varying vec2 u_; uniform sampler2D map; uniform vec3 one, two; uniform float grown, alpha, hot;
      void main() { vec2 p = u_ * 2. - 1.; float d = length(p); if (d > 1.) discard; vec4 s = texture2D(map, u_); float a = fract(atan(p.y, p.x) / 6.28318 * 3. + d * .35), pen = smoothstep(grown * 1.15, grown * 1.15 - .10, a), tip = pen * smoothstep(grown * 1.15 - .16, grown * 1.15, a) * step(grown, .995);
        vec3 c = one * s.r + two * s.g; float ink = max(s.r, s.g); c += one * .035 * (1. - d); c = c * (1. + 5. * tip) + vec3(ink) * (tip * 2. + hot); gl_FragColor = vec4(c * pen * alpha, 1.); }` }));
  m.renderOrder = 9; m.castShadow = false; m.frustumCulled = false; m.set = (grown, alpha = 1, hot = 0) => { const u = m.material.uniforms; u.grown.value = grown; u.alpha.value = alpha; u.hot.value = hot; m.visible = grown > .01 && alpha > .01; }; return m;
}

// ---------------------------------------------------------------- light, dust and smoke
/** Many small things in one mesh: four-pointed stars, round sparks, or smoke. put(i, x, y, z, size, alpha, spin, colour) */
function swarm(n, kind = 'star') {
  const g = new THREE.BufferGeometry(), at = new Float32Array(n * 3), how = new Float32Array(n * 3), col = new Float32Array(n * 3), smoke = kind === 'smoke'; g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('how', new THREE.BufferAttribute(how, 3)); g.setAttribute('col', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ ...FLAT, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { tall: { value: 1920 } },
    vertexShader: 'attribute vec3 how, col; varying vec3 c_; varying vec2 h_; uniform float tall; void main() { c_ = col; h_ = how.yz; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = how.y > 0. ? clamp(how.x * projectionMatrix[1][1] * tall * .5 / max(.05, -p.z), 0., 900.) : 0.; if (how.y <= 0.) gl_Position = vec4(2., 2., 2., 1.); }',
    fragmentShader: `varying vec3 c_; varying vec2 h_; float h2(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
      void main() { vec2 q = gl_PointCoord * 2. - 1.; float a = h_.y, d = length(q); vec2 p = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)); ${{
      star: 'float s = exp(-d * d * 26.) + .9 * max(0., 1. - pow(abs(p.x), .5) - pow(abs(p.y), .5)) * 2.4 + .10 * max(0., 1. - d); gl_FragColor = vec4((c_ + vec3(.6) * exp(-d * d * 40.)) * s * h_.x, 1.);',
      spark: 'float s = exp(-d * d * 9.) * step(d, 1.); gl_FragColor = vec4((c_ + vec3(.7) * exp(-d * d * 30.)) * s * h_.x, 1.);',
      smoke: 'float s = smoothstep(1., .15, d + .55 * (n2(p * 2.6 + a * 9.) - .5) + .25 * (n2(p * 6. + a * 5.) - .5)); gl_FragColor = vec4(c_ * (.75 + .5 * n2(p * 3. + a * 3.)), s * h_.x);' }[kind]} }` }));
  m.frustumCulled = false; m.renderOrder = smoke ? 8 : 11; m.castShadow = false; m.onBeforeRender = r => { m.material.uniforms.tall.value = r.getRenderTarget()?.height ?? r.domElement.height; };
  m.n = n; m.put = (i, x, y, z, size, alpha, spin, c) => { at.set([x, y, z], i * 3); how.set([size, alpha, spin], i * 3); col.set([c.r, c.g, c.b], i * 3); }; m.done = () => { for (const k of ['position', 'how', 'col']) g.attributes[k].needsUpdate = true; }; m.none = () => { how.fill(0); }; return m;
}
/** Strokes of light that always show their broad side, or lie flat on the ground. set([[a, b, wide at a, wide at b, alpha], ...]) */
export function strokes(n, color, { flat = false, core = 1, dark = false } = {}) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(n * 12), b = new Float32Array(n * 12), k = new Float32Array(n * 16), ix = []; for (let i = 0; i < n; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  g.setIndex(ix); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('b', new THREE.BufferAttribute(b, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...FLAT, blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color(color) }, core: { value: core } },
    vertexShader: `attribute vec3 b; attribute vec4 k; varying float s_, a_; void main() { s_ = k.x; a_ = k.w; vec4 p = modelMatrix * vec4(position, 1.), q = modelMatrix * vec4(b, 1.); vec3 way = normalize(q.xyz - p.xyz + 1e-5), see = ${flat ? 'vec3(0., 1., 0.)' : 'cameraPosition - mix(p.xyz, q.xyz, k.y)'}; vec3 side = normalize(cross(way, see) + 1e-6); vec3 at = mix(p.xyz, q.xyz, k.y) + side * k.x * k.z + way * (k.y * 2. - 1.) * k.z * .35; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }`,
    fragmentShader: dark ? 'varying float s_, a_; uniform vec3 color; uniform float core; void main() { gl_FragColor = vec4(color, a_ * smoothstep(1., .35, abs(s_))); }'
      : 'varying float s_, a_; uniform vec3 color; uniform float core; void main() { float d = abs(s_), hot = smoothstep(.34, .12, d); gl_FragColor = vec4((color * (.55 * pow(1. - d, 2.2) + hot) + vec3(1.) * hot * core) * a_, 1.); }' }));
  m.frustumCulled = false; m.renderOrder = dark ? 7 : 10; m.castShadow = false;
  m.set = list => { const l = Math.min(n, list.length); for (let i = 0; i < l; i++) { const [p, q, w0, w1, alpha = 1] = list[i]; for (let j = 0; j < 4; j++) { a.set([p.x, p.y, p.z], i * 12 + j * 3); b.set([q.x, q.y, q.z], i * 12 + j * 3); k.set([j % 2 ? 1 : -1, j > 1 ? 1 : 0, j > 1 ? w1 : w0, alpha], i * 16 + j * 4); } } g.setDrawRange(0, l * 6); for (const x of ['position', 'b', 'k']) g.attributes[x].needsUpdate = true; m.visible = l > 0; }; return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** A bolt from a to b: halved and pushed aside again and again, with arms that die out. */
export function bolt(a, b, seed, { wild = .22, wide = .05, arms = .35, depth = 5 } = {}) {
  const r = random(seed), out = [], side = () => V(r() - .5, r() - .5, r() - .5), go = (p, q, w, n, alpha) => {
    let pts = [p, q], off = p.distanceTo(q) * wild; for (let i = 0; i < n; i++) { const next = [pts[0]]; for (let j = 1; j < pts.length; j++) { next.push(pts[j - 1].clone().lerp(pts[j], .4 + .2 * r()).addScaledVector(side(), off), pts[j]); } pts = next; off *= .52; }
    for (let j = 1; j < pts.length; j++) { const u = j / pts.length, k = alpha < 1 ? 1 - u * .85 : 1; out.push([pts[j - 1], pts[j], w * k, w * (alpha < 1 ? 1 - (j + 1) / pts.length * .85 : 1), alpha]); if (n > 2 && r() < arms * .5 && alpha > .3) go(pts[j], pts[j].clone().add(q.clone().sub(p).multiplyScalar(.16 + .2 * r())).addScaledVector(side(), p.distanceTo(q) * .5), w * .5, n - 2, alpha * .6); } };
  go(a, b, wide, depth, 1); return out;
}
/** Cracks in the ground, from the middle outwards; each piece knows how far out it lies. */
function crackLines(seed, reach, wide) {
  const r = random(seed), out = [], go = (x, z, a, from, w, len) => { let q = from; while (q < len) { const step = reach * (.05 + .07 * r()), b = a + (r() - .5) * 1.5, X = x + Math.sin(b) * step, Z = z + Math.cos(b) * step, W = w * (1 - .6 * q / len); out.push({ a: V(x, 0, z), b: V(X, 0, Z), w: W, at: q / reach, w2: w * (1 - .6 * (q + step) / len) }); if (r() < .26 && w > wide * .3) go(X, Z, a + (r() < .5 ? -1 : 1) * (.5 + r() * .7), q, w * .55, q + (len - q) * (.4 + .4 * r())); x = X; z = Z; q += step; a += (r() - .5) * .35; } };
  for (let i = 0, n = 7; i < n; i++) go(0, 0, (i + r() * .6) / n * TAU, 0, wide * (.7 + .5 * r()), reach * (.65 + .35 * r())); return out;
}

// ---------------------------------------------------------------- shaders with a body
const NOISE = 'float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }';
const shader = (uniforms, fragmentShader, vertexShader, more = {}) => new THREE.ShaderMaterial({ ...FLAT, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), vertexShader, fragmentShader: NOISE + fragmentShader, ...more });
const RIM = 'varying vec3 n_, v_, p_; void main() { p_ = position; vec4 p = modelViewMatrix * vec4(position, 1.); n_ = normalize(normalMatrix * normal); v_ = normalize(-p.xyz); gl_Position = projectionMatrix * p; }';
/** A column of light: white in the middle, streaming, soft at its edge. */
const column = (color, geo) => { const m = new THREE.Mesh(geo, shader({ color: new THREE.Color(color), t: 0, alpha: 1, core: 1 }, 'varying vec3 n_, v_, p_; uniform vec3 color; uniform float t, alpha, core; void main() { float f = abs(dot(n_, v_)), run = n1(vec2(atan(p_.x, p_.z) * 5., p_.y * 7. - t * 9.)); float body = pow(f, 1.6); gl_FragColor = vec4((color * body * (.8 + .9 * run) + vec3(1.) * pow(f, 4.) * core) * alpha * smoothstep(-.5, -.47, p_.y), 1.); }', RIM)); m.frustumCulled = false; m.renderOrder = 10; m.castShadow = false; return m; };
/** A shell of light, seen only at its edge. */
const shell = (color, geo) => { const m = new THREE.Mesh(geo, shader({ color: new THREE.Color(color), alpha: 1, sharp: 3, t: 0 }, 'varying vec3 n_, v_, p_; uniform vec3 color; uniform float alpha, sharp, t; void main() { float f = 1. - abs(dot(n_, v_)), k = pow(f, sharp) * smoothstep(1., .93, f); k *= .75 + .5 * n1(p_.xy * 6. + t * 2.); gl_FragColor = vec4((color * k + vec3(.8) * pow(f, sharp * 3.) * smoothstep(1., .96, f)) * alpha, 1.); }', RIM)); m.frustumCulled = false; m.renderOrder = 10; m.castShadow = false; return m; };
/** A soft lens of light round the column, level with the ground. */
const disc = color => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader({ color: new THREE.Color(color), alpha: 1 }, 'varying vec2 u_; uniform vec3 color; uniform float alpha; void main() { float d = length(u_ * 2. - 1.); gl_FragColor = vec4(color * alpha * (smoothstep(1., .90, d) * smoothstep(.25, .95, d) * 1.6 + .25 * smoothstep(1., 0., d)), 1.); }', plain)); m.rotation.x = -Math.PI / 2; m.frustumCulled = false; m.renderOrder = 10; m.castShadow = false; return m; };
/** The mark a blade leaves in the air: a crescent with a brushed tail. */
const crescent = (color, two) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader({ color: new THREE.Color(color).multiplyScalar(4), two: new THREE.Color(two).multiplyScalar(1.6), u: 0, seed: 0, alpha: 1 }, `varying vec2 u_; uniform vec3 color, two; uniform float u, seed, alpha;
  void main() { vec2 p = u_ * 2. - 1.; float d = length(p), a = (atan(p.y, p.x) + 1.95) / 3.9; if (a < 0. || a > 1. || d > 1.) discard; float head = min(1., u * 2.6), tail = max(0., u * 1.9 - .75), on = smoothstep(tail - .02, tail + .22, a) * smoothstep(head, head - .015, a); float thick = .34 * pow(sin(3.14159 * clamp(a * .92 + .04, 0., 1.)), .8) * (1. - .55 * u), inner = 1. - thick;
    float brush = n1(vec2(d * 46. + seed * 7., a * 3.2 + seed)), k = smoothstep(inner - .02, inner + .10, d) * smoothstep(1., .975, d), fray = smoothstep(.15 + .75 * (1. - on) + u * .25, 1., brush + (d - inner) / max(thick, .01) * .85); k *= mix(fray, 1., smoothstep(inner + thick * .55, inner + thick * .8, d)); gl_FragColor = vec4((mix(two, color, smoothstep(inner, 1., d)) + vec3(3.) * smoothstep(.93, .97, d)) * k * on * alpha, 1.); }`, plain)); m.frustumCulled = false; m.renderOrder = 11; m.castShadow = false; return m; };

const TUBE = new THREE.CylinderGeometry(1, 1, 1, 48, 24, true), GLOBE = new THREE.SphereGeometry(1, 64, 40);
const ember = new THREE.Color(1.9, .62, .16), dust = new THREE.Color(.16, .13, .12);

/** The meshes of one cue. draw(e) puts them where they are at e.t. */
export function spell(kind, c) {
  const g = new THREE.Group(), one = new THREE.Color(c.color ?? '#8fb4ff'), two = new THREE.Color(c.color2 ?? second(c.color ?? '#8fb4ff')), hot = x => x.clone().multiplyScalar(2.2), O = hot(one), W = hot(two), add = (...m) => { m.forEach(x => g.add(x)); return m[0]; }, seed = c.seed ?? 7, rand = i => random(seed * 131 + i * 17);
  const glints = (sw, e, n, where, size = .16, rate = .6) => { for (let i = 0; i < n; i++) { const r = rand(i), life = (e.age * (rate * (.6 + .8 * r())) + r()) % 1, p = where(r, life), tw = .55 + .45 * Math.sin(e.t * (9 + 8 * r()) + i); sw.put(i, p[0], p[1], p[2], size * (.35 + r()) * tw * Math.sin(life * Math.PI), e.live * Math.sin(life * Math.PI), (r() - .5) * .5, i % 3 ? O : W); } };
  const rocks = n => { const m = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: c.rock ?? 0x6b5a50, roughness: .95, flatShading: true }), n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(), z = V(0, 0, 0); m.at = (i, p, size, spin) => { const r = rand(i + 900); m.setMatrixAt(i, M.compose(p, q.setFromEuler(E.set(spin * (r() + .3), spin * r() + i, spin * (r() - .5))), z.set(size * (.7 + .6 * r()), size * (.6 + .6 * r()), size * (.7 + .5 * r())))); }; m.end = () => { m.instanceMatrix.needsUpdate = true; }; return m; };
  const ground = (e, reach) => { const all = crackLines(seed + 3, reach, .055 * Math.sqrt(reach)); return grown => all.filter(l => l.at < grown).map(l => { const edge = clamp((grown - l.at) * 6), b = l.a.clone().lerp(l.b, edge); return [l.a.clone().add(e.foot), b.add(e.foot), l.w, lerp(l.w * .2, l.w2, edge)]; }); };
  let laid;
  const draw = ({
    // ---- a dome of circles over everything, turning against each other
    sky: () => {
      const n = clamp(Math.round(c.count ?? 5), 2, 7), rings = Array.from({ length: n }, (_, i) => add(rune(i % 2 ? 'band' : 'lace', one, two, i ? 1.9 : 2.4))), sw = add(swarm(110)), beads = add(swarm(60, 'spark'));
      return e => {
        const size = (c.size ?? 9) * e.k, high = c.height ?? size * .78 + e.tall, way = Math.atan2(e.eye.x - e.foot.x, e.eye.z - e.foot.z), back = size * .75, root = e.aim ?? e.foot, tip = ease.inOut(clamp(e.now / .9)), at = V(root.x - Math.sin(way) * back, root.y, root.z - Math.cos(way) * back);   // behind the one who calls it, leaning over the picture
        rings.forEach((q, i) => { const born = clamp((e.age - i * .16) / .75), f = i / Math.max(1, n - 1); q.position.set(at.x + Math.sin(way) * f * size * .16, at.y + high + (f - .3) * size * .16, at.z + Math.cos(way) * f * size * .16); q.rotation.set(.62 + .05 * i, way, 0, 'YXZ'); if (c.tilt) q.rotateY(c.tilt * Math.PI / 180 * tip); q.rotateZ((i % 2 ? -1 : 1) * e.t * (.10 + .05 * i) + i); q.scale.setScalar(size * [.80, 1.06, .52, .72, 1.28, .36, 1.5][i] * (.9 + .1 * ease.out(born))); q.set(wave(born), e.shut * (.75 + .1 * Math.sin(e.t * 5 + i)), .25 * Math.exp(-Math.max(0, e.age - .9 - i * .1) * 4)); });
        glints(sw, e, sw.n, (r, l) => { const a = r() * TAU, d = Math.sqrt(r()) * size * .9; return [lerp(at.x, root.x, .6) + Math.sin(a) * d, at.y + high * (1.2 - l * 1.15), lerp(at.z, root.z, .6) + Math.cos(a) * d * .6]; }, .22 * Math.sqrt(size / 9), .22); sw.done();
        for (let i = 0; i < beads.n; i++) { const r = rand(i + 300), a = r() * TAU + e.t * .1, d = size * (.75 + .4 * r()); beads.put(i, at.x + Math.sin(a) * d * Math.cos(way), at.y + high + Math.cos(a) * d * .8, at.z - Math.sin(a) * d * Math.sin(way) + (r() - .5), .12, e.live * (.4 + .6 * r()), 0, i % 2 ? O : W); } beads.done(); e.lit(V(root.x, root.y + e.tall * 2.2, root.z + 1), 16 * e.live * e.k, 12); };
    },
    // ---- a thread of light, a blink, and then the sky comes down
    strike: () => {
      const beam = add(column(O, TUBE)), haloed = add(column(W, TUBE)), discs = Array.from({ length: 6 }, (_, i) => add(disc(i % 2 ? O : W))), seals = [add(rune('band', one, two, 1.5)), add(rune('lace', one, two, 1.3))], web = add(strokes(900, W)), arcs = add(strokes(700, O)), stones = add(rocks(34)), sw = add(swarm(120)), smoke = add(swarm(26, 'smoke')), wall = add(shell(W, GLOBE)); beam.material.uniforms.core.value = 1.5; haloed.material.uniforms.core.value = 0;
      return e => {
        const at = e.aim ? V(e.aim.x, e.foot.y, e.aim.z) : e.foot, tall = c.height ?? 26, blow = BLOW.strike, late = e.age - blow, on = late > 0, w = (c.size ?? 1) * e.k, grow = on ? ease.out(clamp(late / .16)) : 0, thin = clamp(1 - (e.left - .1) / .5), W1 = on ? w * (.34 + .36 * grow) * (1 - thin) * (1 + .05 * Math.sin(e.t * 47)) : .035 * w;
        const drop = on ? 0 : tall * (1 - ease.in(clamp(e.age / (blow * .8)))); beam.visible = haloed.visible = e.live > 0; for (const [m, r, a] of [[beam, 1, on ? 1.6 : 2.4], [haloed, 2.1, on ? .30 : .3]]) { m.position.set(at.x, at.y + tall / 2 + drop, at.z); m.scale.set(W1 * r, tall, W1 * r); m.material.uniforms.t.value = e.t; m.material.uniforms.alpha.value = a * (1 - thin); }
        discs.forEach((q, i) => { const f = (i / 6 + e.age * .55) % 1; q.visible = on; q.position.set(at.x, at.y + .5 + f * 8 * w, at.z); q.scale.setScalar(W1 * (2.4 + 2 * Math.abs(Math.sin(i * 2.1)) + f)); q.material.uniforms.alpha.value = Math.sin(f * Math.PI) * (1 - thin) * .7; });
        seals.forEach((q, i) => { q.position.set(at.x, at.y + .05 + i * .01, at.z); q.rotation.set(-Math.PI / 2, 0, (i ? -1 : 1) * e.t * .4); q.scale.setScalar(3.1 * w * (i ? .74 : 1)); q.set(clamp(e.age / blow), e.shut, on ? Math.exp(-late * 3) : .2); });
        const beat = Math.floor(e.t * HAND), list = [], mid = V(at.x, at.y + .06, at.z); laid ||= ground({ foot: V(0, 0, 0) }, 3.6 * w); if (on) for (const [p, q, a, b] of laid(clamp(late / .35))) list.push([p.clone().add(mid), q.clone().add(mid), a * 1.5, b * 1.5, 1 - thin]); web.set(list);
        const r = random(beat * 13 + seed), fire = []; if (on && !(beat % 4 === 3)) for (let i = 0; i < 3; i++) { const a = r() * TAU, d = w * (1.6 + 1.6 * r()); fire.push(...bolt(V(at.x + Math.sin(a) * w * .5, at.y + 3 + 4 * r(), at.z + Math.cos(a) * w * .5), V(at.x + Math.sin(a) * d, at.y + .05, at.z + Math.cos(a) * d), beat * 7 + i, { wide: .035 * w, arms: .3 })); } arcs.set(fire.map(l => [...l.slice(0, 4), l[4] * (1 - thin)]));
        for (let i = 0; i < 34; i++) { const q = rand(i), a = q() * TAU, d = w * (.7 + 1.2 * q()), v = 2.2 + 3.4 * q(), up = 3.5 + 4 * q(), s = Math.max(0, late), y = Math.max(.02, up * s - 5.4 * s * s), still = up / 5.4, z = Math.min(s, still); stones.at(i, V(at.x + Math.sin(a) * (d + v * z), at.y + (on ? y : -9), at.z + Math.cos(a) * (d + v * z)), w * (.05 + .13 * q() ** 2), z * 6 * (q() - .5)); } stones.end(); stones.visible = on;
        glints(sw, e, sw.n, (q, l) => { const a = q() * TAU + e.t * .3, d = w * (.6 + 2.6 * q()) * (.5 + l); return [at.x + Math.sin(a) * d, at.y + l * (2 + 5 * q()), at.z + Math.cos(a) * d]; }, .24 * w, 1.1); if (!on) sw.none(); sw.done();
        for (let i = 0; i < smoke.n; i++) { const q = rand(i + 60), a = i / smoke.n * TAU + q(), s = clamp(late / 1.8), d = w * (.9 + 3.2 * ease.out(s)); smoke.put(i, at.x + Math.sin(a) * d, at.y + .25 + .5 * s * q() * w, at.z + Math.cos(a) * d, w * (.8 + 1.7 * s), on ? .34 * (1 - s) * e.shut : 0, q() * 6 + s, dust); } smoke.done();
        const s = clamp(late / .55); wall.visible = on && s < 1; wall.position.copy(mid); wall.scale.setScalar(.2 + 6.5 * w * ease.out(s)); wall.material.uniforms.alpha.value = 1.3 * (1 - s); e.lit(V(at.x, at.y + 1.6, at.z), on ? 60 * (1 - thin) * e.k : 5, 18 * w); if (!on) e.dim = Math.max(e.dim, .42 * clamp(e.age / blow)); };
    },
    // ---- lightning that will not stop, from above or between two people
    storm: () => {
      const arcs = add(strokes(1500, O)), sw = add(swarm(50, 'spark'));
      return e => { const beat = Math.floor(e.t * HAND), r = random(beat * 31 + seed), n = clamp(Math.round(c.count ?? 5), 1, 9), to = e.aim ?? e.foot, all = []; for (let i = 0; i < n; i++) { const a = r() * TAU, d = (c.size ?? 2.2) * Math.sqrt(r()) * (e.aim && i < 2 ? .12 : 1), p = V(to.x + Math.sin(a) * d, i < 2 && e.aim ? e.aim.y : e.foot.y + .03, to.z + Math.cos(a) * d), from = c.above === false ? e.hand : V(p.x + (r() - .5) * 2.4, e.foot.y + (c.height ?? 11), p.z - 1 + (r() - .5) * 2); if (r() < .78) all.push(...bolt(from, p, beat * 7 + i, { wide: .045 * e.k * (i ? 1 : 1.6), wild: .16 })); } arcs.set(all.map(l => [...l.slice(0, 4), l[4] * e.live]));
        for (let i = 0; i < sw.n; i++) { const q = rand(i + beat), a = q() * TAU, v = q(); sw.put(i, to.x + Math.sin(a) * v * 1.4, e.foot.y + .05 + q() * .8 * v, to.z + Math.cos(a) * v * 1.4, .07, e.live, 0, i % 2 ? O : W); } sw.done(); e.lit(V(to.x, e.foot.y + 2.2, to.z), (beat % 3 ? 26 : 9) * e.live * e.k, 11); e.jolt(.10 * e.live); };
    },
    // ---- two shells of light, one inside the other, and everything small is blown away
    nova: () => {
      const outer = add(shell(W, GLOBE)), inner = add(shell(O, GLOBE)), sw = add(swarm(130)), ringed = add(disc(W)), star = add(swarm(1)); inner.material.uniforms.sharp.value = 2.2;
      return e => { const at = e.aim ?? (c.from2 === 'hand' ? e.hand : e.chest), R = (c.size ?? 2.6) * e.k, a = ease.out(e.u); for (const [m, k, p] of [[outer, 1, 0], [inner, .66, .1]]) { m.position.copy(at); m.scale.setScalar(.05 + R * k * a); m.material.uniforms.t.value = e.t; m.material.uniforms.alpha.value = 1.5 * (1 - clamp((e.u - p) / (1 - p))) ** 1.3; } ringed.position.set(at.x, e.foot.y + .05, at.z); ringed.scale.setScalar(.1 + R * 1.5 * a); ringed.material.uniforms.alpha.value = .9 * (1 - e.u);
        for (let i = 0; i < sw.n; i++) { const r = rand(i), y = r() * 2 - 1, q = r() * TAU, s = Math.sqrt(1 - y * y), d = R * a * (.35 + .8 * r()); sw.put(i, at.x + Math.sin(q) * s * d, Math.max(e.foot.y + .03, at.y + y * d - e.u * e.u * .5), at.z + Math.cos(q) * s * d, .26 * (1 - e.u) * (.4 + r()) * Math.sqrt(R), 1 - e.u, r(), i % 3 ? O : W); } sw.done(); star.put(0, at.x, at.y, at.z, R * 2.1 * (1 - e.u) ** 2, clamp(1 - e.u * 2.2) * 1.6, 0, O); star.done(); e.lit(at, 34 * (1 - e.u) ** 2 * e.k, 9); };
    },
    // ---- a cut through the air: a crescent, a thin white line, sparks
    slash: () => {
      const n = clamp(Math.round(c.count ?? 1), 1, 5), cuts = Array.from({ length: n }, () => add(crescent(one, two))), sw = add(swarm(50, 'spark')), lines = add(strokes(24, O));
      return e => { const to = e.aim ?? e.ahead, mid = e.chest.clone().lerp(to, e.aim ? .72 : .3), far = [], beat = Math.floor(e.t * HAND * 2); cuts.forEach((q, i) => { const u = clamp((e.age - i * .13) / .42); q.visible = u > 0 && u < 1; q.position.copy(mid); q.lookAt(e.eye); q.rotateZ((c.tilt ?? 35) * Math.PI / 180 * (i % 2 ? -1 : 1) + i * .7); q.scale.set((c.size ?? 1.7) * e.k * (.85 + .3 * u), (c.size ?? 1.7) * e.k * (.7 + .25 * u), 1); const m = q.material.uniforms; m.u.value = u; m.seed.value = beat % 7 + i; m.alpha.value = 1 - u ** 4; });
        for (let i = 0; i < sw.n; i++) { const r = rand(i), v = V(r() - .5, r() - .3, r() - .5).normalize(), s = clamp((e.age - .13) / .5); sw.put(i, mid.x + v.x * s * 1.7 * e.k, mid.y + v.y * s * 1.4 * e.k - s * s * .6, mid.z + v.z * s * 1.7 * e.k, .10 * (1 - s) * (.4 + r()), s > 0 ? 1 - s : 0, 0, i % 3 ? O : W); } sw.done();
        const r = random(beat + seed), s = clamp((e.age - .12) / .22); if (s > 0 && s < 1) for (let i = 0; i < 10; i++) { const v = V(r() - .5, r() - .5, r() - .5).normalize(), d = e.k * (.5 + s * 1.2); far.push([mid.clone().addScaledVector(v, d), mid.clone().addScaledVector(v, d + e.k * (.3 + .7 * r())), .012, .001, 1 - s]); } lines.set(far); e.lit(mid, 16 * Math.sin(clamp(e.age / .45) * Math.PI) * e.k, 6); };
    },
    // ---- the ground breaks, with the light coming up through it
    cracks: () => {
      const dark = add(strokes(900, 0x120c0a, { flat: true, dark: true })), glowing = add(strokes(900, W, { flat: true, core: .7 })), sw = add(swarm(50, 'spark')); let pieces;
      return e => { const at = e.aim ? V(e.aim.x, e.foot.y, e.aim.z) : e.foot, reach = (c.size ?? 3) * e.k; pieces ||= ground({ foot: V(0, 0, 0) }, reach); const l = pieces(ease.out(clamp(e.age / .5))), cool = c.cool === false ? 1 : lerp(1, .35, clamp((e.age - .8) / 2)), here = y => V(at.x, at.y + y, at.z); dark.set(l.map(([a, b, p, q]) => [a.clone().add(here(.012)), b.clone().add(here(.012)), p * 1.9, q * 1.9, .85 * e.shut])); glowing.set(l.map(([a, b, p, q], i) => [a.clone().add(here(.02)), b.clone().add(here(.02)), p * 1.15, q * 1.15, e.shut * cool * (.8 + .25 * Math.sin(e.t * 7 + i * .4))]));
        for (let i = 0; i < sw.n; i++) { const r = rand(i), p = (e.age * (.5 + .5 * r()) + r()) % 1, a = r() * TAU, d = Math.sqrt(r()) * reach * .8; sw.put(i, at.x + Math.sin(a) * d, at.y + p * 1.6, at.z + Math.cos(a) * d, .06, e.live * cool * (1 - p), 0, i % 4 ? W : O); } sw.done(); e.lit(here(.6), 7 * e.live * cool * e.k, reach * 1.6); };
    },
    // ---- stones let go of the ground, hang there, and drop
    rocks: () => {
      const n = clamp(Math.round(c.count ?? 26), 4, 60), stones = add(rocks(n)), sw = add(swarm(30));
      return e => { const at = e.aim ? V(e.aim.x, e.foot.y, e.aim.z) : e.foot, reach = c.size ?? 2.2; for (let i = 0; i < n; i++) { const r = rand(i), a = r() * TAU, d = reach * (.35 + .75 * r()), wait = r() * .5, up = ease.out(clamp((e.age - wait) / 1.1)), high = (.25 + 2 * r()) * e.k, fall = clamp((.5 + .25 * r() - e.left) / .45), y = high * up * (1 - fall * fall) + .06 * Math.sin(e.t * 1.7 + i) * up * (1 - fall); stones.at(i, V(at.x + Math.sin(a + e.t * .12 * up) * d, at.y + .03 + Math.max(0, y), at.z + Math.cos(a + e.t * .12 * up) * d), .045 + .13 * r() ** 2, up * 2 + e.t * .5 * up); } stones.end(); glints(sw, e, sw.n, (r, l) => { const a = r() * TAU, d = reach * r(); return [at.x + Math.sin(a) * d, at.y + l * 2.4 * e.k, at.z + Math.cos(a) * d]; }, .13); sw.done(); };
    },
    // ---- glints in the air round somebody
    stars: () => { const sw = add(swarm(clamp(Math.round(c.count ?? 60), 6, 200))); return e => { const at = e.aim ?? e.chest, reach = (c.size ?? 1.3) * e.k; glints(sw, e, sw.n, (r, l) => { const a = r() * TAU + e.t * .25, d = reach * (.3 + .8 * r()); return [at.x + Math.sin(a) * d, at.y + (r() - .5) * reach * 1.5 + l * .5, at.z + Math.cos(a) * d]; }, .19 * Math.sqrt(reach), .7); sw.done(); e.lit(at, 2.5 * e.live, 3); }; },
    // ---- afterwards: embers going up, ash coming down, smoke that stays low
    embers: () => {
      const up = add(swarm(130, 'spark')), smoke = add(swarm(34, 'smoke')), ash = add(swarm(70, 'smoke')); const grey = new THREE.Color(.42, .40, .39);
      return e => { const at = e.aim ? V(e.aim.x, e.foot.y, e.aim.z) : e.foot, reach = c.size ?? 5; for (let i = 0; i < up.n; i++) { const r = rand(i), p = (e.t * (.10 + .16 * r()) + r()) % 1, a = r() * TAU, d = Math.sqrt(r()) * reach; up.put(i, at.x + Math.sin(a) * d + noise(e.t * .6 + i, 3) * .35, at.y + p * 3.6, at.z + Math.cos(a) * d + noise(e.t * .5 + i, 5) * .3, .035 + .05 * r(), e.live * Math.sin(p * Math.PI) * (.6 + .4 * Math.sin(e.t * 11 + i)), 0, ember); } up.done();
        for (let i = 0; i < smoke.n; i++) { const r = rand(i + 400), p = (e.t * (.05 + .05 * r()) + r()) % 1, a = r() * TAU, d = reach * (.35 + .75 * r()); smoke.put(i, at.x + Math.sin(a) * d + p * .8, at.y + .3 + p * 2.6, at.z + Math.cos(a) * d - .6, 1 + 2.4 * p, .26 * e.k * e.live * Math.sin(p * Math.PI), r() * 6 + e.t * .06, dust); } smoke.done(); for (let i = 0; i < ash.n; i++) { const r = rand(i + 700), p = (e.t * .11 + r()) % 1, a = r() * TAU, d = Math.sqrt(r()) * reach; ash.put(i, at.x + Math.sin(a) * d + Math.sin(e.t + i) * .15, at.y + 3.4 * (1 - p), at.z + Math.cos(a) * d, .03 + .03 * r(), .7 * e.live, e.t + i, grey); } ash.done(); e.lit(V(at.x, at.y + .5, at.z), 2.5 * e.live, reach); };
    },
  }[kind] || (() => { throw new Error(`no magic called "${kind}"`); }))();
  return { g, draw };
}
