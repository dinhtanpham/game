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
