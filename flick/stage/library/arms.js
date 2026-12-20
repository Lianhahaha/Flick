// Arms that move like arms. One answer per frame: every layer (hanging, lap, talking, carrying, gestures) only says where the
// hand should be and how much it is wanted; they are blended as a hand travelling round its shoulder, and solved once.
import { THREE, lerp, clamp, noise } from '../kit.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), smooth = u => { u = clamp(u); return u * u * u * (u * (u * 6 - 15) + 10); };
/** How much of a gesture there is, u seconds into it. Hands leave early, so that they arrive with the word. */
export const reachW = (u, d) => smooth((u + .2) / .5) * (1 - smooth((u - d + .1) / .55));
export const EARLY = .2, LATE = .45;
/** Where the inside of the hand looks, in the actor's own space. A gesture that is not here keeps thumbs up, palms in. */
const PALM = { wave: [0, -.1, 1], stop: [0, -.35, 1], cheer: [0, 0, 1], offer: [0, 1, .25], shrug: [0, 1, .3], arms_wide: [0, .55, .8], cover_mouth: [0, 0, -1], cover_eyes: [0, 0, -1], facepalm: [0, 0, -1], heart: [0, 0, -1], crossed: [0, 0, -1], think: [0, .3, -.9], type: [0, -1, 0], reach_down: [0, -1, .2], point: [0, -1, 0], point_up: [0, 0, .8], point_side: [0, -1, 0], hips: [0, 0, -.8], flinch: [0, 0, 1], punch: [0, -1, 0], salute: [0, -.7, .3], jump: [0, -.6, .5] };
/** A word that gets a beat of the hand: up just before it, down on it. */
export const pulse = u => .55 * Math.exp(-(((u + .20) / .12) ** 2)) - .80 * Math.exp(-(((u - .03) / .11) ** 2));
/** The stressed words of a line, as seconds from its start: the long ones and the ones before a pause, never crowded. */
export function beatsOf(line) {
  const words = (line.words || []).map((w, i, all) => { const bare = w.w.replace(/[^\p{L}\p{N}']/gu, ''); return { at: w.start, a: (bare.length > 3 ? .5 + Math.min(bare.length, 9) * .05 : .1) + (/[.,;:!?…—]/.test(w.w) || i === all.length - 1 ? .35 : 0) }; });
  const out = []; for (const w of [...words].sort((p, q) => q.a - p.a)) if (w.a > .55 && out.every(x => Math.abs(x.at - w.at) > .55)) out.push(w); return out.sort((p, q) => p.at - q.at).map(w => ({ at: line.start + w.at, a: Math.min(1, w.a) }));
}

const basis = (y, x) => { const z = V().crossVectors(x, y).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)); };
/** From one hand position to another, round the shoulder and past the front of the body instead of through it. */
function travel(from, to, w, s) {
  if (w <= 0) return from; const r = lerp(from.length(), to.length(), w), a = from.clone().normalize(), b = to.clone().normalize(), m = a.lerp(b, w), gap = 1 - Math.min(1, m.length());
  return m.add(V(s * .35, -.15, .95).multiplyScalar(gap)).normalize().multiplyScalar(r);
}

/**
 * Place both arms. t, seed, life: who and when; w, gait: walking; sit 0..1; speak 0..1; beats [{u, a}]; carry { L|R: w, wide };
 * gestures [{ name, w, L?, R?, curl?, point?, target? }] where L and R are places: [x, y, z] in arm lengths, a name, or the target.
 */
export function arms(rig, { t, seed, life, w, gait, sit, speak, beats, carry, gestures }) {
  const P = rig.plan, bone = rig.bone, qRig = rig.getWorldQuaternion(new THREE.Quaternion()).invert(); rig.updateMatrixWorld(true);
  const local = p => rig.worldToLocal(p.clone()), ball = P.body && P.body.r[2] > .2 ? P.body : null, lean = bone.chest.getWorldQuaternion(new THREE.Quaternion()).premultiply(qRig);
  for (const n of ['L', 'R']) {
    const s = n === 'L' ? -1 : 1, A = bone['arm' + n], B = bone['fore' + n], C = bone['hand' + n], L1 = B.home.length(), L2 = C.home.length(), L = L1 + L2, o = local(A.getWorldPosition(V()));
    const spot = ([x, y, z]) => V(s * x * P.A, y * P.A, z * P.A), W = P.torso;
    // On a round body the hand travels over the skin, measured from the middle of the body; on any other, round the shoulder.
    const k = ball?.box ? 4 : 2, size = v => (Math.abs(v.x) ** k + Math.abs(v.y) ** k + Math.abs(v.z) ** k) ** (1 / k), out = p => V((p.x - ball.at[0]) / ball.r[0], (p.y - ball.at[1]) / ball.r[1], (p.z - ball.at[2]) / ball.r[2]), go = !ball ? travel : (from, to, w) => {
      if (w <= 0) return from; const a = out(from.clone().add(o)), b = out(to.clone().add(o)); if (s * b.x < -.3) b.x = -s * .3; const far = lerp(Math.max(1.14, size(a)), Math.max(1.14, size(b)), w), m = a.normalize().lerp(b.normalize(), w), gap = 1 - Math.min(1, m.length());
      m.add(V(s * .5, 0, .85).multiplyScalar(gap)); m.multiplyScalar(far / size(m)); return V(m.x * ball.r[0] + ball.at[0], m.y * ball.r[1] + ball.at[1], m.z * ball.r[2] + ball.at[2]).sub(o);
    };
    // Hanging: a pendulum from the shoulder, that follows the chest only partly because arms are heavy.
    const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(gait + (s > 0 ? 0 : Math.PI)) * .55 * w + noise(t * .4, seed + s) * .03, 0, -s * (P.spread ?? (P.kind === 'person' || P.kind === 'robot' ? .14 : .12)))), q2 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.22 - .34 * w, 0, 0));
    let hand = B.home.clone().add(C.home.clone().applyQuaternion(q2)).applyQuaternion(q1).applyQuaternion(new THREE.Quaternion().slerp(lean, .45)), palm = V(), curl = .28, point = 0;
    if (sit) hand = go(hand, spot([-.10, -.60, .58]), sit * .9, s);
    // Talking: one hand leads for a while, then the other; both fall on the words that carry the line.
    if (speak > .001) {
      const lead = smooth(.5 + s * 1.3 * noise(t * .33, seed + 4)), open = .5 + .5 * noise(t * .8, seed + s * 6), beat = beats.reduce((sum, b) => sum + pulse(b.u) * b.a, 0) * lerp(.35, 1, lead) * clamp(.55 + .3 * life, .5, 1.25);
      hand = go(hand, spot([.10 + .26 * open, lerp(-.62, -.34, lead) + .10 * open + .17 * beat, .56 + .10 * open + .07 * beat]), speak * lerp(.22, .92, lead) * (1 - .75 * (carry?.[n] || 0)), s); palm.lerp(V(0, .75, .35), speak * lead * .8); curl = lerp(curl, .18, speak * lead);
    }
    if (carry?.[n]) { const both = carry.L && carry.R; hand = go(hand, both ? V(s * Math.max(carry.wide / 2, W * .25) - o.x, -.46 * P.A, Math.max(W * 1.25, .62 * P.A)) : spot([-.06, -.50, .66]), carry[n], s); palm.multiplyScalar(1 - carry[n]); curl = lerp(curl, both ? .35 : .8, carry[n]); }
    for (const g of gestures) {
      let goal = g[n]; if (!goal || g.w <= 0) continue; const R = rig.headAt.R, F = rig.headAt;
      if (goal === 'target') { goal = local(V(...g.target)).sub(o); if (g.point) goal.clampLength(P.A * .6, P.A * .97); }   // pointing aims, only reaching touches
      else if (typeof goal === 'string') { const l = { chin: [s * R * .22, -R * 1.08, F.r[2] * 1.02], mouth: [s * R * .30, -R * .62, F.r[2] * 1.18], eyes: [s * R * .40, R * .02, F.r[2] * 1.30], temple: [s * R * .95, R * .38, F.r[2] * .62] }[goal]; goal = local(l ? rig.face.localToWorld(V(...l)) : bone.chest.localToWorld(V(...({ heart: [s * W * .18, W * .42, W * 1.22], ribs: P.ribs ? [-s * P.ribs, W * (s > 0 ? 1.0 : .45), W * (s > 0 ? 1.9 : 1.35)] : [-s * W * .62, W * .18, W * 1.25] }[goal])))).sub(o); }
      else goal = spot(goal);
      hand = go(hand, goal, g.w, s); palm.lerp(V(...(PALM[g.name] || [0, 0, 0])), g.w); curl = lerp(curl, g.curl ?? .3, g.w); point = lerp(point, g.point ? 1 : 0, g.w);
    }
    // Never through the chest: a hand in front of the body stays in front of it.
    if (!ball) { const x = o.x + hand.x, y = o.y + hand.y, across = clamp(1 - Math.abs(x) / (W * 1.35)), high = clamp((y - P.hip * .75) / (P.hip * .35)) * clamp((P.neck - y) / (W * .8) + .4), deep = W * 1.22 * smooth(across * 1.6) * high, k = W * .35, d = hand.z + o.z; if (deep > 0) { const h = clamp(.5 + .5 * (d - deep) / k); hand.z = lerp(deep, d, h) + k * h * (1 - h) * smooth(across * 3) - o.z; } }
    // An elbow never locks and never folds flat; it eases into both ends.
    // A thing on a round body has rubber arms: they stretch to get round it.
    const st = ball ? 1 + .9 * smooth((hand.length() / L - .8) / 1.4) : 1; B.position.copy(B.home).multiplyScalar(st); C.position.copy(C.home).multiplyScalar(st);
    let r = hand.length() / st; const a = L * .86, b = L * .985, c = L * .52, e = L * .13; if (r > a) r = a + (b - a) * (1 - Math.exp(-(r - a) / (b - a))); if (r < c) r = c - e * (1 - Math.exp(-(c - r) / e));
    const D = hand.normalize(), low = clamp(.5 - D.y * .9), pole = V(s * lerp(.50, .16, low), -.9, -.62 * low * low); if (P.pole) pole.x = s * P.pole[0];
    if (ball) { const n = out(hand.clone().multiplyScalar(.5 * r * st).add(o)), up = V(s * Math.max(.3, s * n.x), n.y - .35, Math.max(0, n.z)).normalize(); pole.normalize().lerp(up, smooth((n.z - .1) / .6) * smooth((1 - Math.abs(up.dot(D))) / .6)); }   // the elbow goes over the skin, unless the arm points straight out
    const side = pole.addScaledVector(D, -pole.dot(D)).normalize(), cos = clamp((L1 * L1 + r * r - L2 * L2) / (2 * L1 * r), -1, 1), sin = Math.sqrt(1 - cos * cos), U = D.clone().multiplyScalar(cos).addScaledVector(side, sin), E = U.clone().multiplyScalar(L1), Fo = D.clone().multiplyScalar(r).sub(E).normalize(), N = V().crossVectors(D, side).normalize();
    // Both bones turn about the same hinge, so the elbow cannot twist.
    const Ur = B.home.clone().normalize(), Fr = C.home.clone().normalize(), Nr = V().crossVectors(Ur, V(0, 0, -1)).normalize(), Nf = Nr.clone().addScaledVector(Fr, -Nr.dot(Fr)).normalize();
    const Qu = basis(U, N).multiply(basis(Ur, Nr).invert()), Qf = basis(Fo, N).multiply(basis(Fr, Nf).invert()), Qp = A.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(qRig);
    A.quaternion.copy(Qp.invert().multiply(Qu)); B.quaternion.copy(Qu.clone().invert().multiply(Qf));
    // The wrist turns the palm to where the gesture wants it, as far as a wrist goes.
    const much = Math.min(1, palm.length()), Qh = Qf.clone(); if (much > .01) {
      const want = palm.clone().normalize(), now = V(-s, 0, 0).applyQuaternion(Qf); now.addScaledVector(Fo, -now.dot(Fo)).normalize(); const flat = want.clone().addScaledVector(Fo, -want.dot(Fo)), k = Math.min(1, flat.length() * 1.6), turn = Math.atan2(V().crossVectors(now, flat).dot(Fo), now.dot(flat)), q = new THREE.Quaternion().setFromAxisAngle(Fo, turn * smooth((Math.PI - Math.abs(turn)) / .8) * k * much);
      Qh.premultiply(q); now.applyQuaternion(q); const bend = Math.asin(clamp(want.dot(Fo), 0, 1)) * .75 * much; if (bend > .01) Qh.premultiply(q.setFromAxisAngle(V().crossVectors(now, Fo).normalize(), bend));
    }
    C.quaternion.copy(Qf.invert().multiply(Qh)); rig.hands?.[n]?.curl(curl, point);
  }
}
