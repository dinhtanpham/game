import { FAMILY_MART } from '../config/locations';
import { distance, toWorld, type Point } from '../engine/worldCoords';
export function moodLabel(mood:number) {
  if(mood>=90)return 'Nhẹ tênh, thảnh thơi';
  if(mood>=70)return 'Lòng nhẹ, ngày vui';
  if(mood>=50)return 'Hơi mệt một chút';
  return 'Lòng đang hơi nặng';
}
export type Phase = 'ready' | 'commute' | 'shift' | 'free';
export class MissionSystem {
  phase:Phase='ready';
  completed=new Set<number>();
  mood=72;
  arrived=false;
  onArrival=()=>{};
  onComplete=()=>{};
  start() {this.phase='commute';}
  update(position:Point) {
    const d=distance(position,toWorld(FAMILY_MART));
    if(this.phase==='commute')this.arrived=d<27;
    return d;
  }
  enter() {if(this.arrived&&this.phase==='commute'){this.phase='shift';this.onArrival();return true;}return this.phase==='shift';}
  completeTask(id:number) {
    if(this.phase!=='shift'||this.completed.has(id))return;
    this.completed.add(id);this.mood=Math.min(100,this.mood+7);
    if(this.completed.size===3){this.phase='free';this.onComplete();}
  }
}
