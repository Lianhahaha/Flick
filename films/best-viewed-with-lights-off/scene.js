import { direct } from '/stage/library/direct.js';
import { THREE, put, ease, ramp, noise } from '/stage/kit.js';

// Bolt's chest flashlight: a lens on his chest, a real spotlight, and a faint visible cone.
// Everything below is a pure function of t.
let lens, lensMat, spot, cone, coneMat;
const v = (x, y, z) => new THREE.Vector3(x, y, z), mix = (a, b, u) => a.clone().lerp(b, u);

export default direct({
  build(stage) {
    const bolt = stage.actors.bolt, W = bolt.plan.torso;
    lensMat = new THREE.MeshBasicMaterial({ color: 0x333840 });
    lens = put(bolt.bone.chest, new THREE.CylinderGeometry(W * .3, W * .34, W * .12, 24), lensMat, [0, .03, W * .9]);
    lens.rotation.x = Math.PI / 2; lens.castShadow = false;

    spot = new THREE.SpotLight(0xf4f8ff, 0, 9, .2, .45, 1); spot.castShadow = false;
    stage.scene.add(spot, spot.target);

    const g = new THREE.ConeGeometry(1, 1, 32, 1, true); g.translate(0, -.5, 0); g.rotateX(-Math.PI / 2);   // apex at origin, opening along +z
    coneMat = new THREE.MeshBasicMaterial({ color: 0xe8f2ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    cone = new THREE.Mesh(g, coneMat); cone.castShadow = false; cone.renderOrder = 5; stage.scene.add(cone);
  },

  after(t, stage) {
    const id = stage.T.shotAt(t).id, at = m => stage.when(m, id), bolt = stage.actors.bolt;
    bolt.updateMatrixWorld(true);
    const from = lens.getWorldPosition(v(0, 0, 0)), yaw = bolt.rotation.y;
    const ahead = (d = 2.2, y = .15) => v(from.x + Math.sin(yaw) * d, y, from.z + Math.cos(yaw) * d);
    let power = 0, aim = ahead();

    if (id === 'patrol') {
      const on = at('flashlight_on'), plaque = at('beam_on_plaque'), p = stage.props.plaque;
      power = t < on ? 0 : t < on + .12 ? (noise(t * 60, 4) > 0 ? 1 : .2) : 1;
      // Across the blank "sky" above the hall, then down onto the plaque, then ahead as he rolls on.
      const sweep = ramp(t, on + .3, plaque - on - .9, ease.inOut);
      const sky = v(-1.5 + 2.9 * sweep, 2.35 + .15 * Math.sin(sweep * Math.PI), -1.5);
      const sign = v(p.position.x, p.position.y + (p.tall || .9) * .72, p.position.z + .05);
      aim = mix(sky, sign, ramp(t, plaque - .55, .5, ease.inOut));
      aim = mix(aim, ahead(), ramp(t, at('l02') + .3, .8, ease.inOut));
    } else if (id === 'mouse') {
      power = 1; const m = stage.actors.mouse.position;
      aim = mix(ahead(), v(m.x, .14, m.z), ramp(t, at('mouse_dart') + .5, .35, ease.out));
    } else if (id === 'blackout') {
      const cut = at('power_cut'), dies = at('flashlight_dies');
      const brown = ramp(t, cut, dies - cut, ease.in), flick = noise(t * 23, 7) > .35 - brown * .9 ? 1 : .15;
      power = t < cut ? 1 : t < dies ? (1 - brown * .75) * flick : 0;
      aim = ahead(1.8, .05);
    } else if (id === 'button') {
      const back = at('power_returns'), off = at('bolt_clicks_off');
      power = t < back ? 0 : t < off ? (noise(t * 40, 2) > -.2 ? .9 : .2) * ramp(t, back, .15) : 0;
      aim = ahead(1.6, .3);
    }

    lensMat.color.setHex(0x333840).lerp(new THREE.Color(0xf4f8ff).multiplyScalar(2.4), power);
    spot.position.copy(from); spot.target.position.copy(aim); spot.target.updateMatrixWorld(); spot.intensity = 28 * power;

    const len = Math.min(from.distanceTo(aim), 6), r = Math.tan(spot.angle) * len * .85;
    cone.visible = power > .01 && bolt.visible; cone.position.copy(from); cone.lookAt(aim); cone.scale.set(r, r, len); coneMat.opacity = .07 * power;
  },
});
