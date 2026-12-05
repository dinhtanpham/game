import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { ARM_HANG, BALL_OF_FOOT, buildBody, HAND, KNEE_TO_SOLE } from './playerBody';
import { buildHead } from './playerHead';
import { HEAD_HEIGHT, HEIGHT, RIG, SOLE } from './playerProportions';
import type { PlayerMaterials } from './playerShapes';

const plain = () => new THREE.MeshBasicMaterial();
const materials: PlayerMaterials = { skin: plain(), cloth: plain(), hair: plain(), metal: plain(), lens: plain(), eye: plain(), print: plain(), jacket: plain() };
const head = buildHead(materials), body = buildBody(materials);
const arms = ([-1, 1] as const).map(side => body.arm(side)), legs = ([-1, 1] as const).map(side => body.leg(side));
const parts = [head.group, body.torso, body.hips, ...arms.flatMap(arm => [arm.upper, arm.fore]), ...legs.flatMap(leg => [leg.thigh, leg.shin])];

function meshes(part: THREE.Object3D) {
  const found: THREE.Mesh[] = [];
  part.traverse(object => { if (object instanceof THREE.Mesh) found.push(object); });
  return found;
}

function box(part: THREE.Object3D) {
  part.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(part);
}

function firstFacingSurface(target: THREE.Object3D | THREE.Object3D[], from: [number, number, number], along: [number, number, number]) {
  const targets = [target].flat();
  for (const each of targets) each.updateMatrixWorld(true);
  return new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(...along).normalize()).intersectObjects(targets, true)[0];
}

test('the whole of her costs at most 40 draw calls and 30 000 triangles', () => {
  const all = parts.flatMap(meshes);
  const triangles = all.reduce((sum, mesh) => sum + mesh.geometry.getIndex()!.count / 3, 0);
  const shadowDisc = 1;
  assert.ok(all.length + shadowDisc <= 40, `${all.length + shadowDisc} draw calls`);
  assert.ok(triangles <= 30000, `${triangles} triangles`);
});

test('parts that share a bone share a mesh for each material', () => {
  for (const part of [body.torso, body.hips, ...arms.flatMap(arm => [arm.upper, arm.fore]), ...legs.flatMap(leg => [leg.thigh, leg.shin])]) {
    const used = meshes(part).map(mesh => mesh.material);
    assert.equal(new Set(used).size, used.length);
  }
});

test('every point of every part is finite and has a normal of length one', () => {
  for (const mesh of parts.flatMap(meshes)) {
    const { position, normal } = mesh.geometry.attributes;
    for (let k = 0; k < position.count; k++) {
      assert.ok([position.getX(k), position.getY(k), position.getZ(k)].every(value => Number.isFinite(value) && Math.abs(value) < 2));
      const length = Math.hypot(normal.getX(k), normal.getY(k), normal.getZ(k));
      assert.ok(Math.abs(length - 1) < 1e-3, `a normal of length ${length}`);
    }
  }
});

test('her head is as tall as her proportions say and tops her full height', () => {
  assert.ok(Math.abs(box(head.group).max.y - (SOLE + HEIGHT)) < 0.004, `the top of her hair is at ${box(head.group).max.y}`);
  assert.ok(Math.abs(box(head.jaw).min.y - (SOLE + HEIGHT - HEAD_HEIGHT)) < 0.004, `her chin is at ${box(head.jaw).min.y}`);
});

test('her eyes can blink, her jaw can drop and her ponytail hangs as a chain of three', () => {
  assert.equal(head.lids.length, 2);
  assert.ok(head.lids[0].position.x < 0 && head.lids[1].position.x > 0);
  assert.equal(head.ponytail.length, 3);
  assert.equal(head.ponytail[1].parent, head.ponytail[0]);
  assert.equal(head.ponytail[2].parent, head.ponytail[1]);
  assert.ok(meshes(head.jaw).length === 1 && head.jaw.parent !== null);
});

test('her soles lie where the skeleton puts the ground', () => {
  for (const leg of legs) assert.ok(Math.abs(box(leg.shin).min.y + (RIG.hip[1] - RIG.thigh - SOLE)) < 0.002, `${box(leg.shin).min.y}`);
});

