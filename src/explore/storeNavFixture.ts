import type { Point } from '../engine/worldCoords';
import { StoreNav } from './storeNav';

/** A nav for tests that finds no way while `lost`, and remembers what it was asked. */
export class FlakyNav extends StoreNav {
  lost = false;
  readonly asked: { who: Point; from: Point; path: Point[] | null }[] = [];

  override path(from: Point, to: Point): Point[] | null {
    const path = this.lost ? null : super.path(from, to);
    this.asked.push({ who: from, from: { x: from.x, z: from.z }, path: path && [...path] });
    return path;
  }
}
