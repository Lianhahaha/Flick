// Powers: qi, auras, blasts, beams, shields, shockwaves, flying swords, lightning and fire. Every effect is a pure function of t,
// drawn with light that adds up (so bloom makes it glow), from one actor's hands or body to another actor or a point.
import { THREE, clamp, lerp, ease, noise, random } from '../kit.js';
import { MAGIC, MAGIC_LONG, BLOW, second, spell, rune, strokes, bolt } from './magic.js';

export const POWERS = ['aura', 'charge', 'blast', 'beam', 'shield', 'wave', 'sword', 'lightning', 'fire', 'burst', 'circle', 'pillar', ...MAGIC];
const LONG = { aura: 2.5, charge: 1.2, blast: .9, beam: 1.4, shield: 2, wave: 1.1, sword: 1.6, lightning: .7, fire: 1.3, burst: .6, circle: 2.4, pillar: 1.6, ...MAGIC_LONG };
/** When the blow of a cue lands, for the moment in which the picture turns into a drawing. Two of them are never closer than half a second: a film must not flicker. */
const lands = c => c.t + (c.kind === 'blast' ? .45 * ((c.until ?? c.t + (c.over ?? LONG.blast)) - c.t) : BLOW[c.kind]);
const blows = cues => cues.filter(c => (BLOW[c.kind] !== undefined || c.kind === 'blast') && c.ink !== false && (c.power ?? 1) >= (c.kind === 'strike' ? 0 : 1.2)).map(c => ({ at: lands(c), k: c.kind === 'strike' ? 1 : .8, long: c.kind === 'strike' ? .13 : .07 })).sort((a, b) => a.at - b.at).filter((b, i, all) => { let kept = -9; for (const x of all.slice(0, i)) if (x.at - kept >= .5) kept = x.at; return b.at - kept >= .5; });

let soft = null;
const softTex = () => soft ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.65)'); r.addColorStop(.6, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const sprite = (color, opacity = 1) => new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

