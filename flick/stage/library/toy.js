// The toy world: chunky plastic people with a printed face, sculpted hair and patterned clothes.
// The joints have the same names and places as in actor.js, so everything an actor can do works here too.
// Every face, haircut and outfit is drawn here; nothing is taken from a game or a toy brand.
import { THREE, paint, put, slab, texture, lerp, clamp, blink, random, noise, TAU } from '../kit.js';

const tint = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex(), css = c => '#' + new THREE.Color(c).getHexString(), SIDES = [[-1, 'L'], [1, 'R']];

/** Bones without a skin: every part is a box that hangs on one joint, the way a toy is built. */
function skeleton(bones) {
  const root = new THREE.Group(), bone = {};
  for (const [n, [parent, x, y, z]] of Object.entries(bones)) {
    const b = bone[n] = new THREE.Group(), o = parent ? bones[parent].slice(1) : [0, 0, 0];
    b.position.set(x - o[0], y - o[1], z - o[2]); b.home = b.position.clone(); b.name = n; b.rest = [x, y, z];
    (parent ? bone[parent] : root).add(b);
  }
  root.bone = bone;
  /** A box given in body space: centre and size. */
  root.box = (n, at, size, material, r = .008) => { const o = bone[n].rest; return put(bone[n], slab(...size, r, 2), material, at.map((x, i) => x - o[i])); };
  return root;
}

// R half a head, hip joint height, torso half width, deep half depth, arm and leg half widths
const PLANS = {
  adult: { R: .136, hip: .345, torso: .178, deep: .092, arm: .084, leg: .086, tall: 1.68 },
  teen: { R: .146, hip: .335, torso: .176, deep: .092, arm: .083, leg: .085, tall: 1.5 },
  child: { R: .168, hip: .295, torso: .176, deep: .096, arm: .082, leg: .085, tall: 1.18 },
  elder: { R: .144, hip: .325, torso: .178, deep: .098, arm: .083, leg: .086, tall: 1.55, stoop: .10 },
};

