import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOME, FAMILY_MART } from '../config/locations';
import { toWorld, toLngLat, nearestOnLine, distance } from './worldCoords';

test('home is the origin and meter coordinates round-trip at the actual destination',()=>{
  assert.deepEqual(toWorld(HOME),{x:0,z:0});
  const result=toLngLat(toWorld(FAMILY_MART));
  assert.ok(Math.abs(result[0]-FAMILY_MART[0])<1e-10);
  assert.ok(Math.abs(result[1]-FAMILY_MART[1])<1e-10);
  assert.ok(distance(toWorld(HOME),toWorld(FAMILY_MART))>400);
});
test('street projection clamps to segment endpoints instead of extending an invisible street',()=>{
  const line=[{x:0,z:0},{x:10,z:0}];
  assert.deepEqual(nearestOnLine({x:20,z:3},line).point,{x:10,z:0});
  assert.deepEqual(nearestOnLine({x:5,z:3},line).point,{x:5,z:0});
  assert.equal(nearestOnLine({x:5,z:3},line).distance,3);
});
