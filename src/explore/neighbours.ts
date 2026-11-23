import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import { caption, gossipCorner } from './home';
import { turn, Person } from './people';
import { Solid } from './solid';

function dog(coat: string, size: number) {
  const solid = new Solid(), s = size, pale = '#efe6d6';
  const at = (x: number, y: number, z: number): [number, number, number] => [x * s, y * s, z * s];
  solid.ball(at(0.21, 0.23, 0.54), at(0, 0.35, 0.02), coat);
  solid.ball(at(0.2, 0.25, 0.26), at(0, 0.37, -0.17), coat);
  solid.ball(at(0.15, 0.17, 0.2), at(0, 0.3, -0.2), pale);
  solid.ball(at(0.13, 0.22, 0.14), at(0, 0.46, -0.25), coat, [0.6, 0, 0]);
  solid.ball(at(0.19, 0.18, 0.2), at(0, 0.56, -0.32), coat);
  solid.ball(at(0.1, 0.09, 0.16), at(0, 0.52, -0.44), pale);
  solid.ball(at(0.04, 0.035, 0.035), at(0, 0.535, -0.52), '#231f1d');
  for (const side of [-1, 1]) {
    solid.ball(at(0.06, 0.1, 0.035), at(side * 0.07, 0.66, -0.29), coat, [0.2, 0, side * -0.25]);
    solid.ball(at(0.024, 0.024, 0.02), at(side * 0.05, 0.58, -0.405), '#231f1d');
    for (const z of [-0.17, 0.2]) {
      solid.rod(at(side * 0.065, 0.3, z), at(side * 0.065, 0.03, z), 0.028 * s, coat, 8);
      solid.ball(at(0.065, 0.045, 0.085), at(side * 0.065, 0.022, z - 0.012), pale);
    }
  }
  solid.rod(at(0, 0.42, 0.26), at(0, 0.6, 0.36), 0.022 * s, coat, 8);
  solid.ball(at(0.05, 0.05, 0.05), at(0, 0.61, 0.365), pale);
  solid.add(new THREE.TorusGeometry(0.075 * s, 0.014 * s, 5, 14), '#c8322c',
    new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.6).setPosition(0, 0.47 * s, -0.25 * s));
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
