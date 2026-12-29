// Film engine: loads a film's scene.js, renders any frame on request, finishes it.
// HDR render -> contact shadow -> depth of field -> bloom -> grade -> captions.
import * as THREE from 'three';
import * as kit from './kit.js';
import { STYLES, beat, dresser, finisher } from './styles.js';

const query = new URLSearchParams(location.search);
const T = await (await fetch('/build/timeline.json')).json();
const scale = +(query.get('scale') || 1), samples = +(query.get('samples') || 1);
const W = Math.round(T.width * scale / 2) * 2, H = Math.round(T.height * scale / 2) * 2;
const canvas = document.getElementById('film');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
if (query.get('look')) T.look = query.get('look');
const style = STYLES[T.look] || STYLES.storybook3d;
kit.look.cel = style.shade === 'cel'; kit.look.toy = style.base === 'toy'; if (style.ramp) kit.look.ramp = style.ramp;

// ---------------------------------------------------------------- time
// Rhubarb's letters: A lips shut (m b p), B teeth (ee, s), C open, D wide open (ah), E rounded (o), F puckered (oo, w), G teeth on the lip (f v), H tongue up (l), X rest.
const OPEN = { B: .25, C: .55, D: 1, E: .65, F: .3, G: .2, H: .45 }, ROUND = { E: .55, F: .9 };
const FORCE = { anger: 1.25, joy: 1.2, excited: 1.25, panic: 1.25, shock: 1.2, fear: 1.1, whisper: .7, tender: .8, sad: .8, grief: .8, resigned: .8, deadpan: .8, bored: .75, shy: .75 };   // a shout opens the mouth, a secret hardly
const find = (list, id, kind) => { const x = list.find(i => i.id === id); if (!x) throw new Error(`no ${kind} called "${id}"`); return x; };
const clock = {
  ...T,
  shot: id => find(T.shots, id, 'shot'), line: id => find(T.lines, id, 'line'),
  mark: id => { if (!(id in T.marks)) throw new Error(`no mark called "${id}"`); return T.marks[id]; },
  shotAt: t => T.shots.find(s => t < s.end - 1e-6) || T.shots.at(-1),
  /** The mouth of whoever is heard: how open 0..1, how round 0..1, and the Rhubarb shape letter. Somebody who tells the film
   *  and is in the picture is seen telling it (`told`), unless they are saying something in the scene at that moment. */
  mouth(speaker, t) {
    const now = l => t >= l.start && t < l.end, line = T.lines.find(l => l.speaker === speaker && now(l)) || T.lines.find(l => l.over && l.voice === speaker && now(l));
    if (!line) return { open: 0, round: 0, shape: 'X', line: null };
    // Lips are there a moment before the sound is.
    const u = t - line.start + .03, cue = s => (line.mouth.find(c => s >= c.start && s < c.end) || { value: 'X' }).value, soft = k => ((k[cue(u - .035)] || 0) + 2 * (k[cue(u)] || 0) + (k[cue(u + .035)] || 0)) / 4;
    return { open: Math.min(1, soft(OPEN) * (FORCE[line.emotion] || 1)), round: soft(ROUND), shape: cue(u), line, told: !!line.over };
  },
};

// ---------------------------------------------------------------- finishing passes
const hdr = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, ...o });
const main = hdr(W, H, { samples: 4, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
const focus = hdr(W, H), sum = [hdr(W, H, { type: THREE.FloatType }), hdr(W, H, { type: THREE.FloatType })], mips = [1, 2, 3, 4, 5, 6].map(n => [hdr(W >> n, H >> n), hdr(W >> n, H >> n)]);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const pass = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, vertexShader: 'varying vec2 uv_; void main(){ uv_ = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 uv_;\n' + fragmentShader, ...extra });
const draw = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(quad, flat); };
const px = new THREE.Vector2(1 / W, 1 / H);

