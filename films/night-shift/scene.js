// Night Shift: direction. One function per shot; each gets the film time and sets
// the cast, the light and the lens. Times come only from the performance (T).
import { THREE, ramp, between, keys, ease, lerp, clamp, noise, blink, frame, handheld, paint, put, tube, TAU } from '/stage/kit.js';
import { mun as makeMun, paw as makePaw, hand as makeHand, sleeper, folded, rabbit as makeRabbit, thing as makeThing, legs } from './cast.js';
import { buildRoom, BED, DOOR } from './room.js';

export default function film({ scene, camera, T, grade, cuts }) {
  scene.background = new THREE.Color(0x05060f);
  const room = buildRoom(scene), { mark, line, shot } = T;
  const add = o => (scene.add(o), o);
  const mun = add(makeMun()), paw = add(makePaw()), thing = add(makeThing()), small = add(makeHand()), grown = add(makeHand({ grown: true }));
  const maya = add(sleeper()), mayaGrown = add(sleeper()), theo = add(sleeper({ hair: 0x6b3d22, long: false })), teen = add(folded()), bunny = add(makeRabbit());
  const big = add(legs()), little = add(legs({ grown: false }));
  const sleeveKid = add(tube(paint(0xf4c9b0, { rough: .95 }), 30, 18)), sleeveGrown = add(tube(paint(0x5c6f93, { rough: .95 }), 30, 18));
  const cast = [mun, paw, thing, small, grown, maya, mayaGrown, theo, teen, bunny, big, little, sleeveKid, sleeveGrown];

  // ------------------------------------------------------------ shared staging
  const on = (...who) => { for (const c of cast) c.visible = who.includes(c); };
  /** Mun squeezed under the bed: from outside he is only eyes and a suggestion of fur. */
  function hide(x = -.2, z = -.92, size = .42, y = .17) {
    mun.scale.setScalar(size); mun.position.set(x, y - 1.95 * size, z); mun.rotation.set(0, 0, 0);
    mun.pose({ hips: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, .2], armR: [0, 0, -.2], foreL: [0, 0, 0], foreR: [0, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0], earL: [0, 0, 0], earR: [0, 0, 0] });
  }
  function stand(x, z, turn, size = 1) { hide(x, z, size, 1.95 * size); mun.rotation.y = turn; }
  function talk(t, wide = .13, amount = .34) { mun.talk(T.mouth('mun', t).open * amount, wide); }
  /** A sleeper's head on the pillow: lying on her side, facing the room. */
  function tucked(who, z, size, t, x = -.93) { who.position.set(x, BED.top + .175, z); who.scale.setScalar(size); who.rotation.set(0, .05, .10 + Math.sin(t * 1.55) * .008); }
  /** An arm over the edge of the bed. `down` 0..1 lowers it; returns where the fingertips are. */
  function dangle(rig, sleeve, x, down, t, k, seated = false) {
    const edge = BED.front + .055, drop = lerp(-.30, .155, down), sway = noise(t * .4, 5) * .008;
    const wrist = [x + sway, BED.top + .03 - drop, edge + .05 * k];
    // Seated, she lowers the whole arm on purpose; asleep, it simply hangs over the edge.
    if (seated) sleeve.bend([[x - .10, wrist[1] + .70, edge - .10], [x - .05, wrist[1] + .42, edge - .01], [wrist[0] - .008, wrist[1] + .18 * k, wrist[2]], [wrist[0], wrist[1] + .068 * k, wrist[2]]], u => lerp(.066, .041, u) * k);
    else sleeve.bend([[x - .05, BED.top + .06, edge - .34], [x - .03, BED.top + .085, edge - .16], [x - .01 + sway * .3, BED.top + .075 - drop * .2, edge - .035], [wrist[0], wrist[1] + .115 * k, wrist[2] - .002], [wrist[0], wrist[1] + .068 * k, wrist[2]]], u => lerp(.060, .041, u) * k);
    rig.position.set(...wrist); rig.rotation.set(.10, .25 + sway * 3, sway * 4); return [wrist[0], wrist[1] - .165 * k, wrist[2]];
  }
  const under = (t, push = 0, x = -.2) => { const h = handheld(t, .006); frame(camera, { from: [x + h[0], .20 + h[1], .62 - push], at: [x, .215, -.9], fov: 40 }); };
  const NIGHT = { exposure: 1.2, lift: [.012, .014, .045], gain: [.98, 1, 1.04], sat: 1.1 };

  cuts.push(mark('mun_rises') - .02, line('l14').start - .12, line('l17').start - .25, line('l18').start - .35);

  // ------------------------------------------------------------ the shots
  const shots = {
    eyes(t) {
      room.dress('child'); room.blanketChild.drape(t); on(mun, maya); tucked(maya, -.98, 1, t); hide();
      const open = keys(t, [[mark('eyes_open') + .04, 0], [.38, 1.05, ease.out], [line('l02').start, 1.05], [line('l02').start + .9, .56, ease.soft]]);
      const look = keys(t, [[.5, [0, 0]], [.62, [-.55, 0]], [.95, [-.55, 0]], [1.1, [.5, .05]], [1.45, [.5, .05]], [1.62, [0, .06]], [line('l02').end - .25, [0, .06]], [line('l02').end - .05, [.75, .28]]]);
      mun.act({ open: open * blink(t + .9, 2, 2.6), look, pupil: keys(t, [[.4, .72], [1.7, .34], [mark('eyes_soften'), .34], [mark('eyes_soften') + .5, .56]]), squint: .25 * ramp(t, mark('eyes_soften'), .5), glow: 1.5 });
      mun.position.y -= Math.sin(t * 1.3) * .004; mun.bone.head.rotation.z = keys(t, [[mark('eyes_soften'), 0], [mark('eyes_soften') + .5, .09], [line('l02').end, .09]]); talk(t);
      room.light({ t, night: .55, ambient: .34, air: .05 }); under(t, .12 * ramp(t, 0, shot('eyes').end, ease.linear));
      Object.assign(grade, NIGHT, { bloom: .85, focus: [-.2, .2, -.72], aperture: 34, vignette: .62, black: 1 - ramp(t, 0, .1) });
    },

    closet(t) {
      const a = mark('closet_creak'), r = mark('thing_reaches');
      room.dress('child'); room.blanketChild.drape(t); on(thing, maya); tucked(maya, -.98, 1, t);
      const door = keys(t, [[a, .02], [a + 1.5, 1.35, ease.out], [a + 3.3, 1.5]]); room.wardrobeDoor(door);
      const u = ramp(t, a + .7, 1.3), grab = ramp(t, r, .9, ease.out), x = 1.64;
      const inside = [1.62, 1.0, -1.42], out = (p, v) => p.map((q, i) => lerp(inside[i], q, v)), creep = [x - .02, 1.42 + .12 * u, lerp(-1.42, -1.16, u)];
      thing.act({ t, stare: ramp(t, a + .95, .14, ease.out) * blink(t, 4, 1.9), face: [.12, -.42, .34 * ramp(t, r - .1, .9)], spine: [[x + .05, .1, -1.5], [x + .12, .7, -1.5], [x + .08, 1.2, -1.45], creep], hands: [
        { from: [x - .1, 1.1, -1.35], via: [[x - .38, lerp(.9, 1.28, grab), -1.15]], to: out([1.23, lerp(1.2, 1.36, grab), -.94], ramp(t, a + .75, .7, ease.out)), aim: [-.75, .12, .62], up: [.3, .3, .9], curl: lerp(1.1, .75, grab), spread: lerp(.5, 1.15, grab) },
] });
      room.light({ t, night: .42, ambient: .55, air: .05, keyLight: .30 + .6 * u, keyFrom: [.4, 2.3, 1.2], keyTo: [1.6, 1.2, -1.2], keyColor: 0x8fb6ff });
      const p = ramp(t, a, shot('closet').end - a, ease.linear), h = handheld(t, .014); frame(camera, { from: [lerp(.75, .98, p) + h[0], .95 + h[1], lerp(1.75, 1.1, p)], at: [1.62, lerp(1.12, 1.30, p), -1.2], size: lerp(1.5, 1.12, p), roll: .11 * p });
      Object.assign(grade, NIGHT, { exposure: 1.25, bloom: .7, focus: [1.6, 1.4, -1.05], aperture: 10, vignette: .6, sat: .92 });
    },

    fight(t) {
      const a = mark('thing_crosses'), b = mark('mun_rises'), c = mark('roar'), d = mark('slam');
      room.dress('child'); room.blanketChild.drape(t); on(thing, mun, maya); tucked(maya, -.98, 1, t);
      const flee = ramp(t, c + .22, d - c - .22, ease.in), go = ramp(t, a, 1.0, ease.soft);
      // The thing pours out of the wardrobe and across the floor, then is yanked back in.
      const R = (p, q) => p.map((v, k) => lerp(lerp(p[k], q[k], go), p[k], flee)), recoil = between(t, c, d, .12, .3), shiver = recoil * .03;
      const head = R([1.6, 1.35, -1.35], [.82, 1.12, -.30]); head[0] += recoil * .35 + noise(t * 30, 3) * shiver; head[1] += recoil * .2;
      thing.visible = t < d + .02;
      if (thing.visible) thing.act({ t, stare: (1 + recoil * 1.8) * (1 - flee * .6), face: [.35 - recoil * .7, -.95, .3], spine: [[1.7, .08, -1.42], R([1.75, .7, -1.45], [1.62, .75, -1.0]), R([1.7, 1.1, -1.4], [1.28, 1.22, -.62]), head], hands: [
        { from: R([1.5, 1.0, -1.35], [1.1, 1.06, -.5]), via: [R([1.4, 1.1, -1.2], [.66, 1.24, -.3])], to: R([1.35, .9, -1.2], [.12, .92, -.42]), aim: [-1, -.22, -.2], curl: lerp(.35, 1.2, recoil), spread: 1.25 },
        { from: R([1.8, 1.0, -1.35], [1.3, .9, -.45]), via: [R([1.9, .6, -1.2], [1.0, .5, .05])], to: R([1.6, .4, -1.2], [.62, .07, .12]), aim: [-1, -.05, .35], curl: .8, spread: 1.4 }] });
      room.wardrobeDoor(keys(t, [[d - .14, 1.5], [d, 0, ease.in], [d + .09, .09], [d + .2, 0]]));
      // Mun: squash, stretch past full height, settle, then everything goes into the roar.
      const up = ramp(t, b, .62, ease.back), air = between(t, b, b + .62, .2, .3), roar = between(t, c, d + .25, .14, .55);
      stand(lerp(-.15, -.28, up), lerp(-.5, .12, ramp(t, b, .4, ease.out)), .55 * up); mun.visible = t > b - .02; mun.scale.set(1.02 * lerp(.9, 1 - air * .13, up) + roar * .09, Math.max(.06, up * (1 + air * .14) + roar * .05), 1.02 * lerp(.9, 1 - air * .1, up) + roar * .05); mun.position.y = 0;
      const shake = roar * .022; mun.position.x += noise(t * 31, 7) * shake;
      mun.pose({ hips: [lerp(.2, -.10, up) + roar * .12, 0, 0], chest: [-.16 * up + roar * .30, 0, 0], head: [.10 * up * (1 - roar) + roar * .06, 0, noise(t * 24, 8) * shake], earL: [0, 0, roar * .6], earR: [0, 0, -roar * .6] });
      const wide = lerp(.2, 1, ramp(t, c - .2, .35, ease.back)); for (const [s, n] of [[-1, 'L'], [1, 'R']]) { mun.pose({ ['arm' + n]: [-.25 * wide, 0, s * (.2 + 1.05 * wide)], ['fore' + n]: [-.55 * wide, 0, s * .45 * wide], ['hand' + n]: [-.3 * wide, 0, 0] }); }
      mun.act({ open: 1 - roar * .12, squint: roar * .34, slant: -.34 * up, look: [.35, -.05], pupil: lerp(.42, .24, roar), glow: 1.15 + roar * .2 }); mun.talk(roar * (.92 + noise(t * 26, 4) * .07), .17 + roar * .09, -.25 * roar);
      room.light({ t, night: .34, ambient: .46 + roar * .12, air: .08, keyLight: t < b - .02 ? .95 : 1.25 * up, keyFrom: t < b - .02 ? [-.6, 2.3, 1.6] : [1.5, .5, 2.2], keyTo: t < b - .02 ? [.9, .9, -.7] : [-.25, 1.6, 0], keyColor: 0x9fc0ff });
      const h = handheld(t, .02);
      if (t < b - .02) frame(camera, { from: [-1.42 + h[0], 1.22 + h[1], .62], at: [.12, .98, -.62], size: lerp(1.55, 1.36, go), roll: -.08 });
      else { const p = ramp(t, c - .15, .5, ease.snap); frame(camera, { from: [lerp(.42, .22, p) + h[0], lerp(.34, .62, p) + h[1], lerp(3.0, 2.55, p)], at: [lerp(.05, -.14, p), lerp(1.2, 1.45, p), 0], size: lerp(2.3, 1.95, p), roll: .07 * p, shake: .045 * roar + .03 * Math.exp(-Math.max(0, t - d) * 9) * (t > d ? 1 : 0), t }); }
      Object.assign(grade, NIGHT, { exposure: 1.22, bloom: .75 + roar * .3, fringe: .0012 + roar * .006, vignette: .55, contrast: 1.14, flash: .28 * Math.exp(-Math.max(0, t - c) * 16) * (t > c ? 1 : 0) });
    },

    blanket(t) {
      const a = mark('maya_stirs'), b = mark('tuck'), pull = ramp(t, b + .55, 1.15, ease.inOut);
      room.wardrobeDoor(0); room.dress('child'); room.blanketChild.drape(t, { from: lerp(-.40, -.69, pull) }); on(mun, maya); tucked(maya, -.98, 1, t);
      const stir = between(t, a, a + .8, .3, .4); maya.rotation.z += stir * .16; maya.position.x += stir * .015; maya.rotation.y += stir * .12;
      const frozen = 1 - ramp(t, a + .85, .7), lean = ramp(t, b - .5, .9, ease.inOut) * (1 - ramp(t, b + 2.1, .9) * .55);
      stand(lerp(.50, .42, lean), lerp(-.06, -.14, lean), lerp(-.55, -.72, lean), .74); mun.scale.y *= 1 + frozen * .05 + Math.sin(t * 1.6) * .008 * (1 - frozen);
      mun.pose({ hips: [.05 + lean * .10, 0, 0], chest: [.06 + lean * .12, 0, 0], head: [.10 + lean * .02 - frozen * .08, 0, .12 * (1 - frozen) * Math.sin(t * .8) + lean * .12], earL: [0, 0, frozen * .5 - lean * .15], earR: [0, 0, -frozen * .5 + lean * .15], armL: [0, 0, 0], armR: [0, 0, 0], foreL: [0, 0, 0], foreR: [0, 0, 0] });
      // Caught: both paws up by his chest, holding his breath. Then one careful claw.
      const rest = s => [mun.position.x - .22 + s * .26, .58, mun.position.z + .46 + s * .18], held = s => [mun.position.x - .26 + s * .19, 1.02, mun.position.z + .46 + s * .12];
      const edge = [lerp(-.38, -.67, pull) + .20, BED.top + .19 + .05 * Math.sin(pull * Math.PI), -.64], mix = (p, q, u) => p.map((v, i) => lerp(v, q[i], u));
      mun.reach('R', mix(rest(1), held(1), frozen)); mun.reach('L', mix(mix(rest(-1), held(-1), frozen), edge, ramp(t, b - .1, .7, ease.inOut) * (1 - ramp(t, b + 2.0, .7))));
      const glance = keys(t, [[a, [-.5, -.5]], [a + 1.5, [-.4, -.42]], [line('l04').start + .1, [.62, .05]], [line('l04').end - .1, [.62, .05]], [b, [-.62, -.22]], [b + 3, [-.62, -.22]]]);
      mun.act({ open: lerp(.72, 1.22, frozen) * blink(t, 6, 2.9), look: glance, pupil: lerp(.56, .2, frozen), slant: lerp(.16, .05, frozen) * 1, squint: lerp(.22, 0, frozen), glow: 1.05 }); talk(t, .10, .22);
      room.light({ t, night: 1.15, ambient: .66, air: .10, keyLight: .95, keyFrom: [-1.1, 1.9, 2.0], keyTo: [-.45, .95, -.7], keyColor: 0xffcf9f });
      const p = ramp(t, shot('blanket').start, shot('blanket').end - shot('blanket').start, ease.linear), h = handheld(t, .01); frame(camera, { from: [lerp(-.30, -.34, p) + h[0], lerp(1.36, 1.26, p) + h[1], lerp(3.0, 2.7, p)], at: [lerp(-.14, -.22, p), lerp(1.02, .94, p), -.5], size: lerp(2.12, 1.8, p) });
      Object.assign(grade, NIGHT, { exposure: 1.18, gain: [1.04, 1, 1], bloom: .6, focus: [-.4, 1, -.7], aperture: 5, vignette: .45, captionY: .80 });
    },

    hand(t) { rhyme(t, { rig: small, sleeve: sleeveKid, age: 'child', arrive: mark('hand_drops'), rise: mark('claw_rises'), stopShort: true, end: shot('hand').end }); },

    sixteen(t) {
      const a = mark('sixteen_in'), b = mark('rabbit_up'), s = shot('sixteen');
      room.dress('teen'); room.blanketTeen.drape(t, { body: 0, from: -.8, flat: .3 }); on(teen, bunny, mun); hide(.12, -.86, .42, .16);
      teen.position.set(-.30, BED.top + .02, -.92); teen.scale.setScalar(1.12); teen.rotation.y = .62;
      const calm = ramp(t, b + .9, .8); teen.sob((Math.max(0, noise(t * 2.1, 4)) * .075 + Math.abs(Math.sin(t * 7.5)) * .018 * Math.max(0, noise(t * .9, 9))) * (1 - calm) + .02 - calm * .07);
      // Two nudges, then it tips onto the mattress beside her.
      const lift = keys(t, [[b + .05, 0], [b + .45, .52, ease.out], [b + .7, .46], [b + 1.1, 1, ease.back]]), y = lerp(.30, BED.top + .035, lift);
      bunny.position.set(.27, y, lerp(BED.front + .13, BED.front - .12, ramp(t, b + .75, .4))); bunny.scale.setScalar(1.05); bunny.rotation.set(-.12 * (1 - lift), -.45, keys(t, [[b + 1.1, 0], [b + 1.35, .16, ease.soft], [b + 1.6, .11]])); bunny.visible = t > b;
      bunny.pose({ earL: [0, 0, .35 + noise(t * 2) * .03], earR: [0, 0, -.1 - .5 * ramp(t, b + .7, .4)], head: [.1, 0, 0] });
      mun.act({ open: .78 * blink(t, 3, 2.4), look: [keys(t, [[a, -.35], [b, -.35], [b + .4, .2], [b + 1.4, -.3]]), .72], pupil: .68, slant: .30, glow: 1.15, tear: .35 });
      room.fairy(.85, t); room.light({ t, night: 0, ambient: .50, moonlight: 1.9, air: .06, keyLight: .30, keyFrom: [1.4, 1.6, 1.9], keyTo: [-.2, .9, -.8], keyColor: 0x9db4ff });
      const p = ramp(t, s.start, s.end - s.start, ease.soft), h = handheld(t, .008); frame(camera, { from: [lerp(.28, .12, p) + h[0], lerp(1.02, .80, p) + h[1], lerp(2.5, 1.75, p)], at: [lerp(-.12, -.04, p), lerp(.86, .70, p), -.8], size: lerp(1.5, 1.05, p) });
      Object.assign(grade, NIGHT, { bloom: .95, focus: [-.1, .9, -.6], aperture: 14, vignette: .5, sat: 1.0, captionY: .885 });
    },

    leaving(t) {
      const a = mark('door_closes'), y = mark('years_start'), s = shot('leaving'), years = ramp(t, y - .1, s.end - y + .1, ease.in) * 5.5 + ramp(t, y - .1, 2) * 1.5;
      room.dress(t < y - .1 ? 'boxes' : 'home'); on(mun); hide(-.2, -.9, .42, .165); if (room.age.boxes.visible) room.age.home.visible = true;
      const shut = ramp(t, a, .55, ease.in); room.door(lerp(1.0, 0, shut));
      // Morning, then days that pass faster than he can count.
      const day = t < y - .1 ? 1 : .5 + .5 * Math.cos(years * TAU), phase = years % 1, sweep = t < y - .1 ? .15 : Math.sin(phase * TAU) * 2.6; room.sky(day);
      const warm = new THREE.Color(0x9dbcff).lerp(new THREE.Color(0xffd9a0), day).getHex();
      room.light({ t, night: 0, moonlight: lerp(1.7, 4.6, day), color: warm, from: [-.6 + sweep, 3.3, -4.4], to: [.1 - sweep * .25, 0, -.1], ambient: lerp(.5, 2.1, day), top: day > .5 ? 0xbfcdf5 : 0x8fa6f0, hall: .55 * (1 - shut), air: lerp(.07, .15, day) });
      const sad = ramp(t, line('l12').start - .2, .8); mun.act({ open: lerp(.66, .42, ramp(t, y, 3)) * blink(t * (1 + ramp(t, y, 2)), 8, 2.1), look: [keys(t, [[a + .2, -.8], [line('l11').start, -.8], [line('l11').start + .8, -.1]]), .18], pupil: .6, slant: .34, glow: 1.0, tear: .25 * sad });
      const p = ramp(t, a + .6, s.end - a - .6, ease.inOut), h = handheld(t, .006); frame(camera, { from: [lerp(.34, -.14, p) + h[0], lerp(1.22, .26, p) + h[1], lerp(2.95, 1.05, p)], at: [lerp(-.15, -.2, p), lerp(.98, .25, p), -.8], size: lerp(2.15, .78, p) });
      Object.assign(grade, { exposure: lerp(1.25, 1.12, day), captionY: .835, bloom: .6, sat: lerp(.95, .84, p), focus: [-.2, .3, -.7], aperture: 8 * p, vignette: .5, lift: [.012, .012, .03], gain: [1.02, 1, .99] });
    },

    'return'(t) {
      const a = mark('door_opens'), q = line('l14').start; room.dress('theo'); room.blanketTheo.drape(t, { body: 0, from: -.62 }); room.sky(0);
      const open = ramp(t, a + .05, .95, ease.out); room.door(1.35 * open);
      if (t < q - .12) {
        // His view of the world for nine years: a slot of floor, and whoever walks through it.
        on(big, little); room.shade.visible = false;
        const w = ramp(t, a + .55, 1.75, ease.linear), k = ramp(t, a + .35, 1.5, ease.linear), path = (u, x, z) => [lerp(DOOR.x - .75, x, u), 0, lerp(DOOR.z - .05, z, u)];
        big.position.set(...path(w, -.80, -.02)); big.rotation.y = lerp(Math.PI * .62, Math.PI, ramp(t, a + 2.0, .5)); big.walk(w * 1.65, between(t, a + .5, a + 2.4, .15, .3));
        little.position.set(...path(k, -.30, -.06)); little.rotation.y = Math.PI * .60 + ramp(t, a + 1.6, .35) * Math.PI * .4; little.walk(k * 2.1, between(t, a + .3, a + 1.95, .12, .2));
        const hop = ramp(t, a + 2.05, .34, ease.in); little.position.y = -.05 * Math.sin(ramp(t, a + 1.88, .18) * Math.PI) + hop * 1.1; room.dip(between(t, a + 2.3, a + 2.9, .08, .5));
        room.light({ t, night: .7, hall: 1.5 * open, ambient: .95, air: .03, moonlight: 1.2, keyLight: .55, keyFrom: [.6, .5, 1.9], keyTo: [-.7, .1, .0], keyColor: 0xffc890 });
        const h = handheld(t, .005); frame(camera, { from: [.12 + h[0], .125 + h[1], -1.38], at: [-1.02, .235, .30], fov: 58 });
        Object.assign(grade, NIGHT, { exposure: 1.5, gain: [1.06, 1, .95], bloom: .7, focus: [-.6, .1, -.05], aperture: 7, vignette: .4, captionY: .76 });
      } else {
        room.shade.visible = true; on(mun); hide(-.2, -.92, .42, .17); const wide = ramp(t, q + .06, .16, ease.out), soft = ramp(t, line('l15').start + .15, .6);
        mun.act({ open: lerp(.62, 1.25, wide) * (t > q + .5 ? blink(t + .4, 5, 1.7) : 1), look: [keys(t, [[q, -.2], [q + .5, .05]]), lerp(.15, .62, wide)], pupil: keys(t, [[q, .5], [q + .15, .22, ease.out], [line('l15').start, .24], [line('l15').start + .7, .82]]), slant: .28 * soft, glow: 1.35, tear: .75 * soft });
        mun.bone.head.rotation.z = .07 * soft; room.light({ t, night: .6, hall: 1.2, ambient: .40, air: .04, moonlight: 1.2 }); under(t, .06 + .12 * ramp(t, q, 2.5, ease.linear));
        Object.assign(grade, NIGHT, { gain: [1.05, 1, .97], bloom: .85, focus: [-.2, .2, -.72], aperture: 34, vignette: .6 });
      }
    },

    touch(t) {
      const last = line('l18').start - .35, s17 = line('l17').start - .25;
      if (t < s17) return rhyme(t, { rig: grown, sleeve: sleeveGrown, age: 'theo', arrive: mark('hand_returns'), rise: mark('claw_again'), contact: mark('contact'), end: s17 });
      if (t < last) {
        room.dress('theo'); room.blanketTheo.drape(t, { two: true, from: -.62 }); on(mun); hide(-.2, -.92, .42, .17); room.door(0);
        const p = ramp(t, s17, last - s17, ease.linear); mun.act({ open: lerp(1.05, .8, p) * blink(t + .55, 5, 1.9), look: [-.12, .55], pupil: .88, slant: .34, squint: .22 * p, glow: 1.3, tear: 1 }); mun.bone.head.rotation.z = .08; talk(t, .10, .3);
        room.light({ t, night: .6, ambient: .36, air: .04 }); under(t, .10 + .10 * p); Object.assign(grade, NIGHT, { gain: [1.05, 1, .98], bloom: .95, focus: [-.2, .2, -.72], aperture: 34, vignette: .6 }); return;
      }
      // Both of them asleep, and one hand still hanging down. This time somebody is holding it.
      room.dress('theo'); room.blanketTheo.drape(t, { two: true, from: -.60 }); on(mun, mayaGrown, theo, grown, sleeveGrown, paw); room.door(0);
      tucked(theo, -1.20, .88, t + 1, -.66); theo.position.y += .03; theo.rotation.z = .42; tucked(mayaGrown, -.84, 1.12, t, -.95); hide(-.46, -.86, .42, .165);
      const tip = dangle(grown, sleeveGrown, -.24, 1, t, 1.12); hold(tip, t); const p = ramp(t, last, shot('touch').end - last, ease.linear);
      mun.act({ open: lerp(.8, .5, ramp(t, last + 1.2, 1.2)) * blink(t, 3, 2.6), look: [.55, .5], pupil: .78, slant: .26, squint: .3, glow: 1.25, tear: .8 });
      room.light({ t, night: 1.25, ambient: .62, air: .13, moonlight: 3.0, keyLight: .30, keyFrom: [-.3, 1.4, 2.4], keyTo: [-.4, .6, -.6], keyColor: 0xffcf9a }); const h = handheld(t, .006); frame(camera, { from: [lerp(-.34, -.30, p) + h[0], lerp(.72, .96, p) + h[1], lerp(1.75, 2.5, p)], at: [lerp(-.42, -.42, p), lerp(.60, .84, p), -.75], size: lerp(1.22, 1.66, p) });
      Object.assign(grade, NIGHT, { exposure: 1.22, gain: [1.05, 1, .98], bloom: .8, focus: [-.3, .5, -.45], aperture: 9, vignette: .5, captionY: .86 });
    },

    again(t) {
      const a = mark('creak_again'), b = line('l19').start, c = mark('eyes_close'); room.dress('theo'); room.blanketTheo.drape(t, { two: true }); on(mun); hide();
      const grin = ramp(t, b - .15, .35, ease.out), shut = ramp(t, c + .02, .16, ease.in);
      mun.act({ open: keys(t, [[a, .7], [a + .2, .7], [a + .32, 1.1, ease.out], [b - .15, 1.05], [b + .2, .78]]) * (1 - shut) * (t < a + .3 ? blink(t, 1, 5) : 1), look: keys(t, [[a + .18, [-.1, .4]], [a + .34, [.75, .12], ease.out], [b - .2, [.75, .12]], [b, [0, .05]]]), pupil: keys(t, [[a + .2, .7], [a + .36, .28, ease.out], [b, .40]]), slant: lerp(.1, -.27, grin), squint: .46 * grin, glow: 1.6, tear: .55 * (1 - grin) });
      mun.talk((grin * .13 + T.mouth('mun', t).open * .13) * (1 - shut), .25, 1.3 * grin); mun.bone.head.rotation.z = -.07 * grin;
      room.light({ t, night: .55, ambient: .34, air: .05 }); under(t, .02 + .12 * grin); Object.assign(grade, NIGHT, { bloom: .85, focus: [-.2, .2, -.72], aperture: 34, vignette: .62, captionY: .86, black: ramp(t, c + .12, .16) });
    },
  };

  /** Claw and fingers closed around each other, at the fingertips `tip`. */
  function hold(tip, t) { const b = Math.sin(t * 1.5) * .003; paw.position.set(tip[0] + .035, tip[1] - .052 + b, tip[2] - .040); paw.rotation.set(.10, .12, .42); paw.scale.setScalar(1.05); paw.curl(1.0); grown.curl(.5, .2, t); }

  // The hand over the edge of the bed. Same lens, same light, same blocking, years apart.
  function rhyme(t, { rig, sleeve, age, arrive, rise, contact = null, end }) {
    const adult = rig === grown, k = adult ? 1.12 : 1, X = -.30; room.door(0); room.dress(age); const blanket = adult ? room.blanketTheo : room.blanketChild; blanket.drape(t, { from: -.02, body: .35 });
    on(rig, sleeve, mun, paw); const down = adult ? ramp(t, arrive + .1, 1.25, ease.inOut) : ramp(t, arrive - .5, .75, ease.out), tip = dangle(rig, sleeve, X, down, t, k, adult);
    hide(X - .09, -.86, .37, .145); const up = ramp(t, rise, adult ? 1.25 : 1.5, ease.inOut), c = contact ? ramp(t, contact - .06, .34, ease.soft) : 0;
    // As a child's hand: it stops a thumb's width short, trembles, and goes back down.
    const back = contact ? 0 : ramp(t, line('l07').end - .55, 1.1, ease.inOut), gap = contact ? lerp(.030, 0, c) : .034, shy = between(t, rise + .9, contact || end, .4, .3);
    const away = [tip[0] + .36, -.28, tip[2] - .02], near = [tip[0] + .078, tip[1] - gap - .168, tip[2] - .012], closed = [tip[0] + .035, tip[1] - .052, tip[2] - .040], go = up * (1 - back);
    const at = away.map((v, i) => lerp(lerp(v, near[i], go), closed[i], c)); paw.position.set(at[0] + noise(t * 6, 2) * .0022 * shy, at[1] + noise(t * 5, 3) * .003 * shy, at[2]); paw.scale.setScalar(1.05);
    paw.rotation.set(lerp(-.04, .10, c), .12, .42); paw.curl(lerp(.22 + .12 * shy + back * .5, .95, c)); rig.curl(adult ? lerp(lerp(.5, .14, down), .5, c) : .46 + Math.sin(t * 1.55) * .02, adult ? down * .75 * (1 - c) + .2 * c : .1, t);
    const soft = adult ? ramp(t, arrive + .5, 1) : .4; mun.act({ open: (adult ? 1.12 : .95) * blink(t, adult ? 7 : 4, 3.1), look: [-.14, keys(t, [[arrive, .5], [arrive + 1, .80]])], pupil: lerp(.6, .86, adult ? soft : go), slant: .30 * Math.max(soft, back), glow: 1.25, tear: adult ? soft : .0 }); mun.talk(0);
    room.light({ t, night: adult ? .75 : .55, ambient: .50, moonlight: 1.6, air: .03, keyLight: .72 + c * .55, keyFrom: [-1.5, 1.35, .9], keyTo: [X, .45, -.42], keyColor: adult ? 0xd5dcff : 0xaec6ff });
    const p = ramp(t, arrive, end - arrive, ease.linear), h = handheld(t, .004); frame(camera, { from: [X - .10 + h[0], .36 + h[1], lerp(1.05, .90, p)], at: [X + .01, .405, -.45], size: lerp(.62, .52, p) });
    Object.assign(grade, NIGHT, { exposure: 1.2, gain: adult ? [1.05, 1, .98] : [.98, 1, 1.04], bloom: .7 + c * .4, focus: tip, aperture: 9, vignette: .5, captionY: .135 });
  }

  return t => { room.shade.visible = true; room.dip(0); room.fairy(0); room.sky(0); room.door(0); room.wardrobeDoor(0); mun.rotation.set(0, 0, 0); shots[T.shotAt(t).id](t); };
}
