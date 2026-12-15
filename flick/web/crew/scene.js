// Pip, who lives in the web app and acts out what the agent is doing.
// Rendered three times (dark floor, light floor, empty) by make.py, which turns the difference into transparency.
import { direct } from '/stage/library/direct.js';
import { THREE, paint, put } from '/stage/kit.js';

const plan = await (await fetch('/film/staging.json')).json(), own = {};
const cyl = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n), ball = r => new THREE.SphereGeometry(r, 32, 24);

function build(stage) {
  const add = (name, at) => { const g = new THREE.Group(); g.position.set(...at); stage.scene.add(g); own[name] = g; return g; };
  const mic = add('voice', [.30, 0, .52]), steel = paint(0xcfd6d2, { rough: .35 });
  put(mic, cyl(.15, .17, .03), steel, [0, .015, 0]); put(mic, cyl(.013, .013, .50), steel, [0, .26, 0]); const head = put(mic, ball(.062), paint(0x24302c, { rough: .6 }), [-.02, .56, -.02]); head.scale.y = 1.2; put(mic, cyl(.066, .066, .018), paint(0xe8b84a, { rough: .4 }), [-.02, .55, -.02]);
  const easel = add('draw', [.62, 0, .12]), wood = paint(0xc98f4e, { rough: .7 }); easel.rotation.y = -.5;
  for (const x of [-.22, .22]) put(easel, cyl(.016, .016, 1.02), wood, [x, .50, 0], [0, 0, -x * .25]); put(easel, cyl(.016, .016, .9), wood, [0, .44, -.16], [.35, 0, 0]);
  put(easel, new THREE.BoxGeometry(.66, .56, .03), paint(0xfdfaf2, { rough: .9 }), [0, .62, .03]);
  own.strokes = [[0xe8b84a, .19, .16, .09, .09], [0x2f7fb8, 0, -.10, .60, .16], [0xe0533a, -.14, .05, .20, .17], [0x2f8f5e, .16, -.02, .16, .12]].map(([c, x, y, w, h], i) => { const m = put(easel, i === 0 ? ball(1) : new THREE.BoxGeometry(1, 1, 1), paint(c, { rough: .8 }), [x, .62 + y, .05]); m.full = [w, h, i === 0 ? .01 : .012 + i * .002]; return m; });
}

function after(t, stage) {
  const shot = stage.T?.shotAt?.(t) ?? null, id = shot?.id ?? plan.order.find(([, end]) => t < end)?.[0] ?? plan.order.at(-1)[0];
  for (const k of ['voice', 'draw']) own[k].visible = k === id && !plan.plate;
  const from = plan.order.findIndex(([n]) => n === id), start = from ? plan.order[from - 1][1] : 0;
  own.strokes.forEach((m, i) => { const u = Math.min(1, Math.max(0, (t - start - .5 - i * .75) / .5)), gone = Math.min(1, Math.max(0, (plan.order[from][1] - .15 - t) / .35)), k = Math.max(.001, u * u * (3 - 2 * u) * gone); m.scale.set(m.full[0] * k, m.full[1] * (i ? Math.min(1, k + .3) * (k > .01) || .001 : k), m.full[2]); });
  if (plan.plate) { for (const a of Object.values(stage.actors)) a.visible = false; for (const p of Object.values(stage.props)) p.visible = false; }
  Object.assign(stage.grade, { vignette: 0, grain: 0, bloom: 0, fringe: 0, aperture: 0, sat: 1.05, lift: [0, 0, 0] });
}

export default direct({ build, after });
