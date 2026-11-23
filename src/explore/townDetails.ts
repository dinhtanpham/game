import * as THREE from 'three';
import { insidePolygon } from '../engine/streetMap';
import { distance, nearestOnLine, type Point } from '../engine/worldCoords';
import { roadClass, type DistrictData, type WalkableDistrict } from './district';
import { Solid } from './solid';

/** Where each back street meets a main road: the point 4.5 m short of the junction and the way traffic faces. */
export function stopLines(data: Pick<DistrictData, 'roads'>) {
  const mains = data.roads.filter(road => roadClass(road) === 'main');
  const stops: { point: Point; direction: Point; width: number }[] = [];
  for (const road of data.roads) {
    if (roadClass(road) !== 'local' || road.kind === 'service' || road.line.length < 2) continue;
    for (const [end, inner] of [[road.line[0], road.line[1]], [road.line.at(-1)!, road.line.at(-2)!]]) {
      const main = mains.find(({ line }) => nearestOnLine(end, line).distance < 0.6);
      const length = distance(end, inner);
      if (!main || length < 9) continue;
      const direction = { x: (end.x - inner.x) / length, z: (end.z - inner.z) / length };
      const back = main.width / 2 + 1.65 + 1.2;
      const point = { x: end.x - direction.x * back, z: end.z - direction.z * back };
      if (!stops.some(stop => distance(stop.point, point) < 6)) stops.push({ point, direction, width: road.width });
    }
  }
  return stops;
}

function stopMarking() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f1efe6';
  ctx.font = '900 92px "Noto Sans CJK JP", "Hiragino Sans", "Yu Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Read by the driver from the bottom up, as painted on Japanese roads.
  [...'止まれ'].forEach((glyph, i) => ctx.fillText(glyph, 64, 56 + i * 104));
  return new THREE.CanvasTexture(canvas);
}

/** Things seen on every street here: stop signs and 止まれ markings, the green canal fence, cones and banners. */
export function addTownDetails(scene: THREE.Scene, data: DistrictData, walkable: WalkableDistrict) {
  const solid = new Solid();
  const stops = stopLines(data);
  const paint = new THREE.MeshBasicMaterial({ map: stopMarking(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const text = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, 3.2).rotateX(-Math.PI / 2), paint, stops.length);
  const pose = new THREE.Object3D();
  stops.forEach(({ point, direction, width }, i) => {
    const yaw = Math.atan2(-direction.x, -direction.z);
    // Left-hand traffic: the marking sits in the left half, the sign on the left verge.
    const left = { x: direction.z, z: -direction.x };
    pose.position.set(point.x + left.x * width / 4 - direction.x * 2.6, 0.085, point.z + left.z * width / 4 - direction.z * 2.6);
    pose.rotation.set(0, yaw, 0);
    pose.updateMatrix();
    text.setMatrixAt(i, pose.matrix);
    solid.box([width / 2 - 0.2, 0.02, 0.42], [point.x + left.x * width / 4, 0.085, point.z + left.z * width / 4], '#f1efe6', [0, yaw, 0]);
    const post = { x: point.x + left.x * (width / 2 + 0.3), z: point.z + left.z * (width / 2 + 0.3) };
    if (!walkable.canStand(post, 0.15)) return;
    solid.rod([post.x, 0, post.z], [post.x, 2.7, post.z], 0.03, '#c9cccb');
    // Red inverted triangle, built from three shrinking bars.
    for (const [w, y] of [[0.74, 2.56], [0.5, 2.36], [0.26, 2.16]]) {
      solid.box([w, 0.2, 0.03], [post.x - direction.x * 0.04, y, post.z - direction.z * 0.04], '#c8261f', [0, yaw, 0]);
    }
    solid.box([0.34, 0.07, 0.035], [post.x - direction.x * 0.045, 2.5, post.z - direction.z * 0.045], '#f4f1ea', [0, yaw, 0]);
  });
  scene.add(text);

  // Green mesh fence on both banks of the canals, open where streets and bridges cross.
  const fence = new Solid();
  const clear = (p: Point) => walkable.canStand(p, 0.3)
    && !data.roads.some(({ line, width }) => nearestOnLine(p, line).distance < width / 2 + 0.4)
    && !data.buildings.some(({ rings }) => insidePolygon(p, rings[0]));
  for (const line of data.waterways) for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], length = distance(a, b);
    if (length < 0.5) continue;
    const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length, bays = Math.max(1, Math.round(length / 2.4));
    for (const side of [-1, 1]) for (let bay = 0; bay < bays; bay++) {
      const at = (t: number) => ({ x: a.x + dx * length * t - dz * side * 3.9, z: a.z + dz * length * t + dx * side * 3.9 });
      const from = at(bay / bays), to = at((bay + 1) / bays);
      if (!clear(from) || !clear(to)) continue;
      fence.rod([from.x, 0, from.z], [from.x, 1.25, from.z], 0.03, '#4f8a6a', 4);
      for (const y of [1.22, 0.66, 0.12]) fence.rod([from.x, y, from.z], [to.x, y, to.z], 0.018, '#4f8a6a', 3);
    }
  }
  for (const part of [solid, fence]) {
    const mesh = new THREE.Mesh(part.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.castShadow = true;
    scene.add(mesh);
  }
}
