import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nearestOnLine } from '../engine/worldCoords';
import { parseDistrict, roadClass } from './district';
import { stopLines } from './townDetails';

const snapshot = parseDistrict(JSON.parse(readFileSync(new URL('../../public/data/kadoma.geojson', import.meta.url), 'utf8')));

test('back streets get a stop line just short of each main road they join', () => {
  const stops = stopLines(snapshot), mains = snapshot.roads.filter(road => roadClass(road) === 'main');
  assert.ok(stops.length > 20, `${stops.length} stop lines`);
  for (const { point, direction } of stops) {
    const gap = Math.min(...mains.map(({ line }) => nearestOnLine(point, line).distance));
    assert.ok(gap > 3 && gap < 9, `stop line ${gap.toFixed(1)} m from the main road`);
    assert.ok(Math.abs(Math.hypot(direction.x, direction.z) - 1) < 1e-6);
  }
});
