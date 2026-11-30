import type { CampaignDesign, Stall } from './types';

// Each drawing is a parking plan viewed from above. h/v select the vehicle axis,
// d marks a diagonal outpost, and dots are open pavement. The origin determines
// which end of each row and column cars drive towards.
type DistrictKind = 'branch' | 'islands' | 'satellite';
type DistrictPlan = readonly [name: string, originX: number, originY: number, drawing: string];

const branchPlans: DistrictPlan[] = [
  [
    '버드나무 갈림길',
    3,
    3,
    `
...vv...
.hhhvh..
...vv...
.hhvvhh.
...vv...
..hhvhhh
...vv...
`,
  ],
  [
    '양 갈래 잔교',
    4,
    4,
    `
.vv..vv.
.hv..vh.
..hvvh..
...vv...
.hhvvhh.
...vv...
..hvvhh.
`,
  ],
  [
    '돌계단 나루',
    1,
    5,
    `
.vv.....
.hvhhh..
..vv....
.hhvhh..
...vv...
...hvhhh
....vvv.
`,
  ],
  [
    '산호 가지길',
    5,
    2,
    `
.vv.vv..
..hhvv..
....vv..
.hhvvhh.
...vv...
..hhvhhh
....v...
`,
  ],
  [
    '오거리 우체국',
    3,
    2,
    `
...vv...
..hvvv..
.vhvvhh.
hhvvhhhh
..vvvh..
.hvv....
..vv....
`,
  ],
  [
    '솔가지 내리막',
    6,
    1,
    `
.....vv.
..hhhvv.
....vv..
...vvhhh
..vv....
.hvvhh..
.vvv....
`,
  ],
  [
    '갈대 샛길',
    2,
    4,
    `
...v..v.
.hhvhhv.
...vv...
hhhvhhh.
...v..v.
..hvvhv.
..v..vv.
`,
  ],
  [
    '물레방아 삼거리',
    4,
    3,
    `
..vv....
..vvhh..
.hvv....
hhvvhhh.
..vh..v.
..v..hvh
.hvh..vv
`,
  ],
  [
    '네 갈래 물길',
    4,
    5,
    `
.vv..vv.
.vh..hv.
.hhvvhh.
..hvvh..
.hhvvhh.
.vh..hv.
.vv..vv.
`,
  ],
  [
    '오솔길 종점',
    6,
    4,
    `
.vv.....
.hvhhhv.
...v..v.
.hhvhhv.
.v...vv.
.vhhhvhh
.....vv.
`,
  ],
];

const islandPlans: DistrictPlan[] = [
  [
    '네 섬의 아침',
    3,
    3,
    `
hhv..vhh
vvv..hvv
.hh..hh.
........
.vv..hhv
hhh..vvv
.vv..hv.
`,
  ],
  [
    '어부의 세 섬',
    5,
    2,
    `
.vh..vhh
hhv..vvv
.vv..vhv
.....hvh
........
..vhhhv.
.hvvvhh.
`,
  ],
  [
    '물수제비 여울',
    4,
    1,
    `
hhv...vv
vvh...hh
......vh
..hvv...
..vhh...
h.....vv
vv.hhhvh
`,
  ],
  [
    '징검섬 등대',
    2,
    5,
    `
.vh..hhh
.hv..vvh
vvv.....
....hhv.
.hh.vvh.
.vv.....
.hv..hhv
`,
  ],
  [
    '남풍 조각섬',
    1,
    2,
    `
hvv.hh..
hhv.vv..
.....v..
.hh....v
.vv..hvh
.hv..vvv
..v....h
`,
  ],
  [
    '멀고 가까운 섬',
    6,
    4,
    `
hh..vhv.
vv..hhvh
.v..vv..
........
vvh...hv
hhh.v.hh
.vh.vh.v
`,
  ],
  [
    '다섯 포구',
    3,
    1,
    `
.vh..hhv
.hh..vv.
........
hvv.hvh.
vhh.vvh.
........
..hhvvh.
`,
  ],
  [
    '썰물의 군도',
    2,
    4,
    `
d.vvv..d
..hhh...
..vhh.vv
......hh
.vv...vh
.hhv....
.vvh..hh
`,
  ],
  [
    '바람개비 섬마을',
    4,
    5,
    `
.hvv..hh
.hhh..vh
.vv....v
.....h..
.hh.hvh.
.vv.vhh.
..v.vvh.
`,
  ],
  [
    '새벽 군도',
    5,
    5,
    `
hvv...hh
.hh.v.hh
....vh..
hh..hh..
vv.....v
...vv.hv
..hhv.hv
`,
  ],
];

