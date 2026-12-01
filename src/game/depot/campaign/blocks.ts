import { currentShapes } from '../parking-geometry';
import type { CampaignDesign, Stall } from './types';

type Capacity = Stall[3];
const capacities: Capacity[] = [16, 32, 24, 48, 24, 16, 48, 32];
const lengths = Object.fromEntries(currentShapes.map(({ capacity, length }) => [capacity, length]));

type Box = { left: number; right: number; top: number; bottom: number };

type PinwheelPlan = [
  name: string,
  hubX: number,
  hubY: number,
  aisle: number,
  reverse: boolean,
  caps: string,
  notches: string,
];

// NW, NE, SE, SW. A cap is a transverse rank which must leave before its arms.
// A notch shortens the outside lane of that arm by one vehicle.
const pinwheelPlans: PinwheelPlan[] = [
  ['돛단배 나루터', 200, 508, 8, false, '0000', '1010'],
  ['풍차 언덕', 178, 505, 13, true, '1010', '0011'],
  ['깃발 광장', 214, 488, 5, false, '0100', '1011'],
  ['닻 공원', 194, 527, 10, true, '1100', '0010'],
  ['바람 언덕', 222, 515, 14, false, '0001', '1110'],
  ['바닷길 사거리', 187, 492, 6, true, '0111', '1000'],
  ['바닷바람 등대', 205, 523, 17, false, '1001', '0110'],
  ['바람 포구', 174, 510, 5, true, '0110', '1010'],
  ['바람길 입구', 212, 496, 12, false, '1111', '1100'],
  ['파도 언덕', 199, 513, 4, true, '1101', '1111'],
];

function pinwheel(
  [name, hubX, hubY, aisle, reverse, caps, notches]: PinwheelPlan,
  index: number,
): CampaignDesign {
  const stalls: Stall[] = [];
  for (let arm = 0; arm < 4; arm++) {
    const west = arm === 0 || arm === 3;
    const north = arm < 2;
    const box: Box = {
      left: west ? 24 : hubX + aisle,
      right: west ? hubX - aisle : 376,
      top: north ? 355 : hubY + aisle,
      bottom: north ? hubY - aisle : 658,
    };
    const vertical = reverse ? arm % 2 === 1 : arm % 2 === 0;
    const lowEdge = vertical ? north : west;
    const near = vertical ? box.top : box.left;
    const far = vertical ? box.bottom : box.right;
    const crossStart = vertical ? box.left : box.top;
    const span = (vertical ? box.right : box.bottom) - crossStart;
    const depth = far - near;
    const heading = vertical ? (north ? 0 : 180) : west ? -90 : 90;
    const transverse = vertical ? (west ? -90 : 90) : north ? 0 : 180;
    function park(distance: number, across: number, direction: number, size: Capacity) {
      const along = lowEdge ? near + distance : far - distance;
      const cross = crossStart + across;
      stalls.push([vertical ? cross : along, vertical ? along : cross, direction, size, arm]);
    }
    const capped = caps[arm] === '1';
    if (capped) {
      const gates = Math.floor(span / 48);
      for (let gate = 0; gate < gates; gate++) {
        park(16, ((gate + 0.5) * span) / gates, transverse, capacities[(gate + arm + index) % 8]);
      }
    }
    const lanes = Math.floor(span / 34);
    for (let lane = 0; lane < lanes; lane++) {
      const shortLane = notches[arm] === '1' && lane === (arm % 2 ? 0 : lanes - 1);
      const limit = depth - (shortLane ? 40 : 0);
      let distance = capped ? 35 : 1;
      for (let row = 0; ; row++) {
        const size = capacities[(arm + lane * 3 + row + index) % 8];
        if (distance + lengths[size] > limit) break;
        park(distance + lengths[size] / 2, ((lane + 0.5) * span) / lanes, heading, size);
        distance += lengths[size] + 4;
      }
    }
  }
  return { name, kind: 'pinwheel', variant: index + 1, stalls };
}

type CombPlan = [
  name: string,
  spineY: number,
  doubleSpine: boolean,
  teeth: string,
  upperDepth: string,
  lowerDepth: string,
  up: string,
  gapAt: number,
];

// Each digit in teeth gives the number of parallel files in one tooth.
// The two depth strings specify its profile on either side of the crossbar.
const combPlans: CombPlan[] = [
  ['갈대 다리', 442, false, '222', '111', '323', '111', 2],
  ['갈매기 해변', 538, true, '2122', '3232', '1111', '0010', 4],
  ['긴 선착장', 405, true, '1222', '0101', '4343', '1111', 1],
  ['어시장 골목', 518, false, '2212', '2131', '1323', '0110', 3],
  ['고깃배 포구', 555, true, '1221', '4343', '1211', '0000', 5],
  ['서쪽 방파제', 456, false, '21212', '21211', '31323', '10111', 0],
  ['나무다리 입구', 482, true, '3121', '2112', '2321', '1101', 6],
  ['포구 쉼터', 512, true, '12121', '22312', '21223', '01001', 2],
  ['밀물 부두', 435, false, '232', '121', '434', '101', 1],
  ['나무 부두', 536, true, '22112', '31323', '22121', '00011', 3],
];

