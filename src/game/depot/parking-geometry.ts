import type { DepotLayout, DepotPose, Point } from './logic';

export type ParkedBody = DepotPose & { length: number; width: number };
const RAD = Math.PI / 180;

export const roads = {
  compact: { left: 13, right: 387, top: 350, bottom: 663 },
  promenade: { left: 16, right: 384, top: 322, bottom: 712 },
};
export const currentShapes = [
  { length: 36, width: 27, capacity: 16 },
  { length: 39, width: 28, capacity: 24 },
  { length: 43, width: 29, capacity: 32 },
  { length: 47, width: 30, capacity: 48 },
];
function forward(angle: number): Point {
  return { x: Math.sin(angle * RAD), y: -Math.cos(angle * RAD) };
}

export function laneExit(layout: DepotLayout, p: DepotPose) {
  const ROAD = roads[layout];
  const v = forward(p.angle);
  const tx = Math.abs(v.x) < 1e-8 ? Infinity : ((v.x > 0 ? ROAD.right : ROAD.left) - p.x) / v.x;
  const ty = Math.abs(v.y) < 1e-8 ? Infinity : ((v.y > 0 ? ROAD.bottom : ROAD.top) - p.y) / v.y;
  const t = Math.min(tx, ty);
  return { x: p.x + v.x * t, y: p.y + v.y * t, t, side: tx < ty ? 'side' : v.y < 0 ? 'top' : 'bottom' };
}

function dot(a: Point, b: Point) {
  return a.x * b.x + a.y * b.y;
}

// Intersect the time intervals in which two oriented rectangles overlap on each separating axis.
export function hitsOnExit(bus: ParkedBody, other: ParkedBody, pose: DepotPose, limit: number): boolean {
  const dir = forward(bus.angle);
  const right = { x: -dir.y, y: dir.x };
  const otherDir = forward(pose.angle);
  const otherRight = { x: -otherDir.y, y: otherDir.x };
  const offset = { x: pose.x - bus.x, y: pose.y - bus.y };
  let entry = 0;
  let exit = limit;
  for (const axis of [dir, right, otherDir, otherRight]) {
    const gap = dot(offset, axis);
    const speed = dot(dir, axis);
    const reach =
      (bus.length * Math.abs(dot(dir, axis)) +
        bus.width * Math.abs(dot(right, axis)) +
        other.length * Math.abs(dot(otherDir, axis)) +
        other.width * Math.abs(dot(otherRight, axis))) /
      2;
    if (Math.abs(speed) < 1e-8) {
      if (Math.abs(gap) >= reach) return false;
      continue;
    }
    const a = (gap - reach) / speed;
    const b = (gap + reach) / speed;
    entry = Math.max(entry, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (entry >= exit) return false;
  }
  return true;
}
