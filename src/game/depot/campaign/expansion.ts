import { roads } from '../parking-geometry';
import { turnsByStop } from '../stage-layout';
import { expansionData } from './expansion-data';
import { randomSequence } from './random';
import { type CampaignDesign, type CampaignKind, campaignTypes, type Stall } from './types';

const kinds = Object.keys(campaignTypes) as CampaignKind[];
const districts = [
  '노을',
  '물안개',
  '갈매기',
  '청솔',
  '하늬',
  '솔바람',
  '동백',
  '은모래',
  '물결',
  '금빛',
  '고래',
  '큰솔',
  '해송',
  '자갈',
  '샛별',
  '등불',
  '반달',
  '구름',
  '버들',
  '모래톱',
  '물총새',
  '가람',
  '물빛',
  '산호',
  '쪽빛',
  '조약돌',
  '흰여울',
  '별빛',
  '너울',
  '금모래',
  '대숲',
  '푸른섬',
  '여름',
  '바닷새',
  '먼바다',
  '달빛',
  '해오름',
  '비취',
  '서리',
  '오동',
];
const terminals: Record<CampaignKind, string> = {
  pinwheel: '네거리',
  wedge: '갑문',
  comb: '계류장',
  branch: '갈림목',
  fan: '전망대',
  twin: '쌍나루',
  ring: '방파제',
  islands: '군도',
  bands: '해안길',
  satellite: '광장',
};

const seats = [16, 24, 32, 48] as const;
const firstSource = 103;

// A lower value lets other cars keep the same colors as the buses blocking the first exit.
export function expansionOpeningColorHelp(source: number) {
  return expansionData[source - firstSource]?.[2];
}
const yard = roads.compact;

export function expansionMinimum(source: number) {
  const offset = source - firstSource;
  return 4 + ((offset + Math.floor(offset / 10)) % 4);
}

function layOut(originals: CampaignDesign[], offset: number, attempt: number): Stall[] {
  const choose = randomSequence(Math.imul(offset + 1, 0x9e3779b1) ^ Math.imul(attempt + 1, 0x85ebca77));
  const originalIndex = (offset % kinds.length) + kinds.length * choose(10);
  const stalls = originals[originalIndex].stalls;
  const turned = turnsByStop[originalIndex + 3];
  // Open two passages through neighboring stalls. Shift one of the remaining
  // cars toward the first gap to change the lanes its exit crosses.
  const missing = new Set<number>();
  let moved = -1;
  let anchor = 0;
  for (let passage = 0; passage < 2; passage++) {
    const from = choose(stalls.length);
    const [x, y] = stalls[from];
    const nearest = stalls
      .map(([px, py], id) => ({ id, distance: Math.hypot(px - x, py - y) }))
      .filter(({ id }) => id !== moved && !missing.has(id))
      .sort((a, b) => a.distance - b.distance);
    const size = 1 + choose(Math.max(2, Math.floor(stalls.length / 12)));
    for (const { id } of nearest.slice(0, size)) missing.add(id);
    if (passage === 0) {
      moved = nearest[size].id;
      anchor = nearest[0].id;
    }
  }
  const flipX = choose(2) === 0;
  const flipY = choose(2) === 0;
  const advance = (2 + choose(4)) / 10;
  const changeSeats = choose(stalls.length);
  const reverse = choose(stalls.length);
  return stalls.flatMap(([cx, cy, baseAngle, capacity, band], id): Stall[] => {
    if (missing.has(id)) return [];
    const x = id === moved ? cx + advance * (stalls[anchor][0] - cx) : cx;
    const y = id === moved ? cy + advance * (stalls[anchor][1] - cy) : cy;
    let angle = baseAngle + (turned?.[id] ?? 0) + (id === reverse ? 180 : 0);
    if (flipX) angle = -angle;
    if (flipY) angle = 180 - angle;
    const size = id === changeSeats ? seats[(seats.indexOf(capacity) + 1 + choose(3)) % 4] : capacity;
    return [
      [flipX ? yard.left + yard.right - x : x, flipY ? yard.top + yard.bottom - y : y, angle, size, band],
    ];
  });
}

export function buildExpansion(originals: CampaignDesign[]) {
  return expansionData.map(([layoutSeed], offset): CampaignDesign => {
    const chapter = Math.floor(offset / kinds.length);
    const kind = kinds[offset % kinds.length];
    const district = districts[chapter];
    let stalls: Stall[] | undefined;
    return {
      name: `${district} ${terminals[kind]}`,
      kind,
      variant: 11 + chapter,
      get stalls() {
        stalls ??= layOut(originals, offset, layoutSeed);
        return stalls;
      },
    };
  });
}
