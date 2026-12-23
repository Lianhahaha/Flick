// What is solid, and where its top is: so that nobody films from inside a mountain or sinks into a stair.
import { THREE } from '../kit.js';

const probe = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), ray = new THREE.Raycaster(), UP = new THREE.Vector3(.137, 1, .091).normalize(), DOWN = new THREE.Vector3(0, -1, 0), at = new THREE.Vector3();
/** Every side of a mesh that a ray crosses, front and back. */
function crossings(m, from, way, far) { ray.set(from, way); ray.near = 0; ray.far = far; const hits = [], own = m.material; m.material = probe; m.raycast(ray, hits); m.material = own; return hits.sort((a, b) => a.distance - b.distance); }

/** The first of these parts that a point is inside of: an odd number of walls between it and the sky. solids: [{ m, box }] */
export function inside(solids, p) { return solids.find(({ m, box }) => box.containsPoint(p) && new Set(crossings(m, p, UP, 1e4).map(h => h.distance.toFixed(4))).size % 2 === 1) || null; }

/** The top of whatever somebody's feet have sunk into, if it is less than `reach` above them; or null. */
export function footing(solids, [x, y, z], reach) {
  let top = null; for (const { m, box } of solids) {
    if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z || box.max.y < y + .02 || box.min.y > y + .3 || Math.min(box.max.x - box.min.x, box.max.z - box.min.z) < .9) continue;
    const hit = crossings(m, at.set(x, y + reach, z), DOWN, reach - .02)[0]; if (hit && !inside([{ m, box }], at)) top = Math.max(top ?? -Infinity, hit.point.y);
  }
  return top;
}
