import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Navigation } from './navigation';

const street = [{ line: [{ x: -100, z: 0 }, { x: 100, z: 0 }] }];

test('the marked way leaves the street for a place only where she can walk straight to it', () => {
  // A house stands between the street and the yard behind it.
  const navigation = new Navigation(new THREE.Scene(), street, ({ x, z }) => !(Math.abs(x) < 10 && z > 2 && z < 5));
  navigation.go({ x: -50, z: 0 }, { x: 0, z: 8 });
  assert.deepEqual(navigation.route.at(-1), { x: 0, z: 0 });
  navigation.go({ x: -50, z: 0 }, { x: 20, z: 8 });
  assert.deepEqual(navigation.route.slice(-2), [{ x: 20, z: 0 }, { x: 20, z: 8 }]);
});

test('she has not arrived while a canal still lies between her and the place', () => {
  // Streets on both banks of a canal, joined by a bridge 90 m along.
  const banks = [{ line: [{ x: 0, z: 0 }, { x: 90, z: 0 }, { x: 90, z: 5.8 }, { x: 0, z: 5.8 }] }];
  const navigation = new Navigation(new THREE.Scene(), banks, ({ x, z }) => z < 1 || z > 4.8 || Math.abs(x - 90) < 2);
  navigation.go({ x: 10, z: 0 }, { x: 10, z: 5.8 }, 'Bờ bên kia');
  const near = navigation.update({ x: 10, z: 0.5 }, 1);
  assert.ok(near && near[0] !== '✓' && /1[5-9]\d m/.test(near[2]), `${near}`);
  // Straying along the near bank does not count either, however close the far bank is.
  assert.notEqual(navigation.update({ x: 10, z: 0.9 }, 2)?.[0], '✓');
  assert.equal(navigation.update({ x: 13, z: 5.6 }, 3)?.[0], '✓');
});