const lens = pass({ image: null, depth: null, near: .1, far: 50, px, focusAt: 3, aperture: 0, ao: 1, tanHalf: new THREE.Vector2(), seed: 0, reach: 1, haze: 0, air: new THREE.Vector3(), sunny: new THREE.Vector3(), toSun: new THREE.Vector3(), world: new THREE.Matrix4(), sunAt: new THREE.Matrix4(), sunMap: null, beams: 0 }, `
  #include <packing>
  uniform sampler2D image, depth; uniform float near, far, focusAt, aperture, ao, seed, reach, haze, beams; uniform vec2 px, tanHalf; uniform vec3 air, sunny, toSun; uniform mat4 world, sunAt; uniform sampler2D sunMap;
  float z(vec2 u) { float d = texture2D(depth, u).r * 2. - 1.; return 2. * near * far / (far + near - d * (far - near)); }
  float coc(float d) { return clamp(aperture * abs(d - focusAt) / d, 0., 26. ); }
  vec3 at(vec2 u, float d) { return vec3((u * 2. - 1.) * tanHalf * d, -d); }
  float rnd(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715))) + seed * .618); }
  void main() {
    float d = z(uv_), jitter = rnd(gl_FragCoord.xy) * 6.2831, shade = 1.;
    if (ao > 0. && d < far * .9) {
      vec3 p = at(uv_, d), dx = dFdx(p), dy = dFdy(p); vec3 n = normalize(cross(dx, dy)); float hit = 0.;
      for (int i = 0; i < 14; i++) {
        float a = jitter + float(i) * 2.39996, r = .26 * sqrt((float(i) + .5) / 14.);
        vec2 u = uv_ + vec2(cos(a), sin(a)) * r / d / tanHalf * .5; vec3 v = at(u, z(u)) - p; float l = length(v);
        hit += max(0., dot(v, n) / max(l, 1e-3) - .12) * smoothstep(.32, .05, l);
      }
      // The same again a metre wide: a room gets darker towards its corners, a street towards the foot of its walls.
      float wide = 0.;
      for (int i = 0; i < 10; i++) {
        float a = jitter * 1.7 + float(i) * 2.39996, r = reach * sqrt((float(i) + .5) / 10.);
        vec2 u = uv_ + vec2(cos(a), sin(a)) * r / d / tanHalf * .5; vec3 v = at(u, z(u)) - p; float l = length(v);
        wide += max(0., dot(v, n) / max(l, 1e-3) - .16) * smoothstep(reach * 1.25, reach * .2, l);
      }
      shade = pow(clamp(1. - hit / 14. * 2.1 * ao, 0., 1.), 1.5) * clamp(1. - wide / 10. * 1.15 * ao, 0., 1.);
    }
    float me = coc(d); vec3 c = texture2D(image, uv_).rgb; float w = 1.;
    if (aperture > 0.) for (int i = 1; i < 48; i++) {
      float a = jitter + float(i) * 2.39996, r = 26. * sqrt(float(i) / 48.); vec2 u = uv_ + vec2(cos(a), sin(a)) * r * px * ${(H / 1920).toFixed(3)};
      float ds = z(u), cs = coc(ds); if (ds > d) cs = min(cs, me * 2.); float k = smoothstep(r - 1.5, r + 1.5, cs);
      vec3 s = texture2D(image, u).rgb; c += min(s, vec3(24.)) * k; w += k;
    }
    c = max(c / w, 0.);
    // Light that reached a corner bounced off the thing itself on the way: shadows keep the colour of what they fall on.
    vec3 own = .75 * c / max(max(c.r, max(c.g, c.b)), 1e-3); c *= max(vec3(shade), ((shade * (2.0404 * own - .3324) + (-4.7951 * own + .6417)) * shade + (2.7552 * own + .6903)) * shade);
    if (haze > 0.) {
      // Measured in how far away the subject is, so that a face is as clear in a close-up as a giant is from across the square.
      float far_ = max(0., d - focusAt * 1.35) / focusAt, thick = d > far * .9 ? 0. : .24 * (1. - exp(-far_ * .07)); c = mix(c, air, thick * haze);
      if (beams > 0.) {
        vec3 eye = (world * vec4(0., 0., 0., 1.)).xyz, way = (world * vec4(at(uv_, 1.), 0.)).xyz; float stretch = length(way), end = min(d, focusAt * 3.2), lit = 0., hop = rnd(gl_FragCoord.xy + 31.7); way /= stretch;
        for (int i = 0; i < 14; i++) { vec4 s = sunAt * vec4(eye + way * stretch * end * (float(i) + hop) / 14., 1.); vec3 q = s.xyz / s.w; lit += any(lessThan(q, vec3(0.))) || any(greaterThan(q, vec3(1.))) ? 1. : step(q.z - .002, unpackRGBAToDepth(texture2D(sunMap, q.xy))); }
        float toward = .12 + .88 * pow(max(dot(way, toSun), 0.), 3.); c += sunny * lit / 14. * end / focusAt * toward * haze * beams;
      }
    }
    gl_FragColor = vec4(c, 1.);
  }`);
