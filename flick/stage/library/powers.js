// Powers: qi, auras, blasts, beams, shields, shockwaves, flying swords, lightning and fire. Every effect is a pure function of t,
// drawn with light that adds up (so bloom makes it glow), from one actor's hands or body to another actor or a point.
import { THREE, clamp, lerp, ease, noise, random } from '../kit.js';

export const POWERS = ['aura', 'charge', 'blast', 'beam', 'shield', 'wave', 'sword', 'lightning', 'fire', 'burst'];
const LONG = { aura: 2.5, charge: 1.2, blast: .9, beam: 1.4, shield: 2, wave: 1.1, sword: 1.6, lightning: .7, fire: 1.3, burst: .6 };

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
  const light = new THREE.PointLight(0xffffff, 0, 4, 2); root.add(light);

  function make(c, key) {
    const color = new THREE.Color(c.color ?? '#7fd8ff'), core = color.clone().lerp(new THREE.Color(1, 1, 1), .6), g = new THREE.Group(), m = {};
    m.core = sprite(core); m.halo = sprite(color, .35); m.ring = new THREE.Mesh(ringG, glow(color, .8)); m.bubble = new THREE.Mesh(ball, glow(color, .12));
    m.beam = new THREE.Mesh(cyl, glow(color, .55)); m.beamCore = new THREE.Mesh(cyl, glow(core)); m.flames = Array.from({ length: 36 }, () => sprite(color, .3));
    m.bits = Array.from({ length: 24 }, () => sprite(core, .9));
    const blade = new THREE.Shape([[0, 0], [.035, .06], [.03, .62], [0, .72], [-.03, .62], [-.035, .06]].map(p => new THREE.Vector2(...p)));
    m.sword = new THREE.Mesh(new THREE.ShapeGeometry(blade), glow(core)); m.swordHalo = new THREE.Mesh(new THREE.ShapeGeometry(blade), glow(color, .45)); m.swordHalo.scale.set(2.2, 1.1, 1);
    m.bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 18 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: core, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.bolt2 = m.bolt.clone(); m.bolt2.geometry = m.bolt.geometry.clone();
    for (const x of [m.core, m.halo, m.ring, m.bubble, m.beam, m.beamCore, ...m.flames, ...m.bits, m.sword, m.swordHalo, m.bolt, m.bolt2]) { x.visible = false; x.castShadow = false; x.renderOrder = 10; g.add(x); }
    m.g = g; m.color = color; m.seed = [...key].reduce((a, ch) => a * 31 + ch.charCodeAt(0) | 0, 7); root.add(g); return m;
  }

  /** find(id) -> { chest: Vector3, hand: Vector3, tall } for an actor, or null; points pass through as [x, y, z]. */
  function draw(t, cues, find, grade) {
    for (const m of pool.values()) { m.g.visible = false; } light.intensity = 0;
    let flash = 0;
    for (const c of cues) {
      const end = c.until ?? c.t + (c.over ?? LONG[c.kind] ?? 1);
      if (t < c.t - .01 || t > end + .5) continue;
      const key = `${c.kind}:${c.t}:${c.from}`; if (!pool.has(key)) pool.set(key, make(c, key)); const m = pool.get(key); m.g.visible = true;
      for (const x of m.g.children) x.visible = false;
      const who = find(c.from), aim = c.to === undefined ? null : Array.isArray(c.to) ? new THREE.Vector3(...c.to) : find(c.to)?.chest;
      if (!who) continue;
      const u = clamp((t - c.t) / Math.max(.01, end - c.t)), live = Math.min(clamp((t - c.t) / .15), clamp((end + .5 - t) / .5)), k = c.power ?? 1, s = who.tall;
      const hand = who.hand, chest = who.chest, ahead = aim ?? v1.copy(chest).add(v2.set(Math.sin(who.facing), 0, Math.cos(who.facing)).multiplyScalar(3)).clone();
      const pulse = 1 + .12 * Math.sin(t * 23 + m.seed) + .08 * noise(t * 9, m.seed);
      const lit = (at, amount) => { if (amount > light.intensity) { light.position.copy(at); light.color.copy(m.color); light.intensity = amount; } };
      const flames = (at, r, h, n = m.flames.length) => m.flames.slice(0, n).forEach((f, i) => { const rr = random(m.seed + i * 7), a = rr() * Math.PI * 2, ph = (t * (1.1 + rr() * .8) + rr()) % 1, d = r * (.55 + .45 * rr()) * (1 - .5 * ph); f.visible = true; f.position.set(at.x + Math.sin(a + t * .7) * d, at.y + ph * h, at.z + Math.cos(a + t * .7) * d); f.scale.setScalar(Math.min(r, .45) * (.9 - .6 * ph)); f.material.opacity = .85 * Math.sin(ph * Math.PI) * live; });
      const travel = (from, to, e) => v1.copy(from).lerp(to, e);
      const boom = (at, e, size) => { m.ring.visible = m.halo.visible = true; m.ring.position.copy(at); m.ring.lookAt(at.x, at.y + 1, at.z + 1e-3); m.ring.scale.setScalar(size * (.2 + 1.8 * ease.out(e))); m.ring.material.opacity = .9 * (1 - e); m.halo.position.copy(at); m.halo.scale.setScalar(size * (1 + 2.6 * ease.out(e))); m.halo.material.opacity = .5 * (1 - e); lit(at, 8 * (1 - e) * k); flash = Math.max(flash, .18 * (1 - e) * k); m.bits.forEach((b, i) => { const r = random(m.seed + i), d = new THREE.Vector3(r() - .5, r() - .2, r() - .5).normalize(); b.visible = true; b.position.copy(at).addScaledVector(d, size * 1.6 * ease.out(e)); b.scale.setScalar(.08 * (1 - e) + .01); }); };
      ({
        aura: () => { flames(new THREE.Vector3(chest.x, chest.y - s * .55, chest.z), s * .26 * k, s * 1.05); m.halo.visible = true; m.halo.position.copy(chest); m.halo.scale.set(s * 1.1, s * 1.5, 1).multiplyScalar(pulse * k); m.halo.material.opacity = .45 * live; lit(chest, 2.5 * live * k); m.bits.slice(0, 12).forEach((b, i) => { const a = i * 2.4 + t * 1.5, y = ((t * .8 + i * .37) % 1); b.visible = true; b.position.set(chest.x + Math.sin(a) * s * .35, chest.y - s * .5 + y * s * 1.2, chest.z + Math.cos(a) * s * .35); b.scale.setScalar(.05 * (1 - y)); }); },
        charge: () => { const g = ease.in(u); m.core.visible = m.halo.visible = true; m.core.position.copy(hand); m.core.scale.setScalar(.12 + .35 * g * k * pulse); m.halo.position.copy(hand); m.halo.scale.setScalar(.3 + .9 * g * k * pulse); m.halo.material.opacity = .35 * live; lit(hand, 3 * g * k); m.bits.forEach((b, i) => { const r = random(m.seed + i), ph = (u * 2.5 + r()) % 1, a = r() * 6.3 + t * 3, d = .6 * (1 - ph); b.visible = true; b.position.set(hand.x + Math.sin(a) * d, hand.y + (r() - .5) * d * 1.2, hand.z + Math.cos(a) * d); b.scale.setScalar(.05 * ph); }); },
        blast: () => { const fly = .45; if (u < fly) { const e = ease.in(u / fly), at = travel(hand, ahead, e).clone(); m.core.visible = m.halo.visible = true; m.core.position.copy(at); m.core.scale.setScalar(.32 * k * pulse); m.halo.position.copy(at); m.halo.scale.setScalar(.9 * k * pulse); m.halo.material.opacity = .45; lit(at, 4 * k); m.bits.forEach((b, i) => { const back = travel(hand, ahead, Math.max(0, e - i * .012)); b.visible = true; b.position.copy(back); b.scale.setScalar(.14 * k * (1 - i / 24)); b.material.opacity = .5 * (1 - i / 24); }); } else boom(ahead, (u - fly) / (1 - fly), .5 * k); },
        beam: () => { const grow = ease.out(clamp(u / .2)), to = travel(hand, ahead, grow).clone(), len = hand.distanceTo(to), mid = v2.copy(hand).add(to).multiplyScalar(.5), w = .06 * k * pulse * Math.min(1, (1 - u) * 6); for (const [b, r] of [[m.beam, w * 2.2], [m.beamCore, w]]) { b.visible = true; b.position.copy(mid); b.scale.set(r, len, r); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v1.copy(to).sub(hand).normalize()); } m.core.visible = true; m.core.position.copy(hand); m.core.scale.setScalar(w * 5); lit(mid, 6 * k * live); flash = Math.max(flash, .05 * live * k); if (grow >= 1) { m.halo.visible = true; m.halo.position.copy(to); m.halo.scale.setScalar((.5 + .15 * Math.sin(t * 40)) * k); m.halo.material.opacity = .5 * live; } },
        shield: () => { const g = ease.back(clamp(u * 6)); m.bubble.visible = true; m.bubble.position.copy(chest); m.bubble.scale.set(s * .42, s * .55, s * .42).multiplyScalar(g); m.bubble.material.opacity = (.10 + .05 * Math.sin(t * 17)) * live; m.ring.visible = true; m.ring.position.copy(chest); m.ring.rotation.set(Math.PI / 2, 0, t * 2); m.ring.scale.setScalar(s * .48 * g); m.ring.material.opacity = .45 * live; lit(chest, 1 * live); },
        wave: () => { const at = new THREE.Vector3(chest.x, .03, chest.z), e = ease.out(u); m.ring.visible = true; m.ring.position.copy(at); m.ring.rotation.set(-Math.PI / 2, 0, 0); m.ring.scale.setScalar(.3 + 4 * e * k); m.ring.material.opacity = .9 * (1 - u); flames(at, .3 + 3.6 * e * k, .25 * (1 - u)); lit(at, 5 * (1 - u) * k); flash = Math.max(flash, .1 * (1 - u * 3) * k); },
        sword: () => { const orbit = .55, swords = [m.sword, m.swordHalo]; let at, dir; if (u < orbit) { const a = t * 5 + m.seed; at = v1.set(chest.x + Math.sin(a) * s * .5, chest.y + s * .25 + .05 * Math.sin(t * 7), chest.z + Math.cos(a) * s * .5).clone(); dir = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)); } else { const e = ease.in((u - orbit) / (1 - orbit) * 1.6); at = travel(new THREE.Vector3(chest.x, chest.y + s * .25, chest.z), ahead, Math.min(1, e)).clone(); dir = v2.copy(ahead).sub(chest).normalize().clone(); if (e >= 1) boom(ahead, Math.min(1, (e - 1) * 1.5), .35 * k); } for (const b of swords) { b.visible = true; b.position.copy(at); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); } lit(at, 2 * k); },
        lightning: () => { const on = Math.floor(t * 30) % 3 !== 2; for (const [b, off] of [[m.bolt, 0], [m.bolt2, 7]]) { const p = b.geometry.attributes.position, r = random(m.seed + Math.floor(t * 24) + off); for (let i = 0; i < p.count; i++) { const e = i / (p.count - 1), j = Math.sin(e * Math.PI) * .25 * k; v1.copy(hand).lerp(ahead, e); p.setXYZ(i, v1.x + (r() - .5) * j, v1.y + (r() - .5) * j, v1.z + (r() - .5) * j); } p.needsUpdate = true; b.visible = on && live > .2; if (!off && b.visible) m.bits.forEach((q, i) => { const e = i / (m.bits.length - 1) * (p.count - 1), n = Math.floor(e), f = e - n, A = n + 1 < p.count ? n + 1 : n; q.visible = true; q.position.set(lerp(p.getX(n), p.getX(A), f), lerp(p.getY(n), p.getY(A), f), lerp(p.getZ(n), p.getZ(A), f)); q.scale.setScalar(.09 * k); q.material.opacity = .8; }); } lit(v2.copy(hand).lerp(ahead, .5), (on ? 10 : 2) * k * live); flash = Math.max(flash, (on ? .1 : 0) * live * k); m.halo.visible = true; m.halo.position.copy(ahead); m.halo.scale.setScalar(.45 * k); m.halo.material.opacity = .6 * live; },
        fire: () => { const n = m.flames.length; m.flames.forEach((f, i) => { const ph = (t * 2.2 + i / n) % 1, at = travel(hand, ahead, ph * Math.min(1, u * 4)), sz = (.05 + .25 * ph) * k; f.visible = true; f.position.copy(at); f.position.y += noise(t * 5 + i, m.seed) * .1 * ph; f.scale.setScalar(sz * 2); f.material.opacity = .4 * (1 - ph) * live; }); lit(hand, 4 * k * live); },
        burst: () => boom(c.to !== undefined ? ahead : chest, u, .6 * k),
      }[c.kind] || (() => { throw new Error(`unknown power "${c.kind}"; there are: ${POWERS.join(', ')}`); }))();
    }
    if (grade && flash > 0) grade.flash = Math.max(grade.flash || 0, flash);
  }
  return { draw, root };
}
