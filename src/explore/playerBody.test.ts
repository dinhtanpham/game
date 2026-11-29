import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildBody } from './playerBody';
import { buildHead } from './playerHead';
import { HEAD_HEIGHT, HEIGHT, RIG, SOLE } from './playerProportions';
import type { PlayerMaterials } from './playerShapes';

const plain = () => new THREE.MeshBasicMaterial();
const materials: PlayerMaterials = { skin: plain(), cloth: plain(), hair: plain(), metal: plain(), lens: plain(), eye: plain(), print: plain() };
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

test('the grip point at the end of the forearm lies in her palm', () => {
  for (const arm of arms) {
    const { min, max } = box(arm.fore);
    assert.ok(max.y > 0 && min.y < -RIG.forearm - 0.08 && min.y > -RIG.forearm - 0.15, `her hand ends at ${min.y}`);
  }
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