const shrink = pass({ image: null, px: new THREE.Vector2(), first: 0 }, `uniform sampler2D image; uniform vec2 px; uniform float first;
  void main(){ vec3 c = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec3 s = texture2D(image, uv_ + vec2(x, y) * px).rgb; if (first > 0.) { float l = max(s.r, max(s.g, s.b)); s *= max(l - .62, 0.) / max(l, 1e-4); s = min(s, vec3(12.)); } c += s; } gl_FragColor = vec4(c / 9., 1.); }`);
const blur = pass({ image: null, dir: new THREE.Vector2() }, `uniform sampler2D image; uniform vec2 dir;
  void main(){ vec3 c = texture2D(image, uv_).rgb * .227; c += (texture2D(image, uv_ + dir * 1.385).rgb + texture2D(image, uv_ - dir * 1.385).rgb) * .316; c += (texture2D(image, uv_ + dir * 3.231).rgb + texture2D(image, uv_ - dir * 3.231).rgb) * .0703; gl_FragColor = vec4(c, 1.); }`);
const add = pass({ prev: null, image: null, weight: 1 }, 'uniform sampler2D prev, image; uniform float weight; void main(){ gl_FragColor = vec4(texture2D(prev, uv_).rgb + texture2D(image, uv_).rgb * weight, 1.); }');
const finish = pass({ image: null, b0: null, b1: null, b2: null, b3: null, b4: null, b5: null, words: null, split: 1, ink: 0, px, bloom: .5, exposure: 1, lift: new THREE.Vector3(), gain: new THREE.Vector3(1, 1, 1), sat: 1, contrast: 1, vignette: .35, grain: .03, fringe: .0012, black: 0, flash: 0, t: 0, ratio: W / H }, `
  uniform sampler2D image, b0, b1, b2, b3, b4, b5, words; uniform vec2 px; uniform float ink, split, bloom, exposure, sat, contrast, vignette, grain, fringe, black, flash, t, ratio; uniform vec3 lift, gain;
  vec3 film(vec3 x) { x *= .62; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
  float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + t * 7.13) * 43758.5453); }
  void main() {
    vec2 q = uv_ - .5, f = q * dot(q, q) * fringe * 8.;
    vec3 c = vec3(texture2D(image, uv_ + f).r, texture2D(image, uv_).g, texture2D(image, uv_ - f).b);
    vec3 g = texture2D(b0, uv_).rgb * .5 + texture2D(b1, uv_).rgb * .7 + texture2D(b2, uv_).rgb * .8 + texture2D(b3, uv_).rgb * .7 + texture2D(b4, uv_).rgb * .55 + texture2D(b5, uv_).rgb * .45;
    c += g * bloom * .34; c *= exposure; c *= 1. - vignette * smoothstep(.12, .62, dot(q * vec2(min(1., ratio * 1.35), 1.), q * vec2(min(1., ratio * 1.35), 1.)) * 2.2);
    c = film(c); c = pow(c, vec3(1. / 2.2)); c = c * gain + lift * (1. - c);
    c += split * vec3(.030, .004, -.030) * (dot(c, vec3(.2126, .7152, .0722)) - .42);   // light leans warm, shadow leans cool
    c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, sat); c = mix(vec3(.42), c, contrast);
    c += (rnd(gl_FragCoord.xy) - .5) * grain * (1. - .5 * c); c = mix(c, vec3(1.), flash) * (1. - black);
    if (ink > 0.) { // the picture of a blow: outlines on white paper, for a frame or three
      float e = 0., l0 = 0.; for (int i = 0; i < 4; i++) { vec2 d = i == 0 ? vec2(1., 0.) : i == 1 ? vec2(0., 1.) : i == 2 ? vec2(1., 1.) : vec2(1., -1.); vec3 a = texture2D(image, uv_ + d * px * 1.6).rgb, b = texture2D(image, uv_ - d * px * 1.6).rgb; a /= 1. + a; b /= 1. + b; e = max(e, length(a - b)); } l0 = dot(c, vec3(.3333));
      vec3 paper = vec3(.985) - vec3(.55, .52, .46) * smoothstep(.05, .34, e) - vec3(.10, .09, .07) * smoothstep(.30, .05, l0); c = mix(c, paper, ink * .97); }
    vec4 w = texture2D(words, uv_); c = mix(c, w.rgb / max(w.a, 1e-4), w.a);
    gl_FragColor = vec4(c, 1.);
  }`);

