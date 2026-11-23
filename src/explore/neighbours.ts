import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import { caption, gossipCorner } from './home';
import { turn, Person } from './people';
import { Solid } from './solid';

function dog(coat: string, size: number) {
  const solid = new Solid(), s = size;
  solid.box([0.2 * s, 0.22 * s, 0.52 * s], [0, 0.34 * s, 0], coat);
  solid.box([0.19 * s, 0.19 * s, 0.2 * s], [0, 0.52 * s, -0.3 * s], coat);
  solid.box([0.1 * s, 0.09 * s, 0.12 * s], [0, 0.47 * s, -0.44 * s], '#efe6d6');
  solid.box([0.04 * s, 0.04 * s, 0.03 * s], [0, 0.5 * s, -0.5 * s], '#231f1d');
  for (const side of [-1, 1]) {
    solid.box([0.05 * s, 0.09 * s, 0.05 * s], [side * 0.07 * s, 0.65 * s, -0.27 * s], coat);
    for (const z of [-0.19, 0.19]) solid.box([0.06 * s, 0.24 * s, 0.06 * s], [side * 0.065 * s, 0.12 * s, z * s], coat);
  }
  solid.box([0.05 * s, 0.2 * s, 0.05 * s], [0, 0.52 * s, 0.27 * s], coat, [-0.5, 0, 0]);
  solid.box([0.21 * s, 0.03 * s, 0.05 * s], [0, 0.46 * s, -0.2 * s], '#c8322c');
  const mesh = new THREE.Mesh(solid.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  return mesh;
}

/** Three neighbours who meet across the lane from her house, dogs on leads, to talk about everyone who passes. */
export class Neighbours {
  readonly people: Person[] = [];
  private spots: Point[] = [];
  private dogs: THREE.Mesh[] = [];
  private whisper = caption('ひそひそ…', 1.25);
  private hush = caption('……！', 0.9);

  constructor(scene: THREE.Scene) {
    const looks = [
      ['#b98aa0', '#4d4a52', '#e4dac5', '', '#8f8a86'],
      ['#6f7f9c', '#3f3a36', '#d7d2be', '', '#3b3230'],
      ['#c9b07a', '#5b5750', '#b29c8e', '', '#b9b4ae'],
    ];
    const leads = new Solid();
    looks.forEach((look, i) => {
      const angle = i * Math.PI * 2 / 3 + 0.5;
      const spot = { x: gossipCorner.x + Math.sin(angle) * 0.8, z: gossipCorner.z - Math.cos(angle) * 0.8 };
      const person = new Person(40 + i * 3, false, look);
      person.root.scale.multiplyScalar(0.94);
      person.heading = angle + Math.PI;
      this.people.push(person);
      this.spots.push(spot);
      const pet = dog(['#c98b4a', '#efe9dc', '#6b4630'][i], [1, 0.72, 0.82][i]);
      const at = { x: gossipCorner.x + Math.sin(angle + 0.75) * 1.45, z: gossipCorner.z - Math.cos(angle + 0.75) * 1.45 };
      pet.position.set(at.x, 0.05, at.z);
      pet.rotation.y = -(angle + 2.4 + i);
      pet.userData.turn = pet.rotation.y;
      this.dogs.push(pet);
      scene.add(pet);
      // Lead from her left hand to the collar.
      const hand = { x: spot.x + Math.cos(angle + Math.PI) * -0.24, z: spot.z + Math.sin(angle + Math.PI) * -0.24 };
      leads.rod([hand.x, 0.82, hand.z], [at.x, 0.05 + 0.46 * [1, 0.72, 0.82][i], at.z], 0.008, ['#c8322c', '#3f66b0', '#2f7d57'][i], 4);
    });
    scene.add(new THREE.Mesh(leads.build(), new THREE.MeshLambertMaterial({ vertexColors: true })));
    for (const bubble of [this.whisper, this.hush]) {
      bubble.position.set(gossipCorner.x, 2.25, gossipCorner.z);
      scene.add(bubble);
    }
  }

  /** They whisper until she comes close, then fall silent and stare. */
  update(player: Point, elapsed: number, dt: number) {
    const range = distance(player, gossipCorner);
    const caught = range < 4.2;
    this.whisper.visible = !caught && range < 45 && elapsed % 5 < 3.4;
    this.hush.visible = caught;
    this.whisper.position.y = 2.25 + Math.sin(elapsed * 2.4) * 0.05;
    this.people.forEach((person, i) => {
      const spot = this.spots[i];
      const face = caught ? player : gossipCorner;
      person.heading = turn(person.heading, Math.atan2(face.x - spot.x, spot.z - face.z), 5, dt);
      person.pose(spot, 0, elapsed + i * 1.7, dt, caught || (i + Math.floor(elapsed / 2.3)) % 3 ? 'walk' : 'chat');
    });
    this.dogs.forEach((pet, i) => { pet.rotation.y = pet.userData.turn + Math.sin(elapsed * (5 + i) + i) * 0.07; });
    return this.people;
  }
}
