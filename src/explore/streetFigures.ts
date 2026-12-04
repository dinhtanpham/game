import * as THREE from 'three';
import { caption } from './home';
import { Person } from './people';

const LOOKS: Record<string, string[]> = {
  obachan: ['#c9963a', '#3b3540', '#d9cfc0', '', '#7b3f8c'],
  neighbour: ['#8a6aa8', '#5b5750', '#b29c8e', '', '#c9c6c2'],
  tipsy: ['#8a8d92', '#8a8d92', '#2a2422', '', '#2b2726', 'broad'],
  office: ['#262b3a', '#262b3a', '#1f1c1b', '', '#1f1c1c', 'broad'],
  tourist: ['#3aa7d8', '#c8b58c', '#f3f1ea', '', '#b88a4a', 'broad'],
  scout: ['#1b1b1e', '#1b1b1e', '#1f1c1b', '', '#3b2c25', 'broad'],
  cyclist: ['#c8b58c', '#4d4a52', '#3c3630', '', '#231f1e', 'broad'],
  kid: ['#f2542d', '#2f5fa8', '#f3f1ea', '', '#2a211e'],
  police: ['#1f2d4d', '#1f2d4d', '#151515', '', '#1c1a1b', 'broad'],
};

/** A figure for someone of `kind` on the street; the police officer wears a navy uniform, a cap and a badge. */
export function streetFigure(kind: string, seed = 7): Person {
  const person = new Person(seed, false, LOOKS[kind] ?? LOOKS.office);
  if (kind === 'police') {
    person.accessory('#1f2d4d', [0, 1.67, 0.0], [0.22, 0.1, 0.23], 'round');
    person.accessory('#111111', [0, 1.63, -0.12], [0.18, 0.015, 0.08]);
    person.accessory('#e3b341', [-0.08, 1.33, -0.1], [0.04, 0.05, 0.01]);
  } else if (kind === 'obachan') {
    for (const [x, y] of [[-0.06, 1.3], [0.05, 1.22], [-0.02, 1.12], [0.07, 1.36]]) person.accessory('#3a2a1a', [x, y, -0.11], [0.03, 0.03, 0.01], 'round');
  } else if (kind === 'tourist') {
    person.accessory('#d94a3a', [0, 1.2, 0.13], [0.24, 0.32, 0.1]);
  } else if (kind === 'scout') {
    person.accessory('#e9e4d8', [0.16, 1.05, -0.12], [0.16, 0.22, 0.01]);
  } else if (kind === 'kid') {
    person.root.scale.multiplyScalar(0.62);
  }
  return person;
}

/** A bobbing "!" over whoever has stopped her, seen through anything in the way. */
export function streetMark(): THREE.Sprite {
  const mark = caption('!', 1.1, '#f2c230f0', '#3b3128');
  mark.material.depthTest = false;
  mark.renderOrder = 10;
  mark.visible = false;
  return mark;
}