const paper = finisher(style, pass, [W, H]), graded = paper && hdr(W, H, { type: THREE.UnsignedByteType }), blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;

// ---------------------------------------------------------------- captions
const board = document.createElement('canvas'); board.width = W; board.height = H;
const pen = board.getContext('2d'), words = new THREE.CanvasTexture(board); words.premultiplyAlpha = false; words.colorSpace = THREE.NoColorSpace;
let lastCaption = '';
// The toy world speaks in capitals that pop in one at a time, yellow on a heavy black edge.
const TOY = kit.look.toy, POP = .13, MOST = TOY ? { words: 1, chars: 1 } : { words: 4, chars: 17 };
function caption(t) {
  const on = query.get('captions') !== '0', line = on && T.lines.find(l => l.caption !== false && t >= l.start - .02 && t < l.end + .22);
  let key = '', group = [], active = -1, age = 1;
  if (line) {
    // Two to four words at a time, broken at punctuation, never orphaned.
    const groups = []; let g = [];
    line.words.forEach((w, i) => { g.push(i); const chars = g.reduce((s, n) => s + line.words[n].w.length + 1, 0), rest = line.words.length - i - 1; if (TOY && g.length > 1 && chars > MOST.chars + 4) { g.pop(); groups.push(g); g = [i]; } if ((/[.,!?;:…—]$/.test(w.w) && g.length > 1) || /[.!?…]$/.test(w.w) || ((g.length >= MOST.words || chars > MOST.chars) && (TOY || rest !== 1))) { groups.push(g); g = []; } });
    if (g.length) groups.push(g);
    const u = t - line.start; group = groups.filter(x => line.words[x[0]].start <= u + .05).at(-1) || groups[0];
    active = group.filter(i => line.words[i].start <= u + .03).at(-1) ?? group[0]; key = line.id + group[0] + ':' + active + ':' + grade.captionY; age = TOY ? kit.clamp((u - (active ? line.words[active].start : 0) + .05) / POP, 0, 1) : 1; if (age < 1) key += ':' + age.toFixed(2);
  }
  if (grade.overlay) key += '@' + t;
  if (key === lastCaption) return; lastCaption = key;
  pen.clearRect(0, 0, W, H); if (grade.overlay) { pen.save(); grade.overlay(pen, W, H); pen.restore(); pen.textAlign = 'start'; pen.textBaseline = 'alphabetic'; pen.shadowBlur = 0; }
  if (line) {
    const tall = H > W; let size = Math.round(tall ? W * .074 : H * .056), text = group.map(i => TOY ? line.words[i].w.toUpperCase().replace(/[.,;:]+$/, '') : line.words[i].w); if (TOY) size = Math.round(size * 1.62);
    const font = s => `${TOY ? 800 : 700} ${s}px "Baloo 2", "Carlito", "Adwaita Sans", sans-serif`; pen.font = font(size);
    const width = () => text.reduce((s, w) => s + pen.measureText(w).width, 0) + pen.measureText(' ').width * (text.length - 1);
    while (width() > W * .84) pen.font = font(--size);
    let x = (W - width()) / 2; const y = H * (grade.captionY ?? (tall ? .72 : .9)); pen.lineJoin = 'round';
    pen.save(); if (age < 1) { const s = .72 + .28 * age + .16 * Math.sin(age * Math.PI); pen.translate(W / 2, y - size * .3); pen.scale(s, s); pen.translate(-W / 2, size * .3 - y); }
    text.forEach((w, n) => {
      pen.lineWidth = size * (TOY ? .34 : .2); pen.strokeStyle = TOY ? '#08080c' : 'rgba(12,8,24,.86)'; pen.shadowColor = 'rgba(0,0,0,.5)'; pen.shadowBlur = size * .25; pen.strokeText(w, x, y); pen.shadowBlur = 0;
      const now = group[n] === active; pen.fillStyle = TOY ? (T.captionColor || '#f3ff3d') : now ? (T.captionColor || '#ffd66b') : '#fffaf0'; pen.fillText(w, x, y); x += pen.measureText(w + ' ').width;
    }); pen.restore();
  }
  words.needsUpdate = true;
}

