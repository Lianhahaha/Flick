// Art styles. Each is a kind of figure (toy or soft), shaded round or in flat steps (cel), with a surface and a finish, so everything
// a film can do in one style it can do in all of them. `step` is how many pictures a second the puppets are moved, as in stop motion.
import * as THREE from 'three';

export const STYLES = {
  toy3d: { base: 'toy' }, storybook3d: { base: 'soft' }, cel2d: { base: 'toy', shade: 'cel', finish: 'cartoon', grade: { haze: 0, exposure: .74, sat: 1.12 } },
  clay: { base: 'toy', surface: 'clay', step: 12, grade: { bloom: .6, grain: .6, exposure: 1.06 } },
  bricks: { base: 'toy', surface: 'bricks', step: 12, grade: { bloom: .8 } },
  lowpoly: { base: 'toy', surface: 'facets', finish: 'lowpoly', step: 12, grade: { haze: 0, bloom: .5, grain: 0, vignette: .5, fringe: 0, aperture: 0 } },
  pixel: { base: 'toy', finish: 'pixel', step: 12, grade: { haze: 0, bloom: .4, grain: 0, vignette: 0, fringe: 0, aperture: 0, ao: .6 } },
  anime: { base: 'toy', shade: 'cel', ramp: [128, 255, 255], finish: 'anime', grade: { haze: 0, grain: .2, ao: .25, fringe: 0, bloom: .8, exposure: .62 } },
  vector: { base: 'toy', shade: 'cel', ramp: [176, 255, 255], finish: 'vector', grade: { haze: 0, grain: 0, ao: 0, fringe: 0, bloom: .15, vignette: 0, aperture: 0, exposure: .72 } },
  comic: { base: 'toy', shade: 'cel', ramp: [90, 190, 255], finish: 'comic', grade: { haze: 0, grain: 0, ao: .5, fringe: 0, bloom: .2, vignette: .3, aperture: 0, exposure: .66 } },
  watercolor: { base: 'toy', finish: 'watercolor', grade: { haze: .5, grain: 0, ao: .7, fringe: 0, bloom: .7, vignette: 0, aperture: 0 } },
};

// ---------------------------------------------------------------- surfaces
/** Changes from one picture to the next in stop motion: nobody puts clay back exactly as it was. */
export const beat = { value: 0 };
const NOISE = `
  float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + 1.), f.x), f.y), f.z); }`;
// height(p, n) in metres above the surface at p; tone(p, n) is what it does to the colour. Both fade out where they would be smaller than a pixel.
const SURFACE = {
  clay: { rough: .82, code: NOISE + `
    float height(vec3 p, vec3 n, float fw) { p += beat * .013; float big = n3(p * 13.) * .019 + n3(p * 34.) * .006;
      vec3 c = p * 9.; float pad = smoothstep(.56, .74, n3(c * .9 + 7.)), a = n3(floor(c * .5) + .5) * 6.28;
      float lines = sin((p.x * cos(a) + p.y * sin(a) + p.z * .6 + n3(p * 16.) * .035) * 1050.) * .00030 * pad * smoothstep(.0013, .0006, fw);
      return big * smoothstep(.09, .02, fw) + lines; }
    float tone(vec3 p, vec3 n, float fw) { return .86 + .26 * n3(p * 8. + beat * .01); }` },
  bricks: { rough: .32, code: `
    vec2 side(vec3 p, vec3 n) { vec3 a = abs(n); return a.y >= a.x && a.y >= a.z ? p.xz : a.x > a.z ? p.zy : p.xy; }
    float stud(vec2 q, float s, float fw) { float d = length(fract(q / s) - .5) * s; return smoothstep(.335 * s + max(fw, .06 * s), .335 * s - max(fw, .06 * s) * .4, d) * .16 * s; }
    float ring(vec2 q, float s, float fw) { float d = length(fract(q / s) - .5); vec2 b = q / s; b.x += 2. * mod(floor(b.y), 2.) ; float seam = min(abs(fract(b.y + .5) - .5), 4. * abs(fract(b.x / 4. + .5) - .5));
      return 1. - .34 * smoothstep(.10, .0, abs(d - .39)) - .22 * smoothstep(.06, .0, seam) + .05 * smoothstep(.3, .1, d); }
    #define LEVELS float l = max(0., log2(max(fw, 1e-6) / .0065) / 2.), k = smoothstep(.35, .9, fract(l)), s = .062 * pow(4., floor(l));
    float height(vec3 p, vec3 n, float fw) { LEVELS vec2 q = side(p, n); return mix(stud(q, s, fw), stud(q, s * 4., fw), k); }
    float tone(vec3 p, vec3 n, float fw) { LEVELS vec2 q = side(p, n); return mix(ring(q, s, fw), ring(q, s * 4., fw), k); }` },
};

