import { stageMinimum } from './campaign/progression';
import type { DepotBus, DepotColor } from './logic';
import { buildStageLayout } from './stage-layout';

const loopSize = 168;
const colors: DepotColor[] = [
  'blue',
  'yellow',
  'coral',
  'sky',
  'gray',
  'mint',
  'orange',
  'purple',
  'indigo',
  'white',
];

function lighthouseFleet(source: { buses: DepotBus[]; order: number[] }) {
  // The six short buses share one exit. A vertical coach behind their left end
  // opens the cross streets below, so the opening has a visible, forced order.
  const buses: DepotBus[] = [];
  function park(x: number, y: number, angle: number, capacity: number) {
    const model = source.buses.find((b) => b.capacity === capacity);
    if (!model) throw Error('등대 선착장 차종 누락');
    const i = buses.length;
    buses.push({ ...model, x, y, angle, id: `bus-${i + 1}`, blind: false, color: colors[i % 5] });
  }
  for (let i = 0; i < 6; i++) park(54 + i * 53, 376, 90, [32, 24, 16, 48, 16, 24][i]);
  for (let row = 0; row < 5; row++) park(54, 425 + row * 50, 0, 48);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 6; col++)
      park(104 + col * 50, 408 + row * 34, -90, [16, 24, 32, 48][(row + col) % 4]);
  }
  return { buses, order: buses.map((_, i) => i) };
}

export function buildStageFleet(
  source: { buses: DepotBus[]; order: number[] },
  index: number,
  openingColorHelp = index === 0 ? 4 : (index * 37 + 3) % 11,
) {
  const minimumBays = stageMinimum(index);
  const blockers = minimumBays - 1;
  const layout = buildStageLayout(index === 0 ? lighthouseFleet(source) : source, index, minimumBays);
  const { order, target, ancestors } = layout;
  const buses = layout.buses.map((bus) => ({ ...bus }));
  const palette = colors.slice(0, new Set(source.buses.map((bus) => bus.color)).size);
  const leading = palette[index % palette.length];
  const otherColors = palette.filter((color) => color !== leading);
  const deep = new Set<number>();
  let seats = 0;
  for (const i of order) {
    if (ancestors[i].size < blockers || seats >= loopSize) continue;
    deep.add(i);
    seats += buses[i].capacity;
  }
  if (!deep.has(target) || seats < loopSize)
    throw Error(`승강장 ${minimumBays}칸이 필요한 차량의 좌석이 부족합니다.`);
  for (const [i, bus] of buses.entries()) {
    if (deep.has(i)) bus.color = leading;
    else if (bus.color === leading || !palette.includes(bus.color))
      bus.color = otherColors[(i + index) % otherColors.length];
  }
  // Early boards reserve a few visible colors for the cars in the exit path.
  // Later boards reuse those colors on other roads, so the arrows matter as well.
  const signals = otherColors.slice(0, Math.min(blockers, otherColors.length - 1));
  const plain = otherColors.slice(signals.length);
  const critical = order.slice(0, blockers);
  for (const [j, i] of critical.entries()) buses[i].color = signals[j % signals.length];
  const ordinary = order.filter((i) => !deep.has(i) && !critical.includes(i));
  for (const [j, i] of ordinary.entries()) {
    if (ancestors[i].size >= blockers) continue;
    if (signals.includes(buses[i].color) && (j * 17 + index * 7) % 11 < openingColorHelp)
      buses[i].color = plain[j % plain.length];
  }
  // Keep every unlocked color represented even on sparse, tightly gated lots.
  const used = new Set(buses.map((bus) => bus.color));
  const added = new Set<number>();
  for (const color of otherColors) {
    if (used.has(color)) continue;
    const i = ordinary.find(
      (id) => !added.has(id) && buses.filter((b) => b.color === buses[id].color).length > 1,
    );
    if (i === undefined) throw Error('정류장의 차량 색을 배정할 수 없습니다.');
    buses[i].color = color;
    added.add(i);
  }
  buses[target].blind = false;
  const minimum = new Map<DepotColor, number>();
  for (const bus of buses) minimum.set(bus.color, Math.min(minimum.get(bus.color) ?? Infinity, bus.capacity));
  const opening = new Map<DepotColor, number>();
  for (const [j, i] of critical.entries()) {
    const color = buses[i].color;
    const max = (minimum.get(color) ?? 16) - 4;
    opening.set(color, Math.min(max, (opening.get(color) ?? 0) + 4 * (1 + ((index + j) % 3))));
  }
  const queue: DepotColor[] = [];
  function group(color: DepotColor, count: number) {
    for (let j = 0; j < count; j++) queue.push(color);
  }
  const bait = [...opening.values()].reduce((sum, n) => sum + n, 0);
  const initialLead = loopSize - bait;
  // Front rows show both the main demand and the small groups the opening buses can serve.
  const leadRows = Math.floor(initialLead / 4);
  let rowsLeft = leadRows;
  for (const [color, count] of opening) {
    const rows = Math.floor(leadRows / (opening.size + 1));
    group(leading, rows * 4);
    rowsLeft -= rows;
    group(color, count);
  }
  group(leading, rowsLeft * 4 + bait);
  const alreadyQueued = new Map(opening);
  alreadyQueued.set(leading, loopSize);
  const remaining = order.map((i) => {
    const bus = buses[i];
    const allocated = Math.min(alreadyQueued.get(bus.color) ?? 0, bus.capacity);
    alreadyQueued.set(bus.color, (alreadyQueued.get(bus.color) ?? 0) - allocated);
    return { color: bus.color, seats: bus.capacity - allocated };
  });
  // These passengers refill the waiting buses after the lead vehicle occupies the last starting bay.
  for (const bus of remaining.slice(0, minimumBays)) group(bus.color, bus.seats);
  // In the rest of the queue, seats arrive in waves. Large coaches often need another dispatch.
  const waveSize = index === 0 ? 1 : Math.min(minimumBays, 2 + (index % 6));
  for (let start = minimumBays; start < remaining.length; start += waveSize) {
    const wave = remaining.slice(start, start + waveSize);
    for (const bus of wave) group(bus.color, Math.ceil(bus.seats / 8) * 4);
    for (const bus of wave) group(bus.color, bus.seats - Math.ceil(bus.seats / 8) * 4);
  }
  return { buses, order, queue };
}