// ---------------------------------------------------------------- film
const film = await import('/film/scene.js');
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, W / H, .05, 60);
const grade = {};
const cuts = [];   // a scene pushes the times of cuts it makes inside a shot
const ctx = { scene, camera, T: clock, kit, THREE, renderer, grade, cuts };
const DEFAULT = { exposure: 1, bloom: .5, sat: 1.05, contrast: 1.06, vignette: .4, grain: .035, fringe: .0012, black: 0, flash: 0, ink: 0, ao: 1, captionY: null, overlay: null, focus: null, aperture: 0, haze: 0, air: null, sky: null, lift: [0, 0, 0], gain: [1, 1, 1] };
await document.fonts.ready;
const update = await film.default(ctx), dress = dresser(scene, style);

// The sky of the set as a small room of light around everything: surfaces mirror it softly and are lit from all of it, not by one flat colour.
const pmrem = kit.look.cel ? null : new THREE.PMREMGenerator(renderer), around = new THREE.Scene();
const vault = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, ground: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, from: { value: new THREE.Vector3() } },
  vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 at; uniform vec3 top, low, ground, sun, from; void main() { vec3 n = normalize(at); vec3 c = n.y > 0. ? mix(low, top, smoothstep(0., .7, n.y)) : mix(low * .6, ground * .7, smoothstep(0., .25, -n.y));
    c = mix(vec3(dot(c, vec3(.33))), c, .6); c += sun * 5. * smoothstep(.86, .97, dot(n, from)) + vec3(1.6) * smoothstep(.93, .99, n.y); gl_FragColor = vec4(c, 1.); }` }));
around.add(vault); let mirrored = '', mirror = null;
function mirrorSky(sky) {
  if (!pmrem) return; if (!sky) { scene.environment = null; return; }
  const u = vault.material.uniforms, key = [sky.top, sky.low, sky.ground, sky.sun, sky.from].map(v => v.toArray().map(x => x.toFixed(2)).join()).join('|');
  if (key !== mirrored) { mirrored = key; for (const k in u) u[k].value.copy(sky[k]); mirror?.dispose(); mirror = pmrem.fromScene(around, .03, .1, 20); }
  scene.environment = mirror.texture; scene.environmentIntensity = .34 * sky.strength;
}
/** The sun is not a point: every exposure of a picture takes it from a slightly different place, and shadows get softer the further they fall. */
let sun = null; const across = new THREE.Vector3(), upward = new THREE.Vector3(), aimed = new THREE.Vector3();
function softSun(n) {
  sun = null; scene.traverseVisible(o => { if (o.sun) sun = o; }); if (!sun || samples < 2 || kit.look.cel) return;
  aimed.copy(sun.position).sub(sun.target.position); const r = aimed.length() * .034 * Math.sqrt((n + .5) / samples), a = n * 2.39996; across.set(0, 1, 0).cross(aimed).normalize(); upward.copy(aimed).cross(across).normalize();
  sun.position.addScaledVector(across, Math.cos(a) * r).addScaledVector(upward, Math.sin(a) * r);
}

let before = -9;
function shoot(t, seed) {
  // After a cut the camera would aim at where a moving part was in the last picture: pose everything once first.
  if (Math.abs(t - before) > 1.5 / T.fps || clock.shotAt(t) !== clock.shotAt(before) || cuts.some(c => c > before && c <= t)) { Object.assign(grade, DEFAULT); update(t); scene.updateMatrixWorld(); }
  before = t; Object.assign(grade, DEFAULT);
  update(t); dress(); for (const k in style.grade || {}) grade[k] *= style.grade[k];
  mirrorSky(grade.sky); softSun(seed);
  scene.updateMatrixWorld(); camera.updateMatrixWorld();
  renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
  const u = lens.uniforms; u.image.value = main.texture; u.depth.value = main.depthTexture; u.near.value = camera.near; u.far.value = camera.far;
  const half = Math.tan(camera.fov * Math.PI / 360); u.tanHalf.value.set(half * camera.aspect, half); u.aperture.value = grade.aperture; u.ao.value = grade.ao; u.seed.value = seed;
  u.focusAt.value = grade.focus ? (Array.isArray(grade.focus) ? -new THREE.Vector3(...grade.focus).applyMatrix4(camera.matrixWorldInverse).z : grade.focus) : 3;
  const D = u.focusAt.value = Math.max(.2, u.focusAt.value), map = sun?.shadow.map?.texture; u.reach.value = kit.clamp(D * .28, .5, 6); u.haze.value = grade.air ? grade.haze : 0; if (grade.air) u.air.value.set(...grade.air); u.world.value.copy(camera.matrixWorld); u.beams.value = map ? .020 : 0;
  if (map) { u.sunMap.value = map; u.sunAt.value.copy(sun.shadow.matrix); u.sunny.value.set(...sun.color.toArray()).multiplyScalar(sun.intensity); u.toSun.value.copy(sun.position).sub(sun.target.position).normalize(); }
  draw(lens, focus);
}
function renderAt(t) {
  // Several exposures inside a 180-degree shutter: real motion blur, finer edges and shadows.
  let a = 0;
  for (let n = 0; n < samples; n++) {
    let u = t + (samples > 1 ? (n / samples - .25) * .5 / T.fps : 0);
    const cut = clock.shotAt(t), from = Math.max(cut.start, ...cuts.filter(c => c <= t)), to = Math.min(cut.end, ...cuts.filter(c => c > t)); u = kit.clamp(u, from, Math.max(from, to - 1e-4));
    if (style.step) { const rate = T.fps % style.step ? T.fps / 2 : style.step, k = Math.floor(t * rate + 1e-3); u = Math.max(from, k / rate); beat.value = k % 3; }   // stop motion: no blur, and every pose stands for two pictures
    if (samples > 1) camera.setViewOffset(W, H, (n * .618) % 1 - .5, (n * .382) % 1 - .5, W, H);
    shoot(u, n);
    add.uniforms.prev.value = sum[a].texture; add.uniforms.image.value = focus.texture; add.uniforms.weight.value = 1 / samples;
    if (!n) { renderer.setRenderTarget(sum[a]); renderer.setClearColor(0, 1); renderer.clear(); }
    draw(add, sum[1 - a]); a = 1 - a;
  }
  let from = sum[a].texture, w = W, h = H;
  mips.forEach(([x, y], n) => {
    shrink.uniforms.image.value = from; shrink.uniforms.px.value.set(1 / w, 1 / h); shrink.uniforms.first.value = n ? 0 : 1; draw(shrink, x); w = x.width; h = x.height;
    blur.uniforms.image.value = x.texture; blur.uniforms.dir.value.set(1 / w, 0); draw(blur, y); blur.uniforms.image.value = y.texture; blur.uniforms.dir.value.set(0, 1 / h); draw(blur, x); from = x.texture;
    finish.uniforms['b' + n].value = x.texture;
  });
  caption(t);
  const f = finish.uniforms; f.image.value = sum[a].texture; f.words.value = paper ? blank : words; f.t.value = Math.round(t * T.fps) % 997;
  for (const k of ['exposure', 'bloom', 'sat', 'contrast', 'vignette', 'grain', 'fringe', 'black', 'flash', 'ink']) f[k].value = grade[k];
  f.lift.value.set(...grade.lift); f.gain.value.set(...grade.gain);
  f.split.value = kit.look.cel ? 0 : 1; draw(finish, paper ? graded : null);
  if (paper) { const p = paper.uniforms; p.image.value = graded.texture; p.depth.value = main.depthTexture; p.words.value = words; p.near.value = camera.near; p.far.value = camera.far; draw(paper, null); }
}
window.flick = {
  duration: T.duration, frames: T.frames, fps: T.fps, width: W, height: H, renderAt, report: t => update.report ? update.report(t) : [], limbs: t => update.limbs?.(t),
  /** Render frame n and hand the picture to the render server. */
  async shootFrame(n, quality = .95) {
    renderAt(n / T.fps);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', quality));
    const reply = await fetch('/frame/' + n, { method: 'POST', body: blob }); if (!reply.ok) throw new Error('frame rejected');
  },
};
renderAt(+(query.get('t') || 0));
document.title = 'ready';