/** Gives a material the surface of the style. Whatever else had been done to it stays. */
function dress(m, style) {
  if (!(m.isMeshStandardMaterial || m.isMeshToonMaterial) || m.transparent && m.map) return;   // a printed face stays a print
  const before = m.onBeforeCompile, kind = before.toString(), s = SURFACE[style.surface];
  if (s?.rough) { m.roughness = Math.min(m.roughness, s.rough); if (style.surface === 'clay') m.roughness = s.rough; }
  m.onBeforeCompile = (x, r) => {
    before.call(m, x, r);
    if (style.surface === 'facets') { // every point looks in the nearest of forty directions, so a round thing gets flat sides
      x.vertexShader = `vec3 facet(vec3 n) { vec3 best = n; float most = -1.; for (int i = 0; i < 40; i++) { float y = 1. - (float(i) + .5) / 20., r = sqrt(1. - y * y), a = float(i) * 2.399963; vec3 d = vec3(cos(a) * r, y, sin(a) * r); float k = dot(d, n); if (k > most) { most = k; best = d; } } vec3 q = abs(n); return max(q.x, max(q.y, q.z)) > .995 ? n : best; }
` + x.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = facet(normalize(objectNormal));');
      x.vertexShader = 'varying vec3 vSide, vPlace;\n' + x.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSide = objectNormal; vPlace = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));');
      x.fragmentShader = 'varying vec3 vSide, vPlace;\n' + x.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 a = abs(vSide); vec2 q = (a.y >= a.x && a.y >= a.z ? vPlace.xz : a.x > a.z ? vPlace.zy : vPlace.xy) / .16; vec2 i = floor(q), f = fract(q); float half_ = step(mod(i.x + i.y, 2.) > .5 ? f.x : 1. - f.x, f.y);
          float k = fract(sin(dot(i + half_ * 17.3, vec2(12.9898, 78.233))) * 43758.5453); diffuseColor.rgb *= .86 + .22 * k; }`);
      return;
    }
    x.uniforms.beat = beat;
    x.vertexShader = 'varying vec3 vAt, vOut;\n' + x.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { mat4 M = modelMatrix;
        #ifdef USE_INSTANCING
          M = modelMatrix * instanceMatrix;
        #endif
        vAt = position * vec3(length(M[0].xyz), length(M[1].xyz), length(M[2].xyz)); vOut = normal; }`);
    x.fragmentShader = `varying vec3 vAt, vOut; uniform float beat;\n${s.code}\n` + x.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dx = dFdx(vAt), dy = dFdy(vAt), n = normalize(vOut); float fw = max(length(dx), length(dy)), h = height(vAt, n, fw), hx = height(vAt + dx, n, fw) - h, hy = height(vAt + dy, n, fw) - h;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a);
          normal = normalize(abs(det) * normal - clamp(sign(det) * (hx * a + hy * b), -abs(det) * 1.4, abs(det) * 1.4)); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  { float fw = max(length(dFdx(vAt)), length(dFdy(vAt))); diffuseColor.rgb *= tone(vAt, normalize(vOut), fw); }');
  };
  m.customProgramCacheKey = () => style.surface + kind;
  m.needsUpdate = true;
}
/** Dresses whatever is new in the scene. */
export function dresser(scene, style) {
  const done = new WeakSet();
  return () => { if (style.surface) scene.traverse(o => { for (const m of [o.material].flat()) if (m && !done.has(m)) { done.add(m); dress(m, style); } }); };
}

