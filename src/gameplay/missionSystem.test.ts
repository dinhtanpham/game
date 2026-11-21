import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MissionSystem, moodLabel } from './missionSystem';
import { HOME, FAMILY_MART } from '../config/locations';
import { toWorld } from '../engine/worldCoords';

test('a shift requires arriving, and each task rewards mood only once',()=>{
  const mission=new MissionSystem();
  mission.completeTask(0);assert.equal(mission.completed.size,0);
  mission.start();mission.update(toWorld(HOME));assert.equal(mission.enter(),false);
  mission.update(toWorld(FAMILY_MART));assert.equal(mission.enter(),true);assert.equal(mission.phase,'shift');
  mission.completeTask(0);mission.completeTask(0);assert.equal(mission.mood,79);
  mission.completeTask(1);assert.equal(mission.phase,'shift');
  mission.completeTask(2);assert.equal(mission.phase,'free');assert.equal(mission.completed.size,3);
});

test('leaving the store radius before starting a shift removes store access',()=>{
  const mission=new MissionSystem();mission.start();
  mission.update(toWorld(FAMILY_MART));assert.equal(mission.arrived,true);
  mission.update(toWorld(HOME));assert.equal(mission.arrived,false);
  assert.equal(mission.enter(),false);assert.equal(mission.phase,'commute');
  mission.update(toWorld(FAMILY_MART));assert.equal(mission.enter(),true);
});

test('the mood title follows the mood value',()=>{
  assert.equal(moodLabel(72),'Lòng nhẹ, ngày vui');
  assert.equal(moodLabel(100),'Nhẹ tênh, thảnh thơi');
  assert.equal(moodLabel(40),'Lòng đang hơi nặng');
});
