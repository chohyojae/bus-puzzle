import { currentShapes, hitsOnExit, laneExit, roads } from '../parking-geometry';
import type { CampaignDesign } from './types';

export function planParking(design: CampaignDesign) {
  const road = roads.compact;
  const bodies = design.stalls.map(([x, y, angle, capacity], index) => {
    const shape = currentShapes.find((model) => model.capacity === capacity);
    if (!shape) throw new Error(`${design.name}: 알 수 없는 차량 정원 ${capacity}`);
    const rad = (angle * Math.PI) / 180;
    const dx = (Math.abs(Math.sin(rad)) * shape.length + Math.abs(Math.cos(rad)) * shape.width) / 2;
    const dy = (Math.abs(Math.cos(rad)) * shape.length + Math.abs(Math.sin(rad)) * shape.width) / 2;
    if (x - dx < road.left || x + dx > road.right || y - dy < road.top || y + dy > road.bottom)
      throw new Error(`${design.name}: ${index + 1}번 차량이 도로 경계를 넘습니다.`);
    return { x, y, angle, ...shape };
  });
  const blockers = bodies.map((bus, index) => {
    const exit = laneExit('compact', bus).t;
    const blockedBy: number[] = [];
    for (const [j, other] of bodies.entries()) {
      if (j === index) continue;
      if (hitsOnExit(bus, other, other, 1e-7))
        throw new Error(`${design.name}: ${index + 1}번과 ${j + 1}번 차체가 겹치거나 붙어 있습니다.`);
      if (hitsOnExit(bus, other, other, exit)) blockedBy.push(j);
    }
    return blockedBy;
  });
  const pending = new Set(bodies.keys());
  const order: number[] = [];
  while (pending.size) {
    const next = Array.from(pending).find((i) => blockers[i].every((j) => !pending.has(j)));
    if (next === undefined)
      throw new Error(`${design.name}: 서로 막고 있는 차량 ${Array.from(pending, (i) => i + 1).join(', ')}`);
    pending.delete(next);
    order.push(next);
  }
  return { bodies, order, blockers };
}