/** The effects layer for one film. draw(t, cues, find) each frame; cues are timed ({ t, until? }) power cues of the shot. */
export function powers(scene) {
  const root = new THREE.Group(); root.name = 'powers'; scene.add(root);
  const pool = new Map(); // one set of meshes per cue, made the first time it plays
  const ball = new THREE.SphereGeometry(1, 24, 16), ringG = new THREE.RingGeometry(.86, 1, 64), cyl = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), cone = new THREE.ConeGeometry(1, 1, 12, 1, true);
  const light = new THREE.PointLight(0xffffff, 0, 4, 2), other = new THREE.PointLight(0xffffff, 0, 4, 2); root.add(light, other);
  const star = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 20); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.beginPath(); for (const [x, y] of [[64, 2], [126, 64], [64, 126], [2, 64]]) { g[g.moved ? 'quadraticCurveTo' : 'moveTo'](...(g.moved ? [64, 64, x, y] : [x, y])); g.moved = true; } g.quadraticCurveTo(64, 64, 64, 2); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();

  function make(c, key) {
    if (MAGIC.includes(c.kind)) { const m = spell(c.kind, { ...c, seed: [...key].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 99991, 7) }); m.color = new THREE.Color(c.color ?? '#8fb4ff'); root.add(m.g); return m; }
    const warm = c.color2 ?? second(c.color ?? '#7fd8ff'), color = new THREE.Color(c.color ?? '#7fd8ff'), core = color.clone().lerp(new THREE.Color(1, 1, 1), .6), g = new THREE.Group(), m = {};
    m.core = sprite(core); m.halo = sprite(color, .35); m.ring = new THREE.Mesh(ringG, glow(color, .8)); m.bubble = new THREE.Mesh(ball, glow(color, .12));
    m.beam = new THREE.Mesh(cyl, glow(color, .55)); m.beamCore = new THREE.Mesh(cyl, glow(core)); m.flames = Array.from({ length: 36 }, () => sprite(color, .3));
    m.bits = Array.from({ length: 24 }, (_, i) => { const b = sprite(i % 3 ? core : new THREE.Color(warm), .9); b.material.map = star; b.material.color.multiplyScalar(1.8); return b; });
    const blade = new THREE.Shape([[0, 0], [.035, .06], [.03, .62], [0, .72], [-.03, .62], [-.035, .06]].map(p => new THREE.Vector2(...p)));
    m.sword = new THREE.Mesh(new THREE.ShapeGeometry(blade), glow(core)); m.swordHalo = new THREE.Mesh(new THREE.ShapeGeometry(blade), glow(color, .45)); m.swordHalo.scale.set(2.2, 1.1, 1);
    m.arcs = strokes(c.kind === 'lightning' ? 500 : 1, color.clone().multiplyScalar(2)); if (['blast', 'sword', 'burst'].includes(c.kind)) { m.nova = spell('nova', { ...c, size: 1 }); g.add(m.nova.g); }
    for (const x of [m.core, m.halo, m.ring, m.bubble, m.beam, m.beamCore, ...m.flames, ...m.bits, m.sword, m.swordHalo, m.arcs]) { x.visible = false; x.castShadow = false; x.renderOrder = 10; g.add(x); }
    if (c.kind === 'circle') m.rings = Array.from({ length: clamp(Math.round(c.count ?? 1), 1, 24) }, () => { const pair = new THREE.Group(); pair.add(rune('band', color, warm, 2.3), rune((c.count ?? 1) > 1 ? 'seal' : 'lace', color, warm, 2.3)); pair.children[1].scale.setScalar(.80); pair.visible = false; g.add(pair); return pair; });
    m.g = g; m.color = color; m.seed = [...key].reduce((a, ch) => a * 31 + ch.charCodeAt(0) | 0, 7); root.add(g); return m;
  }

  /** find(id) -> { chest: Vector3, hand: Vector3, tall } for an actor, or null; points pass through as [x, y, z]. */
  function draw(t, cues, find, grade, eye) {
    for (const m of pool.values()) { m.g.visible = false; } light.intensity = other.intensity = 0; light.distance = other.distance = 4;
    let flash = 0, jolt = 0; const env = { dim: 0 };
    const lamp = (at, amount, reach, color) => { const l = amount > light.intensity ? light : other; if (l === light) { other.intensity = light.intensity; other.position.copy(light.position); other.color.copy(light.color); other.distance = light.distance; } else if (amount <= other.intensity) return; l.position.copy(at); l.color.copy(color).lerp(new THREE.Color(1, 1, 1), .25); l.intensity = amount; l.distance = reach; };
    for (const c of cues) {
      const end = c.until ?? c.t + (c.over ?? LONG[c.kind] ?? 1);
      if (t < c.t - .01 || t > end + .5) continue;
      const key = `${c.kind}:${c.t}:${c.from}:${c.place || ''}`; if (!pool.has(key)) pool.set(key, make(c, key)); const m = pool.get(key); m.g.visible = true;
      for (const x of m.g.children) x.visible = false;
      const who = find(c.from), aim = c.to === undefined ? null : Array.isArray(c.to) ? new THREE.Vector3(...c.to) : find(c.to)?.chest;
      if (!who) continue;
      const u = clamp((t - c.t) / Math.max(.01, end - c.t)), live = Math.min(clamp((t - c.t) / .15), clamp((end + .5 - t) / .5)), k = c.power ?? 1, s = who.tall;
      const hand = who.hand, chest = who.chest, ahead = aim ?? v1.copy(chest).add(v2.set(Math.sin(who.facing), 0, Math.cos(who.facing)).multiplyScalar(3)).clone();
      const pulse = 1 + .12 * Math.sin(t * 23 + m.seed) + .08 * noise(t * 9, m.seed);
      const lit = (at, amount) => lamp(at, amount, 4, m.color);
      if (m.draw) { const e = { t, age: Math.max(0, t - c.t), u, left: end + .5 - t, live, shut: clamp((end + .5 - t) / .5), k, tall: s, foot: new THREE.Vector3(chest.x, who.foot, chest.z), chest: chest.clone(), hand: hand.clone(), ahead, aim, eye: eye ?? new THREE.Vector3(0, 1.4, 6), lit: (at, amount, reach) => lamp(at, amount, reach, m.color), jolt: x => { jolt = Math.max(jolt, x); }, dim: 0 }; for (const x of m.g.children) x.visible = true; m.draw(e); env.dim = Math.max(env.dim, e.dim); continue; }
      const flames = (at, r, h, n = m.flames.length) => m.flames.slice(0, n).forEach((f, i) => { const rr = random(m.seed + i * 7), a = rr() * Math.PI * 2, ph = (t * (1.1 + rr() * .8) + rr()) % 1, d = r * (.55 + .45 * rr()) * (1 - .5 * ph); f.visible = true; f.position.set(at.x + Math.sin(a + t * .7) * d, at.y + ph * h, at.z + Math.cos(a + t * .7) * d); f.scale.setScalar(Math.min(r, .45) * (.9 - .6 * ph)); f.material.opacity = .85 * Math.sin(ph * Math.PI) * live; });
      const travel = (from, to, e) => v1.copy(from).lerp(to, e);
      const boom = (at, e, size) => { m.ring.visible = m.halo.visible = true; m.ring.position.copy(at); m.ring.lookAt(at.x, at.y + 1, at.z + 1e-3); m.ring.scale.setScalar(size * (.2 + 1.8 * ease.out(e))); m.ring.material.opacity = .9 * (1 - e); m.halo.position.copy(at); m.halo.scale.setScalar(size * (1 + 2.6 * ease.out(e))); m.halo.material.opacity = .5 * (1 - e); if (m.nova) { m.nova.g.visible = true; m.nova.draw({ t, age: e, u: Math.min(1, e), left: 1, live: 1, shut: 1, k: size * 3.4, foot: new THREE.Vector3(at.x, who.foot, at.z), aim: at, chest, hand, lit: (p, amount) => lamp(p, amount, 8, m.color) }); } lit(at, 8 * (1 - e) * k); flash = Math.max(flash, .18 * (1 - e) * k); m.bits.forEach((b, i) => { const r = random(m.seed + i), d = new THREE.Vector3(r() - .5, r() - .2, r() - .5).normalize(); b.visible = true; b.position.copy(at).addScaledVector(d, size * 1.6 * ease.out(e)); b.scale.setScalar(.08 * (1 - e) + .01); }); };
      ({
        aura: () => { flames(new THREE.Vector3(chest.x, chest.y - s * .55, chest.z), s * .26 * k, s * 1.05); m.halo.visible = true; m.halo.position.copy(chest); m.halo.scale.set(s * 1.1, s * 1.5, 1).multiplyScalar(pulse * k); m.halo.material.opacity = .45 * live; lit(chest, 2.5 * live * k); m.bits.slice(0, 12).forEach((b, i) => { const a = i * 2.4 + t * 1.5, y = ((t * .8 + i * .37) % 1); b.visible = true; b.position.set(chest.x + Math.sin(a) * s * .35, chest.y - s * .5 + y * s * 1.2, chest.z + Math.cos(a) * s * .35); b.scale.setScalar(.05 * (1 - y)); }); },
        charge: () => { const g = ease.in(u); m.core.visible = m.halo.visible = true; m.core.position.copy(hand); m.core.scale.setScalar(.12 + .35 * g * k * pulse); m.halo.position.copy(hand); m.halo.scale.setScalar(.3 + .9 * g * k * pulse); m.halo.material.opacity = .35 * live; lit(hand, 3 * g * k); m.bits.forEach((b, i) => { const r = random(m.seed + i), ph = (u * 2.5 + r()) % 1, a = r() * 6.3 + t * 3, d = .6 * (1 - ph); b.visible = true; b.position.set(hand.x + Math.sin(a) * d, hand.y + (r() - .5) * d * 1.2, hand.z + Math.cos(a) * d); b.scale.setScalar(.05 * ph); }); },
        blast: () => { const fly = .45; if (u < fly) { const e = ease.in(u / fly), at = travel(hand, ahead, e).clone(); m.core.visible = m.halo.visible = true; m.core.position.copy(at); m.core.scale.setScalar(.32 * k * pulse); m.halo.position.copy(at); m.halo.scale.setScalar(.9 * k * pulse); m.halo.material.opacity = .45; lit(at, 4 * k); m.bits.forEach((b, i) => { const back = travel(hand, ahead, Math.max(0, e - i * .012)); b.visible = true; b.position.copy(back); b.scale.setScalar(.14 * k * (1 - i / 24)); b.material.opacity = .5 * (1 - i / 24); }); } else boom(ahead, (u - fly) / (1 - fly), .5 * k); },
        beam: () => { const grow = ease.out(clamp(u / .2)), to = travel(hand, ahead, grow).clone(), len = hand.distanceTo(to), mid = v2.copy(hand).add(to).multiplyScalar(.5), w = .06 * k * pulse * Math.min(1, (1 - u) * 6); for (const [b, r] of [[m.beam, w * 2.2], [m.beamCore, w]]) { b.visible = true; b.position.copy(mid); b.scale.set(r, len, r); b.material.opacity = b === m.beam ? .55 : 1; b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v1.copy(to).sub(hand).normalize()); } m.core.visible = true; m.core.position.copy(hand); m.core.scale.setScalar(w * 5); lit(mid, 6 * k * live); flash = Math.max(flash, .05 * live * k); if (grow >= 1) { m.halo.visible = true; m.halo.position.copy(to); m.halo.scale.setScalar((.5 + .15 * Math.sin(t * 40)) * k); m.halo.material.opacity = .5 * live; } },
        shield: () => { const g = ease.back(clamp(u * 6)); m.bubble.visible = true; m.bubble.position.copy(chest); m.bubble.scale.set(s * .42, s * .55, s * .42).multiplyScalar(g); m.bubble.material.opacity = (.10 + .05 * Math.sin(t * 17)) * live; m.ring.visible = true; m.ring.position.copy(chest); m.ring.rotation.set(Math.PI / 2, 0, t * 2); m.ring.scale.setScalar(s * .48 * g); m.ring.material.opacity = .45 * live; lit(chest, 1 * live); },
        wave: () => { const at = new THREE.Vector3(chest.x, .03, chest.z), e = ease.out(u); m.ring.visible = true; m.ring.position.copy(at); m.ring.rotation.set(-Math.PI / 2, 0, 0); m.ring.scale.setScalar(.3 + 4 * e * k); m.ring.material.opacity = .9 * (1 - u); flames(at, .3 + 3.6 * e * k, .25 * (1 - u)); lit(at, 5 * (1 - u) * k); flash = Math.max(flash, .1 * (1 - u * 3) * k); },
        sword: () => { const orbit = .55, swords = [m.sword, m.swordHalo]; let at, dir; if (u < orbit) { const a = t * 5 + m.seed; at = v1.set(chest.x + Math.sin(a) * s * .5, chest.y + s * .25 + .05 * Math.sin(t * 7), chest.z + Math.cos(a) * s * .5).clone(); dir = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)); } else { const e = ease.in((u - orbit) / (1 - orbit) * 1.6); at = travel(new THREE.Vector3(chest.x, chest.y + s * .25, chest.z), ahead, Math.min(1, e)).clone(); dir = v2.copy(ahead).sub(chest).normalize().clone(); if (e >= 1) boom(ahead, Math.min(1, (e - 1) * 1.5), .35 * k); } for (const b of swords) { b.visible = true; b.position.copy(at); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); } lit(at, 2 * k); },
        lightning: () => { const beat = Math.floor(t * 15), on = beat % 4 !== 3, r = random(m.seed + beat); m.arcs.visible = on && live > .2; if (m.arcs.visible) m.arcs.set([...bolt(hand, ahead, m.seed + beat * 7, { wide: .05 * k, wild: .16 }), ...bolt(hand, ahead, m.seed + beat * 7 + 3, { wide: .022 * k, wild: .26 })]); m.bits.forEach((q, i) => { const d = r() * .55 * k, a = r() * 6.3; q.visible = on; q.position.set(ahead.x + Math.sin(a) * d, ahead.y + (r() - .5) * k, ahead.z + Math.cos(a) * d); q.scale.setScalar(.16 * k * r()); q.material.opacity = .9; }); lit(v2.copy(hand).lerp(ahead, .5), (on ? 10 : 2) * k * live); flash = Math.max(flash, (on ? .1 : 0) * live * k); m.halo.visible = true; m.halo.position.copy(ahead); m.halo.scale.setScalar(.45 * k); m.halo.material.opacity = .6 * live; },
        fire: () => { const n = m.flames.length; m.flames.forEach((f, i) => { const ph = (t * 2.2 + i / n) % 1, at = travel(hand, ahead, ph * Math.min(1, u * 4)), sz = (.05 + .25 * ph) * k; f.visible = true; f.position.copy(at); f.position.y += noise(t * 5 + i, m.seed) * .1 * ph; f.scale.setScalar(sz * 2); f.material.opacity = .4 * (1 - ph) * live; }); lit(hand, 4 * k * live); },
        // On the ground under somebody, in a fan of many behind them, over their head, or in front of them as a wall. They open one after another.
        circle: () => {
          const n = m.rings.length, place = c.place ?? (n > 1 ? 'behind' : 'ground'), far = new THREE.Vector3(Math.sin(who.facing), 0, Math.cos(who.facing)), side = new THREE.Vector3(far.z, 0, -far.x), foot = c.to !== undefined && aim ? aim.clone() : new THREE.Vector3(chest.x, who.foot, chest.z), shut = clamp((end + .5 - t) / .4);
          m.rings.forEach((q, i) => {
            const born = clamp((t - c.t - (n > 1 ? i * Math.min(.12, (end - c.t) * .5 / n) : 0)) / .3), size = (c.size ?? (n > 1 ? .36 : place === 'over' ? 3 : 1.5)) * k * ease.back(born) * (.4 + .6 * shut); q.visible = born > 0; if (!q.visible) return;
            if (place === 'ground') { q.position.set(foot.x, foot.y + .04, foot.z); q.rotation.set(-Math.PI / 2, 0, 0); } else if (place === 'over') { q.position.set(chest.x, chest.y + (c.height ?? 2.6), chest.z); q.rotation.set(-Math.PI / 2, 0, 0); }
            else { const row = n < 2 ? 0 : i % 2, a = n < 2 ? 0 : (i / (n - 1) - .5) * Math.PI * 1.15, reach = s * (.75 + row * .42 + n * .012); q.position.copy(chest).addScaledVector(side, Math.sin(a) * reach * (n < 2 ? 0 : 1)).addScaledVector(far, place === 'front' ? s * .55 : -s * .45); q.position.y += n < 2 ? 0 : Math.cos(a) * reach * .92 + .04 * Math.sin(t * 2 + i); q.rotation.set(0, who.facing, 0); }
            q.scale.setScalar(Math.max(.001, size)); q.children[0].rotation.z = t * .5 + i; q.children[1].rotation.z = -t * .8 + i * 2; const drawnUp = clamp((t - c.t - (n > 1 ? i * Math.min(.12, (end - c.t) * .5 / n) : 0)) / .55); q.children.forEach(x => x.set(drawnUp, (.85 + .15 * Math.sin(t * 6 + i)) * shut, .5 * Math.exp(-drawnUp * 4)));
          });
          lit(place === 'ground' ? foot.clone().setY(foot.y + .5) : chest, (2 + Math.min(n, 8) * .4) * live * k); m.bits.forEach((b, i) => { const f = (t * .5 + i / 24) % 1, a = i * 2.4; b.visible = true; b.position.set(foot.x + Math.sin(a) * k * 1.3, foot.y + f * 2.2, foot.z + Math.cos(a) * k * 1.3); b.scale.setScalar(.05); b.material.opacity = Math.sin(f * Math.PI) * live; });
        },
        // From the floor to the sky, round somebody or on a point.
        pillar: () => {
          const foot = c.to !== undefined && aim ? aim.clone() : new THREE.Vector3(chest.x, who.foot, chest.z), grow = ease.out(clamp((t - c.t) / .18)), shut = clamp((end + .5 - t) / .5), tall = c.height ?? 16, w = (c.size ?? .75) * k * grow * shut * (1 + .04 * Math.sin(t * 31));
          for (const [b, r, o] of [[m.beam, 1, .22], [m.beamCore, .55, .14]]) { b.visible = true; b.position.set(foot.x, foot.y + tall / 2, foot.z); b.quaternion.identity(); b.scale.set(w * r, tall, w * r); b.material.opacity = o * shut; } m.ring.visible = true; m.ring.position.set(foot.x, foot.y + .05, foot.z); m.ring.rotation.set(-Math.PI / 2, 0, 0); m.ring.scale.setScalar(w * (1.3 + .15 * Math.sin(t * 9))); m.ring.material.opacity = .9 * shut;
          m.bits.forEach((b, i) => { const f = (t * (.7 + i % 5 * .12) + i / 24) % 1, a = i * 2.4 + t; b.visible = true; b.position.set(foot.x + Math.sin(a) * w * 1.2, foot.y + f * 4, foot.z + Math.cos(a) * w * 1.2); b.scale.setScalar(.07); b.material.opacity = Math.sin(f * Math.PI) * shut; }); lit(foot.clone().setY(foot.y + 1.2), 9 * shut * k); flash = Math.max(flash, .22 * (1 - clamp((t - c.t) / .25)) * k);
        },
        burst: () => boom(c.to !== undefined ? ahead : chest, u, .6 * k),
      }[c.kind] || (() => { throw new Error(`unknown power "${c.kind}"; there are: ${POWERS.join(', ')}`); }))();
    }
    // The blow: a picture or two as a drawing on white paper, and the camera knocked.
    api.jolt = jolt; for (const b of blows(cues)) { const since = t - b.at; if (since < 0) continue; api.jolt = Math.max(api.jolt, .5 * b.k * Math.exp(-since * 3.2)); if (grade) { if (since < b.long) grade.ink = Math.max(grade.ink || 0, b.k); else grade.flash = Math.max(grade.flash || 0, .55 * b.k * Math.exp(-(since - b.long) * 9)); } }
    if (grade && env.dim) grade.exposure = (grade.exposure ?? 1) * (1 - env.dim);
    if (grade && flash > 0) grade.flash = Math.max(grade.flash || 0, flash);
  }
  const api = { draw, root, jolt: 0 };
  return api;
}
