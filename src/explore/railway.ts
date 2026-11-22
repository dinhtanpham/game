import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import { viaductPiers, type DistrictData } from './district';
import { Surface } from './surfaces';

const DECK = 6.3;
const CAR = 18.7, CARS = 5;

/** The Keihan Main Line crosses the district on a viaduct; trains pass overhead in both directions. */
export class Railway {
  private cars: THREE.InstancedMesh;
  private tracks: { line: Point[]; lengths: number[]; length: number }[];
  private matrix = new THREE.Matrix4();
  private part = new THREE.Matrix4();

  constructor(scene: THREE.Scene, data: DistrictData) {
    const concrete = new THREE.Color('#aaa99d'), shade = new THREE.Color('#8f8e84');
    const deck = new Surface();
    for (const line of data.rails) for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], length = distance(a, b);
      if (length < 0.05) continue;
      const nx = (b.z - a.z) / length * 2.5, nz = (a.x - b.x) / length * 2.5;
      deck.strip(a, b, 5, DECK, concrete);
      deck.strip(a, b, 5, DECK - 0.9, shade);
      for (const side of [-1, 1]) {
        deck.quad([a.x + nx * side, DECK - 0.9, a.z + nz * side], [b.x + nx * side, DECK - 0.9, b.z + nz * side],
          [b.x + nx * side, DECK + 1.1, b.z + nz * side], [a.x + nx * side, DECK + 1.1, a.z + nz * side], concrete);
      }
    }
    deck.addTo(scene, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true, 128);
    const piers = viaductPiers(data);
    const columns = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, DECK - 0.9, 1.3), new THREE.MeshLambertMaterial({ color: '#a3a297' }), Math.max(1, piers.length));
    columns.count = piers.length;
    piers.forEach((pier, i) => columns.setMatrixAt(i, this.matrix.makeTranslation(pier.x, (DECK - 0.9) / 2, pier.z)));
    columns.castShadow = columns.receiveShadow = true;
    scene.add(columns);

    this.tracks = data.rails.map(line => {
      const lengths = [0];
      for (let i = 1; i < line.length; i++) lengths.push(lengths[i - 1] + distance(line[i - 1], line[i]));
      return { line, lengths, length: lengths.at(-1)! };
    }).sort((a, b) => b.length - a.length).slice(0, 2);
    // Each carriage: green body, window band, pale stripe and roof.
    this.cars = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), this.tracks.length * CARS * 4);
    const colors = ['#2d6a4c', '#22303a', '#e9e8dc', '#c3c6bf'].map(hex => new THREE.Color(hex));
    for (let i = 0; i < this.cars.count; i++) this.cars.setColorAt(i, colors[i % 4]);
    this.cars.frustumCulled = false;
    this.cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.cars);
  }

  update(time: number) {
    let index = 0;
    this.tracks.forEach(({ line, lengths, length }, track) => {
      const lap = length + 900;
      const head = (time * 21 + track * 640) % lap;
      for (let car = 0; car < CARS; car++) {
        const travelled = head - car * (CAR + 0.5);
        const visible = travelled > 0 && travelled < length;
        const s = track ? length - travelled : travelled;
        let i = 1;
        while (visible && i < lengths.length - 1 && lengths[i] < s) i++;
        const a = line[i - 1], b = line[i], t = visible ? (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1) : 0;
        this.matrix.makeRotationY(Math.atan2(b.x - a.x, b.z - a.z)).setPosition(a.x + (b.x - a.x) * t, DECK + 0.25, a.z + (b.z - a.z) * t);
        const scale = visible ? 1 : 0;
        for (const [sx, sy, sz, y] of [[2.75, 1.25, CAR, 0.9], [2.77, 0.95, CAR - 0.5, 1.95], [2.78, 0.16, CAR, 1.42], [2.6, 0.75, CAR - 0.3, 2.75]]) {
          this.part.makeScale(sx * scale, sy * scale, sz * scale).setPosition(0, y, 0).premultiply(this.matrix);
          this.cars.setMatrixAt(index++, this.part);
        }
      }
    });
    this.cars.instanceMatrix.needsUpdate = true;
  }
}