// ---------------------------------------------------------------- finishes
const HELP = `
  float luma(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
  float z(vec2 u) { float d = texture2D(depth, u).r * 2. - 1.; return 2. * near * far / (far + near - d * (far - near)); }
  vec3 at(vec2 u) { return texture2D(image, clamp(u, 0., 1.)).rgb; }
  float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + 1.), f.x), f.y); }
  float bayer(vec2 p) { ivec2 q = ivec2(mod(p, 4.)); int i = q.x + q.y * 4; float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.); return m[i] / 16. - .47; }
  // How much of an edge runs here: where the depth jumps or folds, and where the colour changes. w is the width of the line in pixels of a 1080 picture.
  float edge(vec2 u, float w, float inner) { vec2 e = px * unit * w; float c = z(u), l = z(u - vec2(e.x, 0.)), r = z(u + vec2(e.x, 0.)), d = z(u - vec2(0., e.y)), t = z(u + vec2(0., e.y));
    float fold = (abs(l + r - 2. * c) + abs(d + t - 2. * c)) / c; vec3 a = at(u + e) - at(u - e), b = at(u + vec2(e.x, -e.y)) - at(u - vec2(e.x, -e.y));
    return c > far * .8 && min(min(l, r), min(d, t)) > far * .8 ? 0. : max(smoothstep(.018, .06, fold), inner * smoothstep(.22, .5, length(a) + length(b))); }`;