test('the grip point at the end of the forearm lies in the middle of her palm', () => {
  assert.ok(Math.abs((HAND.wrist + HAND.knuckles) / 2 + RIG.forearm) < 0.002, `her palm runs from ${HAND.wrist} to ${HAND.knuckles}`);
  arms.forEach((arm, i) => {
    const side = i ? 1 : -1, grip = -RIG.forearm;
    const { min } = box(arm.fore);
    assert.ok(min.y < HAND.knuckles - 0.03 && min.y > HAND.knuckles - 0.07, `her fingers end at ${min.y}`);
    const breadth = (y: number) => 0.2 - (firstFacingSurface(arm.fore, [0.002, y, 0.2], [0, 0, -1])?.distance ?? 0.2);
    assert.ok(breadth(HAND.wrist) < 0.8 * breadth(grip), `her arm is ${breadth(HAND.wrist)} broad at the wrist and ${breadth(grip)} at the grip`);
    assert.ok(breadth(HAND.knuckles + 0.02) > 0.9 * breadth(grip), `her hand is ${breadth(HAND.knuckles + 0.02)} broad by the knuckles`);
    for (const from of [-side, side]) {
      const skin = firstFacingSurface(arm.fore, [from * 0.2, grip, 0.002], [-from, 0, 0]);
      assert.ok(skin && 0.2 - skin.distance > 0.008 && 0.2 - skin.distance < 0.02, `the grip point lies ${skin ? 0.2 - skin.distance : 'outside'} under her skin`);
      if (from === -side) assert.ok(Math.abs(0.2 - skin.distance - HAND.palm) < 0.0015, `the skin of her palm is ${0.2 - skin.distance} from the forearm's axis`);
    }
  });
});

test('the ball of her foot lies on the sole, between the middle of the shoe and the toe', () => {
  legs.forEach((leg, i) => {
    const side = i ? 1 : -1, { min, max } = new THREE.Box3().setFromObject(leg.shin.children[0]);
    const sole = firstFacingSurface(leg.shin, [side * BALL_OF_FOOT.out, -1, -BALL_OF_FOOT.ahead], [0, 1, 0]);
    assert.ok(sole && Math.abs(sole.point.y + BALL_OF_FOOT.below) < 0.001, `her sole is at ${sole?.point.y} under the ball`);
    const fromToe = (-BALL_OF_FOOT.ahead - min.z) / 0.26;
    assert.ok(Math.abs(min.y + KNEE_TO_SOLE) < 0.001 && max.z < 0.1 && fromToe > 0.25 && fromToe < 0.38, `the ball lies ${fromToe} of a 26 cm shoe from its toe`);
  });
});

test('her left side mirrors her right', () => {
  const mirror = (a: THREE.Object3D, b: THREE.Object3D) => {
    const left = box(a), right = box(b);
    assert.ok(Math.abs(left.min.x + right.max.x) < 1e-6 && Math.abs(left.max.x + right.min.x) < 1e-6);
    assert.ok(Math.abs(left.min.y - right.min.y) < 1e-6 && Math.abs(left.max.z - right.max.z) < 1e-6);
  };
  mirror(arms[0].upper, arms[1].upper);
  mirror(arms[0].fore, arms[1].fore);
  mirror(legs[0].thigh, legs[1].thigh);
  mirror(legs[0].shin, legs[1].shin);
});

test('nothing shows through the back of her heels', () => {
  const ground = -(RIG.hip[1] - RIG.thigh - SOLE);
  legs.forEach((leg, i) => {
    const side = i ? 1 : -1;
    for (let up = 0.045; up < 0.093; up += 0.008) {
      for (let across = -0.008; across < 0.0081; across += 0.004) {
        const hit = firstFacingSurface(leg.shin, [side * 0.005 + across, ground + up, 0.5], [0, 0, -1]);
        assert.ok(hit && hit.point.z > 0.03, `a ray ${up} above her ${i ? 'right' : 'left'} sole, ${across} off the middle, ${hit ? `passes the heel and stops at z = ${hit.point.z}` : 'passes through the shoe'}`);
      }
    }
  });
});

test('thigh and shin are lit alike where they meet at the knee', () => {
  const level = (part: THREE.Object3D, y: number) => meshes(part).flatMap(mesh => {
    const { position, normal } = mesh.geometry.attributes, found: number[] = [];
    for (let k = 0; k < position.count; k++) if (Math.abs(position.getY(k) - y) < 1e-5) found.push(normal.getY(k));
    return found;
  });
  for (const leg of legs) {
    const above = level(leg.thigh, -RIG.thigh), below = level(leg.shin, 0);
    assert.ok(above.length >= 20 && below.length >= 20);
    for (const tilt of [...above, ...below]) assert.ok(Math.abs(tilt) < 0.06, `a normal at the knee tilts by ${tilt}`);
  }
});

