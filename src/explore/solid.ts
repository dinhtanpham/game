import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Vec = [number, number, number];
const up = new THREE.Vector3(0, 1, 0);

/** Merges small coloured primitives into one geometry, so a detailed prop costs a single draw call. */
export class Solid {
  private parts: THREE.BufferGeometry[] = [];

  add(geometry: THREE.BufferGeometry, color: string, matrix?: THREE.Matrix4) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (matrix) part.applyMatrix4(matrix);
    const { r, g, b } = new THREE.Color(color);
    const colors = new Float32Array(part.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    part.deleteAttribute('uv');
    this.parts.push(part);
  }

  box(size: Vec, at: Vec, color: string, rotation: Vec = [0, 0, 0]) {
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(1, 1, 1));
    this.add(new THREE.BoxGeometry(...size), color, matrix);
  }

  rod(a: Vec, b: Vec, radius: number, color: string, sides = 6) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const length = start.distanceTo(end);
    const matrix = new THREE.Matrix4().compose(start.clone().add(end).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(up, end.sub(start).normalize()), new THREE.Vector3(1, 1, 1));
    this.add(new THREE.CylinderGeometry(radius, radius, length, sides, 1), color, matrix);
  }

  /** A ball stretched to `size`. */
  ball(size: Vec, at: Vec, color: string, rotation: Vec = [0, 0, 0]) {
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...size));
    this.add(new THREE.SphereGeometry(0.5, 12, 8), color, matrix);
  }

  /** A ring around the x axis, such as a tyre. */
  ring(radius: number, tube: number, at: Vec, color: string, segments = 20) {
    const matrix = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(...at);
    this.add(new THREE.TorusGeometry(radius, tube, 6, segments), color, matrix);
  }

  build() {
    return mergeGeometries(this.parts);
  }
}