const FINISH = {
  pixel: `
    float n = floor(1920. / 7.); vec2 grid = size.y > size.x ? vec2(floor(n * size.x / size.y), n) : vec2(floor(n * 1.0 * size.x / size.y * .72), floor(n * .72)); vec2 cell = floor(uv_ * grid), u = (cell + .5) / grid;
    vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += at(u + (vec2(i & 1, i >> 1) - .5) * .5 / grid) * .25; float d = z(u), e = 0.;
    e = max(e, smoothstep(.07, .10, (z(u + vec2(0., 1.) / grid) - d) / d)); e = max(e, smoothstep(.07, .10, (z(u + vec2(1., 0.) / grid) - d) / d)); e = max(e, smoothstep(.07, .10, (z(u - vec2(1., 0.) / grid) - d) / d));
    c = mix(vec3(luma(c)), c, 1.3); { float m = max(.004, luma(c)), q = floor(clamp(m + bayer(cell) * .05, 0., 1.) * 11. + .5) / 11.; c = floor(c * q / m * 23. + .5) / 23.; } if (d < far * .8) c = mix(c, c * vec3(.34, .28, .46), e);`,
  lowpoly: `
    float n = 300.; vec2 grid = size.y > size.x ? vec2(floor(n * size.x / size.y), n) : vec2(n, floor(n * size.y / size.x)); vec2 cell = floor(uv_ * grid), u = (cell + .5) / grid;
    vec3 c = at(u); c = mix(vec3(luma(c)), c, 1.12); c = floor(clamp(c + bayer(cell) * .07, 0., 1.) * 15. + .5) / 15.;`,
  cartoon: `
    vec3 c = at(uv_); c = mix(c, vec3(.09, .06, .10), edge(uv_, 1.5, .35) * .95);`,
  anime: `
    vec3 c = at(uv_); float l = luma(c); c = mix(vec3(l), c, 1.28); c = mix(c * vec3(.86, .88, 1.16) + vec3(.015, .01, .05), c, smoothstep(.12, .5, l)); c += pow(max(0., l - .7) / .3, 2.) * vec3(.07, .05, .02);
    c = mix(c, vec3(.13, .08, .17), edge(uv_, .9, .45) * .85);`,
  vector: `
    vec3 c = vec3(0.); float sum = 0.; vec3 me = at(uv_); for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { vec3 s = at(uv_ + vec2(x, y) * px * unit * 1.6); float k = exp(-dot(s - me, s - me) * 60.); c += s * k; sum += k; } c /= sum;
    float l = max(.001, luma(c)), q = floor(l * 9. + .5) / 9.; q = mix(q, l, .25); c = mix(vec3(q), c * q / l, 1.3);`,
  comic: `
    vec3 c = at(uv_); float l = luma(c); c = mix(vec3(l), c, 1.4); { float m = max(.001, luma(c)), q = floor(m * 5. + .5) / 5.; c *= mix(m, q, .65) / m; } vec2 p = uv_ * size / unit; float a = .4; p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p / 9.;
    float dark = smoothstep(.62, .08, l), dot_ = smoothstep(.09, -.09, length(fract(p) - .5) - .66 * sqrt(dark * .62)); c = mix(c * 1.12 + .03, c * vec3(.50, .44, .62), dot_ * step(.02, dark)); c *= vec3(1.02, 1., .93);
    c = mix(c, vec3(.05, .04, .07), edge(uv_, 1.7, .8));`,
  watercolor: `
    vec2 p = uv_ * size / unit, wob = (vec2(soft(p / 34.), soft(p / 34. + 40.)) - .5) * px * unit * 7., u = uv_ + wob; vec3 best = vec3(0.); float low = 1e9;
    for (int k = 0; k < 4; k++) { vec2 s = vec2((k & 1) * 2 - 1, (k >> 1) * 2 - 1); vec3 m = vec3(0.), v = vec3(0.); for (int x = 0; x <= 4; x++) for (int y = 0; y <= 4; y++) { vec3 q = at(u + vec2(x, y) * s * px * unit * 1.7); m += q; v += q * q; } m /= 25.; v = v / 25. - m * m; float t = v.r + v.g + v.b; if (t < low) { low = t; best = m; } }
    vec3 c = best; float l = luma(c), wash = soft(p / 90.) * .6 + soft(p / 27.) * .4, paper = soft(p / 2.2) * .6 + soft(p / 5.) * .4; c = mix(vec3(l), c, 1.12); c = pow(c, vec3(.86)); c = mix(c, vec3(.99, .965, .91), .10 + .20 * wash * smoothstep(.1, .7, l));
    c *= 1. - .20 * smoothstep(.10, .34, length(at(u + px * unit * 3.) - at(u - px * unit * 3.))); c = mix(c, vec3(.30, .20, .17), edge(uv_ + wob * .5, 1., .25) * (.35 + .35 * soft(p / 14.))); c *= .94 + .10 * paper;
    vec2 q = min(uv_, 1. - uv_) * size / unit + (soft(p / 40.) - .5) * 34. + (soft(p / 11.) - .5) * 10.; c = mix(vec3(.985, .965, .92) * (.96 + .06 * paper), c, smoothstep(12., 26., min(q.x, q.y)));`,
};
/** The last pass of a style: `image` is the graded picture without its captions, which go on top untouched. */
export const finisher = (style, pass, size) => FINISH[style.finish] && pass({ image: null, depth: null, words: null, near: .1, far: 50, px: new THREE.Vector2(1 / size[0], 1 / size[1]), size: new THREE.Vector2(...size), unit: Math.min(...size) / 1080 }, `
  uniform sampler2D image, depth, words; uniform float near, far, unit; uniform vec2 px, size; ${HELP}
  void main() { ${FINISH[style.finish]} vec4 w = texture2D(words, uv_); gl_FragColor = vec4(mix(clamp(c, 0., 1.), w.rgb / max(w.a, 1e-4), w.a), 1.); }`);