test('from behind her shoulder runs down into the sleeve without a step or a notch', () => {
  const fresh = buildBody(materials);
  for (const side of [-1, 1] as const) {
    const joint = new THREE.Group();
    joint.position.set(side * RIG.shoulder[0], RIG.shoulder[1], 0);
    joint.rotation.z = side * ARM_HANG;
    const arm = fresh.arm(side);
    joint.add(arm.upper);
    arm.followShoulder(joint.quaternion);
    for (const part of fresh.coat) part.removeFromParent();
    const height = (x: number) => Math.max(...[-0.03, -0.02, -0.015, -0.01, -0.005, 0, 0.005, 0.01, 0.015, 0.02, 0.03, 0.04].map(z => firstFacingSurface([fresh.torso, joint], [side * x, 2, z], [0, -1, 0])?.point.y ?? 0));
    const step = 0.003, slopes: number[] = [];
    for (let x = 0.09; x < 0.195; x += step) slopes.push((height(x + step) - height(x)) / step);
    slopes.forEach((slope, k) => {
      const x = (0.09 + k * step).toFixed(3);
      assert.ok(slope < 0.05, `the line rises at x = ${x} (slope ${slope})`);
      if (k) assert.ok(slope < slopes[k - 1] + 0.3, `the line flattens at x = ${x} (slope ${slopes[k - 1]} then ${slope})`);
    });
  }
});

test('with the arm raised the top of the sleeve bends from the chest to the arm, ring by ring', () => {
  const columns = 17, rings = 10;
  const ring = (mesh: THREE.Mesh, row: number) => {
    const position = mesh.geometry.getAttribute('position');
    return Array.from({ length: columns - 1 }, (_, k) => mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(position, row * columns + k)));
  };
  const facing = (points: THREE.Vector3[]) => new THREE.Vector3().crossVectors(points[4].clone().sub(points[0]), points[8].clone().sub(points[0])).normalize();
  for (const [swing, out] of [[2, ARM_HANG], [2.7, 0.51], [3.1, 0.2]]) {
    for (const side of [-1, 1] as const) {
      const fresh = buildBody(materials), arm = fresh.arm(side), sleeve = arm.upper.children[0] as THREE.Mesh;
      const joint = new THREE.Group();
      joint.position.set(side * RIG.shoulder[0], RIG.shoulder[1], 0);
      joint.add(arm.upper);
      joint.updateMatrixWorld(true);
      const hanging = Array.from({ length: rings }, (_, row) => ring(sleeve, row));
      joint.rotation.set(swing, 0, side * out);
      joint.updateMatrixWorld(true);
      const carried = Array.from({ length: rings }, (_, row) => ring(sleeve, row));
      arm.followShoulder(joint.quaternion);
      const raised = Array.from({ length: rings }, (_, row) => ring(sleeve, row));

      const moved = (from: THREE.Vector3[], to: THREE.Vector3[]) => Math.max(...from.map((point, k) => point.distanceTo(to[k])));
      assert.ok(moved(hanging[1], raised[1]) < 1e-6, `the ring at the chest moved by ${moved(hanging[1], raised[1])}`);
      assert.ok(moved(carried[rings - 1], raised[rings - 1]) < 1e-6, `the ring at the arm lags by ${moved(carried[rings - 1], raised[rings - 1])}`);
      for (const point of raised[1]) {
        const shirt = firstFacingSurface(fresh.torso, [side, point.y, point.z], [-side, 0, 0]);
        assert.ok(shirt && shirt.point.x * side > point.x * side, `the ring at the chest shows outside the shirt at ${point.toArray()}`);
      }
      let turned = 0;
      for (let row = 2; row < rings; row++) {
        const step = facing(raised[row - 1]).angleTo(facing(raised[row]));
        assert.ok(step < 0.75, `the sleeve folds by ${step} rad between rings ${row - 1} and ${row} with the arm at ${swing}`);
        turned += step;
      }
      assert.ok(turned > 1.2, `the rings turn by only ${turned} rad in all`);
    }
  }
});

test('however the arm is raised, each sleeve stays inside the sphere it is culled by', () => {
  for (const side of [-1, 1] as const) {
    const arm = buildBody(materials).arm(side), sleeve = arm.upper.children[0] as THREE.Mesh;
    const joint = new THREE.Group();
    joint.add(arm.upper);
    for (const swing of [0, 2, 3.1]) {
      joint.rotation.set(swing, 0, side * ARM_HANG);
      arm.followShoulder(joint.quaternion);
      const sphere = sleeve.geometry.boundingSphere, position = sleeve.geometry.getAttribute('position'), point = new THREE.Vector3();
      assert.ok(sphere, `her ${side > 0 ? 'right' : 'left'} sleeve has no sphere of its own`);
      let outside = 0;
      for (let k = 0; k < position.count; k++) outside = Math.max(outside, point.fromBufferAttribute(position, k).distanceTo(sphere.center) - sphere.radius);
      assert.ok(outside <= 0, `with the arm at ${swing} rad her ${side > 0 ? 'right' : 'left'} sleeve leaves its sphere of radius ${sphere.radius.toFixed(3)} by ${(outside * 1000).toFixed(1)} mm`);
    }
  }
});