function comb(
  [name, spineY, doubled, teeth, upper, lower, up, gapAt]: CombPlan,
  index: number,
): CampaignDesign {
  const stalls: Stall[] = [];
  const spineYs = doubled ? [spineY - 17, spineY + 17] : [spineY];
  for (const [row, y] of spineYs.entries()) {
    for (let col = 0; col < 7; col++) {
      if (col === (gapAt + row * 3) % 7) continue;
      const size = capacities[(index + col + row * 2) % 8];
      // The break in each rank separates two outward-facing chains.
      const direction = col < (gapAt + row * 3) % 7 ? -90 : 90;
      stalls.push([47 + col * 51, y, direction, size, row]);
    }
  }
  const groups = [...teeth].map(Number);
  const lanePitch = 33;
  const laneCount = groups.reduce((sum, value) => sum + value, 0);
  const aisle = (342 - (laneCount - 1) * lanePitch) / (groups.length - 1);
  let x = 29;
  for (const [group, width] of groups.entries()) {
    for (let file = 0; file < width; file++) {
      const heading = up[group] === '1' ? 0 : 180;
      for (const sign of [-1, 1]) {
        const requested = Number((sign === -1 ? upper : lower)[group]);
        const edge = (sign === -1 ? spineYs[0] : spineYs[spineYs.length - 1]) + sign * 19;
        let offset = 0;
        for (let row = 0; row < requested; row++) {
          const size = capacities[(group + file * 2 + row * 3 + index + (sign === 1 ? 3 : 0)) % 8];
          const end = edge + sign * (offset + lengths[size]);
          if (end < 352 || end > 661) break;
          stalls.push([x, edge + sign * (offset + lengths[size] / 2), heading, size, group + 2]);
          offset += lengths[size] + 4;
        }
      }
      x += lanePitch;
    }
    x += aisle;
  }
  return { name, kind: 'comb', variant: index + 1, stalls };
}

type TwinPlan = [name: string, alley: number, leftShift: number, rightShift: number, rows: string[]];

// The fourth column is the central alley. Bays with inward horizontal arrows
// share an exit ray across it; islands with outward arrows can be peeled apart.
const twinPlans: TwinPlan[] = [
  ['동쪽 부두', 88, 2, -1, ['.^^.^^.', '<^<.^>>', '<<^^>>>', '<<v.>v>', '<v<vv>>', '.vv.vv.']],
  ['건너마을 입구', 105, -5, 3, ['^.^..^.', '<^^.^^>', '>>^>>>>', '<vv.v>>', '<<v..v>', '.v<vvv.']],
  ['어시장 입구', 77, 3, -4, ['.^^.^>>', '<<<^<<<', '<^<.>^>', '<vvv>>.', '.vv.>v>', 'vv..v>.']],
  ['쌍둥이 바위', 100, -4, 4, ['^^...^^', '<^<.^>>', '>>>.>>>', 'vv<vv>>', '<<v.v>>', '.v<.vv.']],
  ['등대 건널목', 83, 4, -3, ['<^..^^>', '^^<^.^^', '<<<.<<<', '.vv.>v>', '>>>v>>>', '.vv.v..']],
  ['동쪽 선착장', 102, -2, 5, ['..^.^^>', '.^^^>>.', '<<<.<<<', '<<v.vv.', '<vv..v>', '.v<.vv>']],
  ['마을 선착장', 86, -4, -3, ['<^...^>', '<<<.<<<', '<^^^>>.', '.vvv>>>', '>>>.>>>', 'v.v.v.v']],
  ['소금창고 입구', 108, 3, 3, ['.^^.^^.', '^<<^>>>', '>>^>>>>', 'vv<.v>>', '<v<vvv>', 'v...vv.']],
  ['밀물 포구', 78, -2, 4, ['^^..^^.', '>>^.>>>', '<<<^<<<', '<<v..v>', 'v>>v>>>', '.vv.vv.']],
  ['항구 공원', 97, 4, -2, ['<^..^^>', '<<<.<<<', '.^^^>>>', '>>>v>>>', '<vv.vv>', '.v<..vv']],
];

function twin([name, alley, leftShift, rightShift, rows]: TwinPlan, index: number): CampaignDesign {
  const stalls: Stall[] = [];
  const directions: Record<string, number> = { '^': 0, '>': 90, v: 180, '<': -90 };
  const innerLeft = 200 - alley / 2;
  for (const [row, glyphs] of rows.entries()) {
    for (const [col, glyph] of [...glyphs].entries()) {
      if (glyph === '.') continue;
      const x = col === 3 ? 200 : col < 3 ? innerLeft - (2 - col) * 51 : 400 - innerLeft + (col - 4) * 51;
      const y = 379 + row * 51 + (col < 3 ? leftShift : col > 3 ? rightShift : 0);
      const size = capacities[(row * 3 + col + index) % 8];
      stalls.push([x, y, directions[glyph], size, col < 3 ? 0 : col > 3 ? 1 : 2]);
    }
  }
  return { name, kind: 'twin', variant: index + 1, stalls };
}

export const blockStages: CampaignDesign[] = [
  ...pinwheelPlans.map(pinwheel),
  ...combPlans.map(comb),
  ...twinPlans.map(twin),
];