const satellitePlans: DistrictPlan[] = [
  [
    '시청 앞 광장',
    3,
    3,
    `
..hhvv..
........
h.vvvv.v
v.hhhh.h
v.hvhv.v
........
..hhhv..
`,
  ],
  [
    '동쪽 전망대',
    2,
    3,
    `
..vh..d.
..hh....
.....hhv
v.vvvv..
h.vhhh.v
..hhvv.h
h......v
`,
  ],
  [
    '해시계 광장',
    3,
    4,
    `
d..hh..d
...vv...
h.......
v.hvvv.h
h.hhhv.v
..vvvh.h
h......d
`,
  ],
  [
    '물빛 중앙역',
    4,
    3,
    `
..hhh..h
h......v
v.vhvv.v
..hhhh..
h.vvhv.h
v......v
...hvh..
`,
  ],
  [
    '벚꽃 둥근뜰',
    3,
    2,
    `
.hh..hv.
.v....v.
...vv...
h.hhhh.h
v.vhhv.v
..hvvh..
d......d
`,
  ],
  [
    '돌고래 관측소',
    5,
    3,
    `
d..hvh.d
....v...
h.hv....
v.vhhv.h
h.vvvv.v
..hhvv.v
d......h
`,
  ],
  [
    '남문 장터',
    3,
    4,
    `
hv..hh.d
v...vv..
........
v.vhvh.v
h.hvvh.v
v.hhvh.h
v.vvvv..
`,
  ],
  [
    '별자리 정거장',
    4,
    2,
    `
d..hhv.d
h......v
..hvvv..
v.hhhh.h
v..vhv.h
h......h
d..vvh..
`,
  ],
  [
    '등대지기 뜰',
    2,
    2,
    `
.hv..hhd
.h......
...vvv.h
hh.hhv.v
vv.hhh.v
...vvv..
hv....hh
`,
  ],
  [
    '섬 한가운데',
    4,
    4,
    `
..hhh.d.
h.....v.
v.vhhv..
h.hvvv.h
..vhhh.v
h.vvvv.h
v......d
`,
  ],
];

function buildDistrict(kind: DistrictKind, plan: DistrictPlan, index: number): CampaignDesign {
  const [name, originX, originY, drawing] = plan;
  const rows = drawing.trim().split('\n');
  const variant = index + 1;
  const stalls: Stall[] = [];
  const coachCells = new Set<number>();

  // Long coaches need extra space. Keep their immediate neighbors short, and
  // keep diagonal outposts small so their corners leave the alley clear.
  for (const [row, symbols] of rows.entries()) {
    for (const [col, symbol] of [...symbols].entries()) {
      if (symbol !== 'h' && symbol !== 'v') continue;
      if ((2 * col + row + variant) % 5 !== 0) continue;
      const neighbors = [symbols[col - 1], symbols[col + 1], rows[row - 1]?.[col], rows[row + 1]?.[col]];
      if (!neighbors.includes('d')) coachCells.add(row * 10 + col);
    }
  }

  for (const [row, symbols] of rows.entries()) {
    for (const [col, symbol] of [...symbols].entries()) {
      if (symbol === '.') continue;
      const cell = row * 10 + col;
      const across = col < originX ? -90 : 90;
      const vertical = row < originY ? 0 : 180;
      const diagonal = vertical === 0 ? across / 2 : (across * 3) / 2;
      const angle = symbol === 'v' ? vertical : symbol === 'h' ? across : diagonal;
      const step = symbol === 'v' ? 10 : 1;
      const nearCoach = coachCells.has(cell - step) || coachCells.has(cell + step);
      const sizes = [16, 24, 32] as const;
      let capacity: Stall[3] = sizes[(2 * row + col + variant) % (nearCoach ? 2 : 3)];
      if (coachCells.has(cell)) capacity = 48;
      if (symbol === 'd') capacity = 16;
      const district = (col < 4 ? 0 : 1) + (row < 3 ? 0 : 2);
      const colorBand = kind !== 'branch' && (col + row + variant) % 3 !== 0 ? district : undefined;
      stalls.push([46 + col * 44, 375 + row * 44, angle, capacity, colorBand]);
    }
  }
  return { name, kind, variant, stalls };
}

export const districtStages: CampaignDesign[] = [
  ...branchPlans.map((plan, i) => buildDistrict('branch', plan, i)),
  ...islandPlans.map((plan, i) => buildDistrict('islands', plan, i)),
  ...satellitePlans.map((plan, i) => buildDistrict('satellite', plan, i)),
];