/** A rounded box whose texture is laid on in metres, so that a stripe runs on from the chest to the arm. */
export function block(w, h, d, r = .012, unit = .36) {
  const g = slab(w, h, d, r, 3), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const side = Math.abs(n.getX(i)) > Math.abs(n.getZ(i)); uv.setXY(i, (side ? p.getZ(i) : p.getX(i)) / unit + .5, p.getY(i) / unit + .5); }
  return g;
}
/** One lock of hair: a tapering, flattened horn along a curve. */
function lock(points, r, flat = .55, tip = .06) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), n = 14, m = 10, P = [], I = [], frames = curve.computeFrenetFrames(n, false), c = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { const u = i / n, k = r * Math.max(tip, Math.sin(Math.min(1, .28 + u * .5) * Math.PI) ** .7 * (1 - u ** 3)); curve.getPointAt(u, c); for (let j = 0; j < m; j++) { const a = j / m * TAU, N = frames.normals[i], B = frames.binormals[i], x = Math.cos(a) * k, y = Math.sin(a) * k * flat; P.push(c.x + B.x * x + N.x * y, c.y + B.y * x + N.y * y, c.z + B.z * x + N.z * y); if (i < n) { const q = i * m + j, s = i * m + (j + 1) % m; I.push(q, q + m, s, s, q + m, s + m); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------- cloth

const PRINTS = {
  plain: () => {},
  stripes: (x, w, h, b) => { x.fillStyle = b; for (let i = 0; i < 4; i++) x.fillRect(0, (i + .25) * h / 4, w, h / 8); },
  plaid: (x, w, h, b) => { x.fillStyle = b; for (let i = 0; i < 4; i++) { x.globalAlpha = .5; x.fillRect(0, i * h / 4, w, h / 9); x.fillRect(i * w / 4, 0, w / 9, h); x.globalAlpha = .9; x.fillRect(0, i * h / 4 + h / 6, w, 3); x.fillRect(i * w / 4 + w / 6, 0, 3, h); } },
  dots: (x, w, h, b) => { x.fillStyle = b; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc((i + .5 * (j % 2) + .25) * w / 4, (j + .5) * h / 4, w / 22, 0, TAU); x.fill(); } },
  knit: (x, w, h, b) => { x.strokeStyle = b; x.lineWidth = 5; x.globalAlpha = .55; for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo((i + .5) * w / 12, 0); x.lineTo((i + .5) * w / 12, h); x.stroke(); } },
  patches: (x, w, h, b) => { const r = random(5); x.fillStyle = b; for (let i = 0; i < 9; i++) { x.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, q = w * (.05 + r() * .06); x.lineTo((i % 3 + .5 + r() * .3) * w / 3 + Math.cos(a) * q, (Math.floor(i / 3) + .5) * h / 3 + Math.sin(a) * q); } x.fill(); } },
};
/** What each outfit is made of: the print, and what is drawn on the front of the chest. w and h are the canvas; ink is a darker shirt. */
const FRONTS = {
  tee: (x, w, h, c) => collar(x, w, h, c),
  hoodie: (x, w, h, c) => { x.fillStyle = c.dark; x.beginPath(); x.moveTo(w * .25, 0); x.quadraticCurveTo(w * .5, h * .30, w * .75, 0); x.fill(); x.fillStyle = c.skin; x.beginPath(); x.moveTo(w * .36, 0); x.quadraticCurveTo(w * .5, h * .15, w * .64, 0); x.fill(); x.strokeStyle = '#f7f3ea'; x.lineWidth = w * .022; x.lineCap = 'round'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(w * (.5 + s * .10), h * .16); x.lineTo(w * (.5 + s * .115), h * .44); x.stroke(); } x.strokeStyle = c.dark; x.lineWidth = w * .014; x.beginPath(); x.moveTo(w * .24, h * .97); x.lineTo(w * .32, h * .64); x.lineTo(w * .68, h * .64); x.lineTo(w * .76, h * .97); x.stroke(); },
  suit: (x, w, h, c) => { x.fillStyle = '#fbf8f0'; x.beginPath(); x.moveTo(w * .30, 0); x.lineTo(w * .5, h * .62); x.lineTo(w * .70, 0); x.fill(); x.fillStyle = c.trim; x.beginPath(); x.moveTo(w * .46, h * .03); x.lineTo(w * .54, h * .03); x.lineTo(w * .55, h * .42); x.lineTo(w * .5, h * .52); x.lineTo(w * .45, h * .42); x.fill(); x.fillStyle = c.light; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(w * (.5 + s * .20), 0); x.lineTo(w * (.5 + s * .33), h * .20); x.lineTo(w * (.5 + s * .22), h * .26); x.lineTo(w * .5, h * .64); x.fill(); } x.fillStyle = c.trim; for (const y of [.72, .86]) { x.beginPath(); x.arc(w * .5, h * y, w * .022, 0, TAU); x.fill(); } },
  coat: (x, w, h, c) => { collar(x, w, h, c); x.strokeStyle = c.dark; x.lineWidth = w * .02; x.beginPath(); x.moveTo(w * .5, h * .13); x.lineTo(w * .5, h); x.stroke(); x.fillStyle = c.trim; for (const y of [.26, .46, .66, .86]) { x.beginPath(); x.arc(w * .57, h * y, w * .026, 0, TAU); x.fill(); } for (const s of [-1, 1]) { x.strokeRect(w * (.5 + s * .29) - w * .10, h * .62, w * .20, h * .22); } },
  uniform: (x, w, h, c) => { FRONTS.coat(x, w, h, c); x.fillStyle = c.trim; x.fillRect(w * .16, h * .20, w * .20, h * .09); for (const s of [-1, 1]) x.fillRect(w * (.5 + s * .42) - w * .09, 0, w * .18, h * .06); },
  overalls: (x, w, h, c) => { x.fillStyle = c.trim; x.fillRect(w * .18, h * .40, w * .64, h * .6); for (const s of [-1, 1]) x.fillRect(w * (.5 + s * .24) - w * .065, 0, w * .13, h * .45); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 4; x.strokeRect(w * .33, h * .54, w * .34, h * .24); x.fillStyle = '#ffd75a'; for (const s of [-1, 1]) { x.beginPath(); x.arc(w * (.5 + s * .24), h * .45, w * .03, 0, TAU); x.fill(); } },
  robe: (x, w, h, c) => { x.fillStyle = c.skin; x.beginPath(); x.moveTo(w * .38, 0); x.lineTo(w * .5, h * .22); x.lineTo(w * .62, 0); x.fill(); x.strokeStyle = c.trim; x.lineWidth = w * .06; x.beginPath(); x.moveTo(w * .32, 0); x.lineTo(w * .60, h); x.moveTo(w * .68, 0); x.lineTo(w * .47, h * .42); x.stroke(); x.fillStyle = c.trim; x.fillRect(0, h * .80, w, h * .13); },
  vest: (x, w, h, c) => { x.fillStyle = '#fbf6ea'; x.beginPath(); x.moveTo(w * .28, 0); x.lineTo(w * .40, h); x.lineTo(w * .60, h); x.lineTo(w * .72, 0); x.fill(); x.fillStyle = c.trim; for (const y of [.3, .52, .74]) { x.beginPath(); x.arc(w * .5, h * y, w * .02, 0, TAU); x.fill(); } },
  jersey: (x, w, h, c, o) => { collar(x, w, h, c); x.fillStyle = c.trim; x.font = `900 ${h * .52}px "Baloo 2", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(o.number ?? 7).slice(0, 2), w * .5, h * .58); },
  dress: (x, w, h, c) => { collar(x, w, h, c); x.fillStyle = c.trim; x.fillRect(0, h * .86, w, h * .14); },
};
function collar(x, w, h, c) { x.fillStyle = c.dark; x.beginPath(); x.moveTo(w * .32, 0); x.quadraticCurveTo(w * .5, h * .21, w * .68, 0); x.fill(); x.fillStyle = c.skin; x.beginPath(); x.moveTo(w * .36, 0); x.quadraticCurveTo(w * .5, h * .155, w * .64, 0); x.fill(); }
export const OUTFITS = Object.keys(FRONTS), PRINT_NAMES = Object.keys(PRINTS);

const kept = new Map();
export function cloth(color, print = 'plain', second = null) {
  const key = [color, print, second].join(); if (kept.has(key)) return kept.get(key); if (!PRINTS[print]) throw new Error(`unknown print "${print}"; there are: ${PRINT_NAMES.join(', ')}`);
  const m = print === 'plain' ? paint(color, { rough: .82 }) : paint(0xffffff, { rough: .82, map: texture(256, 256, (x, w, h) => { x.fillStyle = css(color); x.fillRect(0, 0, w, h); PRINTS[print](x, w, h, css(second ?? tint(color, .55))); }, [1, 1]) });
  kept.set(key, m); return m;
}

// ---------------------------------------------------------------- the printed face

const PX = 512;
/** A few bold shapes that snap from one feeling to the next. All of it comes from the numbers in FEEL. */
function face(rig, F, o) {
  const { R } = F, c = o.colors || {}, skin = o.skin, size = 1.92, g = new THREE.Group(), board = document.createElement('canvas'); board.width = board.height = PX;
  g.position.set(...F.at); rig.bone.head.add(g); rig.face = g; rig.headAt = F; rig.eyes = []; rig.brows = [];
  const pen = board.getContext('2d'), map = new THREE.CanvasTexture(board); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const m = paint(0xffffff, { map, rough: .6 }); m.transparent = true; m.depthWrite = false;
  put(g, new THREE.PlaneGeometry(R * size, R * size), m, [0, 0, F.flat + R * .010]).castShadow = false;
  const ink = '#20130f', brow = css(c.brows ?? (o.hair === 'bald' ? 0x3a2418 : tint(c.hair ?? 0x3a2418, .72))), iris = c.eyes === undefined ? null : css(c.eyes), pale = o.pale === true;
  const S = PX / size, X = x => PX / 2 + x * S, Y = y => PX / 2 - y * S, eyeY = .06, eyeX = .36, mouthY = -.42, fem = FEMALE(o), lip = fem ? css(c.lips ?? (o.is === 'woman' && o.age !== 'elder' ? 0xb5303f : 0x9c4044)) : ink;
  const line = (pts, width, color) => { pen.strokeStyle = color; pen.lineWidth = width * S; pen.lineCap = pen.lineJoin = 'round'; pen.beginPath(); pts.forEach(([x, y], i) => pen[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); pen.stroke(); };
  const oval = (x, y, rx, ry, color) => { pen.fillStyle = color; pen.beginPath(); pen.ellipse(X(x), Y(y), Math.max(0, rx) * S, Math.max(0, ry) * S, 0, 0, TAU); pen.fill(); };
  const drop = (x, y, r) => { pen.fillStyle = '#8fe3ff'; pen.strokeStyle = 'rgba(30,110,170,.65)'; pen.lineWidth = .018 * S; pen.beginPath(); pen.moveTo(X(x), Y(y + r * 2.2)); pen.quadraticCurveTo(X(x + r * 1.5), Y(y - r * .2), X(x), Y(y - r)); pen.quadraticCurveTo(X(x - r * 1.5), Y(y - r * .2), X(x), Y(y + r * 2.2)); pen.fill(); pen.stroke(); };

  const lash = (s, x, y, rise) => { for (const [a, b, l] of [[0, 0, .115], [-.045, .035, .10]]) line([[x + s * a, y + b * (rise < 0 ? -1 : 1)], [x + s * (a + l), y + b * (rise < 0 ? -1 : 1) + rise * .11]], .036, ink); };
  function eye(s, f, lids, look) {
    const x = s * eyeX + look[0] * .045, y = eyeY + look[1] * .04, happy = f.smile > .6 && f.squint > .36, wide = f.open > 1.09 || pale;
    if (lids < .22 || happy) { const up = happy || f.smile > .3 ? 1 : -1; line(Array.from({ length: 13 }, (_, i) => { const u = i / 6 - 1; return [s * eyeX + u * .135, eyeY - .02 + up * (1 - u * u) * .11 - (up > 0 ? .02 : -.02)]; }), .062, ink); if (fem) lash(s, s * eyeX + s * .12, eyeY - .02, up > 0 ? .4 : -.5); return; }
    const w = (wide ? .175 : .105) * (fem ? 1.12 : 1), h = (wide ? .205 : .165) * (fem ? 1.08 : 1); pen.save();
    // The lid: a straight cut, which slopes in for anger and out for sadness.
    const cut = wide ? 1.3 : clamp(lids * 1.12, .3, 1.3), inner = -s, slope = clamp(f.slant * 2.6, -.9, .8) * h * .85, lidAt = y - h + 2 * h * cut, under = clamp(f.squint - .12, 0, .6) * h * 1.1;
    pen.beginPath(); pen.moveTo(X(x - w * 1.4), Y(lidAt + slope * (inner < 0 ? 1 : -1))); pen.lineTo(X(x + w * 1.4), Y(lidAt + slope * (inner < 0 ? -1 : 1))); pen.lineTo(X(x + w * 1.4), Y(y - h * 1.2 + under)); pen.lineTo(X(x - w * 1.4), Y(y - h * 1.2 + under)); pen.closePath(); pen.clip();
    if (wide) { oval(x, y, w, h, ink); oval(x, y, w - .024, h - .024, '#fffdf8'); if (!pale) { const r = lerp(.035, .085, clamp((f.pupil - .2) / .5)); oval(x + look[0] * .05, y + look[1] * .06, r, r * 1.1, ink); } else oval(x, y, .026, .026, '#9fb0a8'); }
    else { oval(x, y, w, h, ink); if (iris) oval(x, y - h * .22, w * .72, h * .60, iris); oval(x, y, w * (iris ? .5 : 0), h * (iris ? .55 : 0), ink); oval(x - w * .30, y + h * .42, w * .36, h * .30, '#fff'); oval(x + w * .32, y - h * .42, w * .18, h * .14, 'rgba(255,255,255,.8)'); if (f.tear > .2) oval(x, y - h * .72, w * .8, h * .26, 'rgba(150,225,255,.85)'); }
    pen.restore();
    if (fem) { const top = Math.min(y + h * .62, lidAt - .01); lash(s, x + s * w * (top > y + h * .4 ? .74 : .95), top, .75); line([[x - s * w * .55, Math.min(y + h * .93, lidAt)], [x + s * w * .3, Math.min(y + h * .97, lidAt)], [x + s * w * .86, top]], .036, ink); }
    if (!wide && (cut < .95 || Math.abs(slope) > h * .25)) line([[x - w * 1.06, Math.min(y + h, lidAt) + slope * (inner < 0 ? 1 : -1) * .75], [x + w * 1.06, Math.min(y + h, lidAt) + slope * (inner < 0 ? -1 : 1) * .75]], .034, ink);
  }
  function mouth(f, open, shape, t, round = { E: .55, F: .9 }[shape] || 0) {
    const worry = f.shiver > .2 || (f.smile < -.05 && f.tilt > .32) || f.tear > .5, w = .25 * (o.mouthSize ?? 1) * (1 + .40 * Math.max(0, f.smile)) * lerp(1, .55, round), skew = f.skew * .10;
    if (open < .06) {
      if (worry) line(Array.from({ length: 25 }, (_, i) => { const u = i / 12 - 1; return [u * w * .92, mouthY + .034 * Math.sin(u * 8.2 + (f.shiver > .5 ? t * 22 : 0)) - .02 * u * u]; }), .058, lip);
      else line(Array.from({ length: 13 }, (_, i) => { const u = i / 6 - 1; return [u * w, mouthY + f.smile * .15 * (u * u * 1.3 - .4) + skew * u]; }), fem ? .064 : .056, lip);
      return;
    }
    // Happy, the mouth hangs from a level lip like a bowl; the worse it gets the more it is an arch with its corners down, and surprise makes it narrow.
    const h = open * .40, sour = clamp(-f.smile * 1.7, 0, 1), W = w * (1 - .8 * Math.min(.4, f.gape || 0)), bow = u => (1 - Math.abs(u) ** (round > .4 ? 2 : 2.6)) ** .5, base = mouthY + .05 - sour * h * .42;
    const top = u => base + Math.max(0, f.smile) * .10 * (u * u - .3) + skew * u + sour * h * .72 * bow(u), low = u => base + Math.max(0, f.smile) * .10 * (u * u - .3) + skew * u - h * ((1 - sour) * bow(u) + sour * .28 * (1 - u * u)) - .02;
    pen.save(); pen.beginPath(); for (let i = 0; i <= 24; i++) { const u = i / 12 - 1; pen[i ? 'lineTo' : 'moveTo'](X(u * W), Y(top(u))); } for (let i = 24; i >= 0; i--) { const u = i / 12 - 1; pen.lineTo(X(u * W), Y(low(u))); } pen.closePath();
    pen.fillStyle = '#5a1018'; pen.fill(); pen.lineWidth = .046 * S; pen.lineJoin = 'round'; pen.strokeStyle = lip; pen.stroke(); pen.clip(); if (open > .22) oval(0, low(0) + h * .02, w * .62, h * .34, '#f0737c'); if (open > .14 && round < .7) { pen.fillStyle = '#fffaf2'; pen.fillRect(X(-w), Y(top(0) + .06), w * 2 * S, (.06 + ({ B: .75, G: 1 }[shape] ? h * { B: .75, G: 1 }[shape] : Math.min(.075, h * .28))) * S); } pen.restore();
  }
  let drawn = '';
  rig.express = (f, { t = 0, gaze = [0, 0], mouth: mm = { open: 0, shape: 'X' }, seed = 0, shut = 0 } = {}) => {
    const lids = f.open * blink(t, seed) * (1 - shut), speaking = mm.open > .02, open = Math.max(mm.open * 1.05, speaking ? 0 : (f.gape || 0) * 3), look = [clamp(gaze[0] / .5, -1, 1), clamp(gaze[1] / .5, -1, 1)], busy = f.tear > .3 || f.shiver > .2;
    const key = [lids, open, mm.shape, mm.round, ...look, f.open, f.squint, f.slant, f.pupil, f.brow, f.tilt, f.smile, f.tear, f.shiver, f.skew, busy ? t : 0].map(x => typeof x === 'number' ? x.toFixed(2 + (busy ? 1 : 0)) : x).join(); if (key === drawn) return; drawn = key;
    pen.clearRect(0, 0, PX, PX); const blush = clamp(.12 + .5 * Math.max(0, f.smile) + .25 * f.tear, 0, .6) * (pale ? 0 : 1);
    for (const s of [-1, 1]) { pen.globalAlpha = blush; oval(s * .60, -.20, .15, .095, css(o.blush ?? new THREE.Color(skin).lerp(new THREE.Color(0xff4a4a), .6).getHex())); pen.globalAlpha = 1; eye(s, f, lids, look); }
    if (!pale || f.brow) for (const s of [-1, 1]) { const x = s * eyeX, y = eyeY + .30 + .15 * f.brow + (f.open > 1.09 ? .06 : 0), tilt = clamp(f.tilt, -.8, .8) * .20, inner = -s; line([[x + inner * .16, y + tilt], [x, y + .025], [x - inner * .16, y - tilt * .8]], fem ? .048 : .074, brow); }
    mouth(f, open, mm.shape, t, mm.round); rig.chew?.(open);
    if (o.freckles) for (const s of [-1, 1]) for (const [a, b] of [[.52, -.10], [.62, -.15], [.70, -.08]]) oval(s * a, b, .02, .02, css(tint(skin, .68)));
    if (o.wrinkles || o.age === 'elder') for (const s of [-1, 1]) line([[s * .56, -.26], [s * .50, -.36]], .022, css(tint(skin, .72)));
    if (f.tear > .5) for (const s of [-1, 1]) { const w = .05; pen.fillStyle = '#7fe0ff'; pen.beginPath(); pen.moveTo(X(s * eyeX - w), Y(eyeY - .12)); for (let i = 0; i <= 8; i++) pen.lineTo(X(s * eyeX - w * (1 + .25 * Math.sin(i * 1.4 - t * 9))), Y(eyeY - .12 - i * .098)); for (let i = 8; i >= 0; i--) pen.lineTo(X(s * eyeX + w * (1 + .25 * Math.sin(i * 1.4 - t * 9 + 1))), Y(eyeY - .12 - i * .098)); pen.fill(); }
    else if (f.tear > .15) { const u = (t * .5) % 1; drop(-eyeX - .02, lerp(eyeY - .20, -.62, u * u), .055); }
    if (f.shiver > .3) drop(.70, .50 - .22 * ((t * .6) % 1), .075);
    map.needsUpdate = true;
  };
  rig.talk = open => rig.express({ open: 1, squint: 0, slant: 0, pupil: .46, brow: 0, tilt: 0, smile: 0, tear: 0, shiver: 0, skew: 0, gape: 0 }, { mouth: { open, shape: 'D' } });
}

// ---------------------------------------------------------------- body

/** Whoever is a girl or a woman reads as one at a glance: lashes, finer brows, coloured lips, hair that falls round the face. */
const FEMALE = o => o.is === 'girl' || o.is === 'woman', SOFT = ['long', 'bob', 'braids', 'ponytail', 'bun', 'pigtails'], soft = o => FEMALE(o) || (!o.is && SOFT.includes(o.hair));

export function toyActor(o) {
  const P = { ...PLANS[o.age in PLANS ? o.age : 'adult'] }, c = o.colors || {}, wide = o.build === 'round' ? 1.24 : o.build === 'thin' ? .86 : 1; if (FEMALE(o) && o.build !== 'round') { P.torso *= .92; P.arm *= .90; P.leg *= .94; } P.torso *= wide; if (o.build === 'round') { P.deep *= 1.28; P.arm *= 1.13; }   // big people are broad and square, never a ball stuck on a shirt
  const { R, hip, torso: W, deep: D, arm: A, leg: L } = P, skin = o.pale ? c.skin ?? 0x9fb3ab : c.skin ?? 0xf6c79b, top = c.top ?? 0xd8322f, low = c.bottom ?? 0x34466b, shoe = c.shoes ?? 0xf4f1ea, trim = c.trim ?? 0xffd24a, outfit = o.outfit ?? 'tee', skirt = o.skirt || outfit === 'dress' || outfit === 'robe';
  if (!FRONTS[outfit]) throw new Error(`unknown outfit "${outfit}"; there are: ${OUTFITS.join(', ')}`);
  const headY = 1 - R * 1.02, neck = headY - R * .96, sh = neck - A * .92, chest = lerp(hip, neck, .20), reachOf = (sh - hip) * 1.02 + .045, X = W * .5, S = W + A * 1.02;
  const bones = { hips: [null, 0, hip, 0], chest: ['hips', 0, chest, 0], head: ['chest', 0, neck, 0] };
  for (const [s, n] of SIDES) Object.assign(bones, { ['arm' + n]: ['chest', s * S, sh, 0], ['fore' + n]: ['arm' + n, s * S, sh - reachOf * .49, -.003], ['hand' + n]: ['fore' + n, s * S, sh - reachOf * .95, .006], ['leg' + n]: ['hips', s * X, hip, 0], ['shin' + n]: ['leg' + n, s * X, hip * .52, .004], ['foot' + n]: ['shin' + n, s * X, hip * .16, 0] });
  const rig = skeleton(bones); rig.tall = o.height || P.tall; rig.scale.setScalar(rig.tall);
  const box = (bone, at, size, m, r = .013) => { const b = rig.bone[bone].rest; return put(rig.bone[bone], block(...size, r), m, at.map((x, i) => x - b[i])); }, flesh = paint(skin, { rough: .62 }), shirt = cloth(top, o.print ?? { hoodie: 'plain' }[outfit] ?? 'plain', c.top2 ?? null), trousers = cloth(low), boots = paint(shoe, { rough: .5 }), bare = o.sleeves === 'short' || (outfit === 'tee' && o.sleeves !== 'long') || outfit === 'jersey', sleeve = outfit === 'vest' || (outfit === 'overalls') ? cloth(c.sleeve ?? (outfit === 'vest' ? 0xfbf6ea : top), outfit === 'overalls' ? o.print ?? 'plain' : 'plain', c.top2 ?? null) : shirt;

  // Two pieces of torso, so that the back can bend; the lower one slides inside the upper one.
  box('chest', [0, (chest - .015 + neck) / 2, 0], [W * 2, neck - chest + .015, D * 2], shirt, .016); box('hips', [0, (hip - .005 + chest + .03) / 2, 0], [W * 1.96, chest - hip + .035, D * 1.88], shirt, .010);
  const high = neck - chest + .015, art = { dark: css(tint(top, .60)), light: css(tint(top, 1.18)), skin: css(skin), trim: css(trim) }, front = paint(0xffffff, { rough: .82, map: texture(384, Math.round(384 * high / (W * 2)), (x, w, h) => FRONTS[outfit](x, w, h, art, o)) }); front.transparent = true; front.depthWrite = false; put(rig.bone.chest, new THREE.PlaneGeometry(W * 1.95, high * .985), front, [0, (chest - .015 + neck) / 2 - chest, D + .0022]).castShadow = false;
  if (o.build === 'round' && ['tee', 'coat', 'jersey'].includes(outfit)) { const strap = paint(c.belt ?? 0x4a2f22, { rough: .55 }), clip = paint(0xe9c45c, { rough: .3, metal: .6 }), low2 = hip + .03;   // braces, front and back
    for (const s of [-1, 1]) { const x = s * W * .56; for (const z of [1, -1]) { box('chest', [x, (chest + neck) / 2, z * (D + .004)], [W * .19, neck - chest + .008, .012], strap, .004); box('hips', [x, (low2 + chest) / 2, z * (D * .94 + .005)], [W * .19, chest - low2 + .02, .012], strap, .004); } box('chest', [x, neck + .003, 0], [W * .19, .011, D * 2 + .02], strap, .004); box('hips', [x, low2 + .034, D * .94 + .012], [W * .25, .024, .008], clip, .003); } }
  box('hips', [0, hip + .002, 0], [W * 2.01, .05, D * 2.01], trousers, .008); if (outfit !== 'robe' && !skirt) { box('hips', [0, hip + .028, 0], [W * 2.03, .022, D * 2.04], paint(c.belt ?? 0x2b2024, { rough: .5 }), .005); box('hips', [0, hip + .028, D * 1.03], o.build === 'round' ? [.062, .036, .010] : [.044, .030, .008], paint(0xe9c45c, { rough: .3, metal: .6 }), .004); }
  if (skirt) { const long = outfit === 'robe' ? hip * .82 : hip * .55, g = new THREE.CylinderGeometry(1, outfit === 'robe' ? 1.16 : 1.34, long, 4, 1).rotateY(Math.PI / 4).toNonIndexed(); g.computeVertexNormals(); put(rig.bone.hips, g, outfit === 'robe' ? shirt : cloth(c.skirt ?? top, o.print ?? 'plain', c.top2 ?? null), [0, -long / 2 + .035, 0]).scale.set(W * 1.46, 1, D * 1.62); }
  for (const [s, n] of SIDES) {
    const elbow = sh - reachOf * .49, wrist = sh - reachOf * .92, end = wrist - A * .92, knee = hip * .52, x = s * S, up = sh + A * .92, leg = skirt && outfit !== 'robe' ? flesh : trousers;
    box('arm' + n, [x, (up + elbow - A * .45) / 2, 0], [A * 2, up - elbow + A * .45, A * 2.06], sleeve); box('fore' + n, [x, (elbow + A * .5 + wrist) / 2, 0], [A * 1.955, elbow + A * .5 - wrist, A * 2.01], bare ? flesh : sleeve, .010);
    if (!bare) box('fore' + n, [x, wrist + A * .10, 0], [A * 2.05, A * .26, A * 2.12], outfit === 'suit' ? cloth(0xfbf8f0) : ['uniform', 'robe', 'coat'].includes(outfit) ? cloth(trim) : cloth(tint(top, .72)), .005);
    const hand = new THREE.Group(); rig.bone['hand' + n].add(hand); (rig.hands ||= {})[n] = hand; put(hand, block(A * 1.94, wrist - end, A * 2.0, .016), c.hands ? paint(c.hands) : flesh, [0, (wrist + end) / 2 - rig.bone['hand' + n].rest[1], -.006]); hand.curl = () => {};
    box('leg' + n, [s * X, (hip + knee - L * .4) / 2, 0], [L * 1.99 * wide, hip - knee + L * .4, D * 1.92], leg, .008); box('shin' + n, [s * X, (knee + L * .35 + hip * .10) / 2, 0], [L * 1.96 * wide, knee + L * .35 - hip * .10, D * 1.88], leg, .010);
    box('foot' + n, [s * X, hip * .095, D * .10], [L * 2.03 * wide, hip * .19, D * 2.24], boots, .012); box('foot' + n, [s * X, hip * .022, D * .10], [L * 2.07 * wide, hip * .044, D * 2.30], paint(tint(shoe, .66), { rough: .9 }), .004);
  }
  const deep = R * .92; put(rig.bone.head, slab(R * 1.94, R * 1.92, deep * 2, R * .30, 6), flesh, [0, headY - neck, 0]);
  const F = { bone: 'head', at: [0, headY - neck, 0], r: [R, R, deep], R, flat: deep }; face(rig, F, { ...o, skin }); hairAndHats(rig, F, { ...o, skin, W, D, S, A, chest, neck, hip });
  rig.plan = { ...P, torso: D * 1.12, A: reachOf, limb: A * .62, wide: S * .98, legX: X, sh, neck, headY, chest, kind: 'person', spread: .035, pole: [.22, -.6, -.8], snug: .84, ribs: W * .62 }; return rig;
}

// ---------------------------------------------------------------- hair, hats, things to wear

function hairAndHats(rig, F, o) {
  const { R } = F, c = o.colors || {}, color = c.hair ?? 0x5a2f1c, g = rig.face, style = o.hair ?? 'short', wear = [].concat(o.wear || []), hats = ['cap', 'beanie', 'tophat', 'chef', 'hardhat', 'crown', 'turban', 'helmet', 'hood', 'bucket'], covered = wear.some(w => hats.includes(w) && w !== 'crown');
  const tones = [1, .86, 1.16].map(k => paint(tint(color, k), { rough: .48 })), on = (at, size, m, r = .1, turn) => put(g, slab(...size.map(x => x * R), r * R, 4), m, at.map(x => x * R), turn), horn = (pts, r, i = 0, flat = .6) => put(g, lock(pts.map(p => p.map(x => x * R)), r * R, flat), tones[i % 3]), orb = (at, r, m, squash = [1, 1, 1]) => { const b = put(g, new THREE.SphereGeometry(r * R, 20, 14), m, at.map(x => x * R)); b.scale.set(...squash); return b; };
  const rnd = random(o.seed ?? 6);
  if (style !== 'bald') {
    const cap = () => { on([0, covered ? .72 : .86, -.10], [2.10, covered ? .30 : .62, 1.98], tones[0], .26); on([0, .30, -.80], [2.08, 1.36, .44], tones[0], .20); for (const s of [-1, 1]) on([s * .98, .44, -.34], [.20, .92, 1.10], tones[0], .09); };
    if (style === 'afro') { const m = tones[0]; orb([0, .86, -.22], 1.42, m, [1, .92, .92]); for (let i = 0; i < 26; i++) { const a = rnd() * TAU, v = rnd() * 1.2 - .1, q = Math.sqrt(Math.max(0, 1 - v * v * .6)); orb([Math.cos(a) * 1.30 * q, .86 + v * 1.12, -.22 + Math.sin(a) * 1.16 * q - (Math.sin(a) > .3 && v < .3 ? .5 : 0)], .36, tones[i % 3]); } }
    else if (style === 'curly') { cap(); if (!covered) for (let i = 0; i < 30; i++) { const a = i / 30 * TAU * 2.4, q = i < 15 ? 1.0 : .6; orb([Math.cos(a) * q * .98, 1.02 + (i < 15 ? .06 : .30) + rnd() * .1, Math.sin(a) * q * .92], .30, tones[i % 3]); } }
    else if (style === 'spiky') { cap(); if (!covered) for (let i = 0; i < 17; i++) { const x = (i % 6 - 2.5) * .36, z = .80 - Math.floor(i / 6) * .72; horn([[x, .84, z], [x * 1.12, 1.34, z + .10], [x * 1.34 + .14, 1.72 + rnd() * .30, z + .24]], .34, i, .75); } }
    else if (style === 'mohawk') { on([0, .80, -.1], [2.02, .50, 1.92], tones[1], .24); for (let i = 0; i < 7; i++) { const z = .86 - i * .30; horn([[0, .86, z], [0, 1.50, z - .02], [0, 1.94 - Math.abs(i - 2) * .07, z - .26]], .34, i, .6); } }
    else {
      cap();
      if (soft(o)) { // parted, lying smooth over the brow and falling past the cheeks; a tuft on top is what makes a boy of everybody
        if (!covered) { for (let i = 0; i < 5; i++) horn([[.30, 1.16, .62 - i * .06], [.02 - i * .16, 1.17 - i * .015, .99], [-.52 - i * .11, .92 - i * .05, 1.05 - i * .03], [-1.05, .46 - i * .10, .84 - i * .05]], .33, i, .42); for (let i = 0; i < 3; i++) horn([[.28, 1.16, .62 - i * .08], [.60 + i * .08, 1.10, .98], [.92 + i * .04, .82 - i * .06, .96 - i * .04], [1.06, .42 - i * .10, .80 - i * .05]], .32, i + 1, .42); on([0, 1.04, -.12], [2.02, .42, 1.86], tones[2], .21); }
        if (!['short', 'swoop'].includes(style)) for (const s of [-1, 1]) horn([[s * 1.0, .80, .62], [s * 1.12, .25, .78], [s * 1.10, -.35, .76], [s * .98, -.86, .74]], .26, s > 0 ? 0 : 1, .62);
        else for (const s of [-1, 1]) horn([[s * 1.0, .80, .50], [s * 1.14, .2, .62], [s * 1.10, -.30, .66], [s * .92, -.58, .78]], .30, s > 0 ? 0 : 1, .6);
      } else if (!covered) { for (let i = 0; i < 6; i++) { const x = -.92 + i * .33; horn([[x + .22, 1.10, .30], [x - .02, 1.12, .92], [x - .24, .74, 1.02], [x - .40, .52 + (i % 2) * .08, .96]], .34, i, .5); } for (let i = 0; i < 5; i++) { const x = -.7 + i * .36; horn([[x + .3, 1.06, .62], [x + .1, 1.38, .10], [x - .18, 1.24, -.72]], .36, i + 1, .55); } if (style === 'swoop') for (let i = 0; i < 4; i++) horn([[-.7 + i * .2, 1.06, .7], [-.1 + i * .3, 1.56 + i * .06, .80], [.72 + i * .22, 1.50 + i * .10, .50], [1.16 + i * .12, 1.20 + i * .2, .24]], .40, i, .55); } else if (!wear.includes('hood')) for (const s of [-1, 1]) horn([[s * .3, .74, .94], [s * .78, .62, 1.0], [s * .98, .26, .92]], .20, 0, .5);
      const drop = { long: 2.7, bob: 1.35, braids: .5 }[style];
      if (drop) { on([0, .70 - drop / 2, -.92], [2.14, drop, .46], tones[0], .20); for (const s of [-1, 1]) { horn([[s * .94, .84, .60], [s * 1.12, .2, .74], [s * 1.10, .62 - drop * .62, .70], [s * .92, .60 - drop * .82, .72]], .30, 1, .6); on([s * 1.02, .64 - drop * .42, -.24], [.26, drop * .88, 1.20], tones[0], .11); } }
      if (style === 'ponytail') { orb([0, .62, -1.12], .32, paint(c.band ?? c.top ?? 0xe0483f)); horn(soft(o) ? [[0, .80, -1.10], [.62, 1.02, -1.50], [1.42, .10, -1.34], [1.50, -1.20, -.92]] : [[0, .66, -1.12], [0, .50, -1.72], [0, -.40, -1.86], [0, -1.30, -1.50]], .56, 2, .7); }
      if (style === 'bun') { const y = covered ? .55 : 1.58, z = covered ? -1.30 : -.30; orb([0, y, z], .60, tones[2]); orb([.10, y + .12, z + .08], .50, tones[0]); orb([0, covered ? .5 : 1.22, covered ? -1.05 : z], .44, paint(c.band ?? c.trim ?? 0xe0483f), [1.05, .35, 1.05]); }
      if (style === 'pigtails' || style === 'braids') for (const s of [-1, 1]) { orb([s * 1.10, .52, -.20], .22, paint(c.band ?? 0xffd24a)); horn([[s * 1.10, .52, -.20], [s * 1.62, .20, -.10], [s * 1.54, -.72, .10], [s * 1.36, -1.20, .20]], .40, s > 0 ? 1 : 2, .8); }
    }
  }
  // A beard hangs from the jaw: it goes down with every word, and the moustache a little up, or nobody would see who is talking.
  const jaw = new THREE.Group(), lip = new THREE.Group(); g.add(jaw, lip); if (o.beard || o.moustache) rig.chew = open => { jaw.position.y = -.44 * R * open; lip.position.y = .13 * R * Math.min(1, open * 1.6); };
  if (o.beard) { const b = paint(c.beard ?? color, { rough: .6 }); jaw.add(on([0, -.78, .16], [1.98, .66, 1.80], b, .22)); for (const s of [-1, 1]) on([s * .92, -.18, .10], [.22, .98, 1.50], b, .10); for (let i = 0; i < 5; i++) put(jaw, lock([[(i - 2) * .34, -.76, .96], [(i - 2) * .36, -1.16, 1.06], [(i - 2) * .30, -1.52, .90]].map(p => p.map(x => x * R)), .30 * R, .6), b); }
  if (o.moustache || o.beard) for (const s of [-1, 1]) put(lip, lock([[-s * .06, -.24, 1.0], [s * .28, -.20, 1.05], [s * .60, -.32, 1.02], [s * .78, -.14, .98]].map(p => p.map(x => x * R)), .21 * R, 1), paint(c.beard ?? tint(color, .9), { rough: .6 }));
  const hat = paint(c.hat ?? 0x2f9e4f, { rough: .7 }), trim = paint(c.trim ?? 0xffd24a, { rough: .5 }), dome = (r, y, squash, m, cut = .5) => { const d = put(g, new THREE.SphereGeometry(r * R, 36, 18, 0, TAU, 0, Math.PI * cut), m, [0, y * R, -.04 * R]); d.scale.set(...squash); return d; }, disc = (a, b, h, y, m, n = 44) => put(g, new THREE.CylinderGeometry(a * R, b * R, h * R, n), m, [0, y * R, -.04 * R]);
  const tx = (at, size, m, r = .008, turn) => put(rig.bone.chest, slab(...size, r, 3), m, [at[0], at[1] - o.chest, at[2]], turn), gold = paint(0xffc93c, { rough: .28, metal: .75 });
  for (const w of wear) ({
    cap: () => { dome(1.30, .60, [1, .86, 1], hat); const v = put(g, new THREE.CylinderGeometry(.95 * R, 1.0 * R, .10 * R, 32, 1, false, -Math.PI / 2, Math.PI), hat, [0, .66 * R, .86 * R], [.10, 0, 0]); v.scale.z = .95; orb([0, 1.72, -.04], .10, trim); },
    beanie: () => { dome(1.30, .55, [1, 1.0, 1], hat); disc(1.32, 1.32, .34, .60, paint(tint(c.hat ?? 0x2f9e4f, .78), { rough: .9 })); orb([0, 1.92, -.04], .24, trim); }, bucket: () => { disc(1.05, 1.22, .70, .95, hat); disc(1.22, 1.70, .26, .56, hat); },
    tophat: () => { const m = paint(c.hat ?? 0x231d2e, { rough: .5 }); disc(1.74, 1.74, .13, .86, m); disc(1.14, 1.04, 1.30, 1.56, m); disc(1.07, 1.06, .24, 1.06, paint(c.trim ?? 0xc0392b)); }, crown: () => { disc(1.12, 1.06, .42, 1.12, gold); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; put(g, new THREE.ConeGeometry(.22 * R, .5 * R, 4), gold, [Math.sin(a) * 1.0 * R, 1.52 * R, (Math.cos(a) * 1.0 - .04) * R]); orb([Math.sin(a) * 1.10, 1.14, Math.cos(a) * 1.10 - .04], .10, paint([0xe0483f, 0x3fa7e0, 0x46c06a][i % 3], { rough: .2 })); } },
    chef: () => { const m = paint(0xfffcf4, { rough: .9 }); disc(1.08, 1.05, .46, 1.02, m); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; orb([Math.sin(a) * .62, 1.62, Math.cos(a) * .62 - .04], .58, m); } }, hardhat: () => { const m = paint(c.hat ?? 0xffb81f, { rough: .3 }); dome(1.28, .64, [1, .92, 1], m); disc(1.46, 1.50, .10, .66, m); on([0, 1.34, -.04], [.34, 1.02, 2.20], m, .14); },
    helmet: () => { const m = paint(c.hat ?? 0xb9c1cc, { rough: .3, metal: .5 }); dome(1.34, .30, [1, 1.12, 1], m); on([0, .56, 1.12], [2.0, .20, .16], trim, .05); put(g, lock([[0, 1.70, .5], [0, 2.4, .1], [0, 2.0, -1.0], [0, 1.0, -1.6]].map(p => p.map(x => x * R)), .34 * R, .5), paint(c.trim ?? 0xd8322f)); }, turban: () => { for (let i = 0; i < 4; i++) { const t = put(g, new THREE.TorusGeometry((1.10 - i * .20) * R, .34 * R, 12, 40), i % 2 ? paint(tint(c.hat ?? 0x2f9e4f, .86), { rough: .8 }) : hat, [0, (.72 + i * .30) * R, -.06 * R], [Math.PI / 2 + (i % 2 ? .14 : -.10), 0, 0]); t.scale.y = .94; } orb([0, 1.04, 1.20], .18, paint(0xe0322f, { rough: .15 })); },
    hood: () => { const m = paint(c.hat ?? c.top ?? 0x4a4a68, { rough: .9 }); on([0, .82, -.14], [2.40, .74, 2.24], m, .34); on([0, 0, -.90], [2.40, 2.1, .52], m, .24); for (const s of [-1, 1]) on([s * 1.10, .04, -.10], [.26, 1.96, 1.76], m, .12); },
    glasses: () => { const m = paint(c.glasses ?? 0x1c1c26, { rough: .3 }); for (const s of [-1, 1]) { put(g, new THREE.TorusGeometry(.27 * R, .042 * R, 10, 28), m, [s * .36 * R, .06 * R, 1.0 * R]); on([s * 1.0, .10, .50], [.05, .07, 1.0], m, .02); on([s * .82, .10, .98], [.40, .06, .05], m, .02); } on([0, .10, 1.0], [.20, .06, .06], m, .02); }, goggles: () => { on([0, .84, .06], [2.18, .22, 2.02], paint(0x4b3226), .08); for (const s of [-1, 1]) { put(g, new THREE.CylinderGeometry(.34 * R, .36 * R, .24 * R, 28), paint(0xc98a3c, { rough: .3, metal: .6 }), [s * .40 * R, .86 * R, 1.06 * R], [Math.PI / 2, 0, 0]); put(g, new THREE.CylinderGeometry(.27 * R, .27 * R, .26 * R, 28), paint(c.glasses ?? 0x3fe0c0, { rough: .1, emissive: c.glasses ?? 0x3fe0c0, glow: .25 }), [s * .40 * R, .86 * R, 1.075 * R], [Math.PI / 2, 0, 0]); } },
    headphones: () => { const m = paint(c.hat ?? 0x25252f, { rough: .35 }); put(g, new THREE.TorusGeometry(1.22 * R, .10 * R, 12, 36, Math.PI), m, [0, .30 * R, 0]); for (const s of [-1, 1]) put(g, new THREE.CylinderGeometry(.40 * R, .40 * R, .30 * R, 28), m, [s * 1.14 * R, .10 * R, 0], [0, 0, Math.PI / 2]); }, horns: () => { for (const s of [-1, 1]) put(g, lock([[s * .62, .86, .1], [s * .98, 1.36, .1], [s * .82, 1.84, .14]].map(p => p.map(x => x * R)), .30 * R, .95), paint(c.horns ?? 0xf3e8d0, { rough: .4 })); },
    halo: () => put(g, new THREE.TorusGeometry(.82 * R, .08 * R, 12, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.5, 1.4) }), [0, 1.86 * R, 0], [Math.PI / 2, 0, 0]).castShadow = false,
    scarf: () => { const m = cloth(c.scarf ?? 0x25b7b0, 'knit'); tx([0, o.neck + .002, 0], [o.W * 1.62, .066, o.D * 2.46], m, .028); tx([o.W * .34, o.neck - .12, o.D * 1.14], [.082, .23, .026], m, .010); }, tie: () => tx([0, o.neck - .10, o.D * 1.04], [.052, .20, .014], paint(c.tie ?? 0xc0392b), .006), chain: () => { for (let i = 0; i < 13; i++) { const u = i / 12 * 2 - 1; put(rig.bone.chest, new THREE.SphereGeometry(.013, 12, 8), gold, [u * o.W * .56, o.neck - o.chest - .115 * (1 - u * u) - .012, o.D * 1.09]); } },
    sash: () => tx([0, (o.neck + o.chest) / 2, 0], [.062, (o.neck - o.chest) * 1.24, o.D * 2.10], paint(c.trim ?? 0xffd24a), .006, [0, 0, .74]), apron: () => { const m = paint(c.apron ?? 0xfff3dd, { rough: .9 }); tx([0, o.chest + .06, o.D * 1.05], [o.W * 1.4, .22, .012], m); put(rig.bone.hips, slab(o.W * 1.7, .22, .014, .006, 2), m, [0, -.05, o.D * 1.10]); },
    backpack: () => { const m = paint(c.pack ?? c.backpack ?? 0xe03a3a, { rough: .7 }); tx([0, o.neck - .16, -o.D * 1.72], [o.W * 1.55, .29, o.D * 1.4], m, .035); tx([0, o.neck - .22, -o.D * 2.45], [o.W * 1.1, .13, .035], paint(tint(c.pack ?? c.backpack ?? 0xe03a3a, .8)), .014); for (const s of [-1, 1]) tx([s * o.W * .56, o.neck - .11, o.D * 1.03], [.032, .22, .010], paint(tint(c.pack ?? c.backpack ?? 0xe03a3a, .7)), .004); }, cape: () => tx([0, (o.neck + o.hip * .5) / 2, -o.D * 1.30], [o.W * 2.2, o.neck - o.hip * .5, .018], paint(c.cape ?? 0xc0392b, { rough: .9 }), .006, [.10, 0, 0]),
  }[w] || (() => { throw new Error(`unknown thing to wear: "${w}"`); }))();
}
