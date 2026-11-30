import type { CampaignDesign, Stall } from './types';

type Point = readonly [number, number];
type Range = readonly [number, number];
const rad = Math.PI / 180;
const seats = [16, 24, 32, 48] as const;

function stall(x: number, y: number, heading: number, shape: number, band: number): Stall {
  const round = (value: number) => Math.round(value * 10) / 10;
  return [round(x), round(y), round(heading), seats[shape % seats.length], band];
}

// Each arc has its own tangent. Leave enough clearance between the *inner* ends
// of two coaches, which are closer together than their centres on the curve.
function fan(
  [cx, cy]: Point,
  radii: number[],
  [from, to]: Range,
  flow: 'clockwise' | 'counterclockwise' | 'split' | 'alternate',
  options: { twist?: number; slit?: Range; phase?: number } = {},
): Stall[] {
  const result: Stall[] = [];
  for (const [row, radius] of radii.entries()) {
    const sweep = to - from;
    const pitch = (2 * Math.atan(25 / (radius - 16))) / rad;
    const intervals = Math.floor(sweep / pitch);
    for (let i = 0; i <= intervals; i++) {
      const theta = from + (options.twist ?? 0) * row + (intervals ? (sweep * i) / intervals : sweep / 2);
      if (options.slit && theta > options.slit[0] && theta < options.slit[1]) continue;
      const x = cx + radius * Math.sin(theta * rad);
      const y = cy - radius * Math.cos(theta * rad);
      // Use a 28-unit margin to keep the longest rotated coach inside the yard.
      if (x < 41 || x > 359 || y < 378 || y > 635) continue;
      const reverse =
        flow === 'counterclockwise' ||
        (flow === 'split' && i < intervals / 2) ||
        (flow === 'alternate' && row % 2 === 1);
      result.push(stall(x, y, theta + (reverse ? -90 : 90), row * 3 + i + (options.phase ?? 0), row));
    }
  }
  return result;
}

// Half extents describe the four lanes around a courtyard. The two side lanes
// stop before the horizontal lanes, leaving a real turning gap at each corner.
// Gaps and split lanes change the paths that an inner vehicle has to clear.
type Edge = 'top' | 'right' | 'bottom' | 'left';
type Flow = 1 | -1 | 'split';
type FrameOptions = {
  turn?: number;
  lean?: number;
  gaps?: Partial<Record<Edge, Range>>;
  directions?: readonly [Flow, Flow, Flow, Flow];
  phase?: number;
};

function frame([cx, cy]: Point, [halfW, halfH]: Point, options: FrameOptions = {}): Stall[] {
  const stalls: Stall[] = [];
  const turn = options.turn ?? 0;
  const lean = options.lean ?? 0;
  const directions = options.directions ?? [1, 1, -1, -1];
  const rows: [Edge, number, number, number, number, number][] = [
    ['top', -halfW + 10 + lean, -halfH, halfW - 10 + lean, -halfH, 90],
    [
      'right',
      halfW + lean * (1 - 43 / halfH),
      -halfH + 43,
      halfW - lean * (1 - 43 / halfH),
      halfH - 43,
      180 + Math.atan(lean / halfH) / rad,
    ],
    ['bottom', -halfW + 10 - lean, halfH, halfW - 10 - lean, halfH, 90],
    [
      'left',
      -halfW + lean * (1 - 43 / halfH),
      -halfH + 43,
      -halfW - lean * (1 - 43 / halfH),
      halfH - 43,
      180 + Math.atan(lean / halfH) / rad,
    ],
  ];
  for (const [side, [edge, x0, y0, x1, y1, angle]] of rows.entries()) {
    if ((edge === 'left' || edge === 'right') && halfH < 43) continue;
    const count = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 49) + 1;
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const gap = options.gaps?.[edge];
      if (gap && t >= gap[0] && t <= gap[1]) continue;
      const x = x0 + t * (x1 - x0);
      const y = y0 + t * (y1 - y0);
      const direction = directions[side];
      const reverse = direction === -1 || (direction === 'split' && t < 0.5);
      stalls.push(
        stall(
          cx + x * Math.cos(turn * rad) - y * Math.sin(turn * rad),
          cy + x * Math.sin(turn * rad) + y * Math.cos(turn * rad),
          angle + turn + (reverse ? 180 : 0),
          i + 3 * side + (options.phase ?? 0),
          side,
        ),
      );
    }
  }
  return stalls;
}

const fanDesigns: [string, Stall[]][] = [
  ['조개부채 선착장', fan([200, 650], [64, 105, 146, 187, 228, 269], [-70, 70], 'split')],
  ['서풍 돛마루', fan([360, 540], [76, 116, 156, 196, 236, 276, 316], [-157, -32], 'clockwise')],
  [
    '아래로 핀 물결',
    fan([182, 362], [75, 115, 155, 195, 235, 275], [112, 246], 'counterclockwise', { twist: 2 }),
  ],
  ['두 갈래 가리비', fan([201, 655], [70, 110, 150, 190, 230, 270], [-75, 75], 'split', { slit: [-10, 10] })],
  [
    '밀려오는 너울',
    fan([47, 615], [77, 119, 161, 203, 245, 287, 329], [-17, 98], 'alternate', { twist: -2 }),
  ],
  [
    '마주 선 두 돛',
    [
      ...fan([49, 645], [65, 107, 149, 191, 233, 275], [0, 27], 'counterclockwise'),
      ...fan([351, 645], [65, 107, 149, 191, 233, 275], [-27, 0], 'clockwise', { phase: 1 }),
      ...[0, 1, 2].map((i) => stall(200, 520 + i * 47, 0, i + 2, 6)),
    ],
  ],
  ['비껴 선 해무', fan([371, 638], [82, 123, 164, 205, 246, 287, 328], [-102, 6], 'split', { twist: 2 })],
  [
    '새벽의 반원',
    fan([126, 375], [62, 103, 144, 185, 226, 267], [78, 220], 'alternate', { slit: [142, 153] }),
  ],
  [
    '안개 속 등대빛',
    fan([17, 488], [70, 110, 150, 190, 230, 270, 310, 350], [33, 152], 'counterclockwise', {
      twist: -1,
      slit: [86, 95],
    }),
  ],
  [
    '쌍월 포구',
    [
      ...fan([225, 492], [59, 99, 139, 179, 219], [-132, -45], 'counterclockwise'),
      ...fan([173, 535], [69, 109, 149, 189, 229], [43, 134], 'clockwise', { phase: 2 }),
    ],
  ],
];

const ringDesigns: [string, Stall[]][] = [
  [
    '사각 방파제',
    [...frame([200, 508], [156, 122]), ...frame([200, 508], [110, 77], { directions: [-1, -1, 1, 1] })],
  ],
  [
    '서쪽 수문',
    [
      ...frame([198, 508], [145, 124], { gaps: { left: [0.3, 0.7] }, directions: [-1, 1, -1, 'split'] }),
      ...frame([198, 508], [99, 80], { phase: 2, gaps: { top: [0, 0.18] } }),
    ],
  ],
  [
    '비스듬한 갑문',
    [
      ...frame([200, 509], [135, 121], { lean: 16, directions: ['split', 1, -1, -1] }),
      ...frame([200, 509], [88, 77], { lean: 10, phase: 1 }),
    ],
  ],
  [
    '마름모 등대',
    [
      ...frame([200, 509], [105, 86], { turn: 35 }),
      ...frame([200, 509], [59, 44], { turn: 35, phase: 2 }),
      stall(349, 438, 90, 2, 4),
      stall(313, 392, 35, 3, 4),
      stall(51, 580, -90, 2, 5),
      stall(87, 626, 215, 0, 5),
    ],
  ],
  [
    '긴 안뜰 부두',
    [
      ...frame([200, 512], [156, 82], { directions: ['split', 1, 'split', -1] }),
      ...frame([200, 512], [107, 40], { directions: [-1, 1, 1, -1] }),
      ...[-1, 1].flatMap((side) =>
        [-1, 0, 1].map((i) => stall(200 + i * 53, 512 + 124 * side, side * 90, i + 2, 4)),
      ),
    ],
  ],
  [
    '물길 사이 쌍선창',
    [
      ...frame([110, 510], [65, 121], { directions: [-1, 1, -1, 1] }),
      ...frame([288, 510], [65, 121], { directions: [1, -1, 1, -1], phase: 1 }),
    ],
  ],
  [
    '두 문 사이',
    [
      ...frame([200, 507], [149, 124], { gaps: { top: [0.3, 0.51], bottom: [0.55, 0.75] } }),
      ...frame([200, 507], [102, 79], { gaps: { left: [0, 0.1] }, directions: ['split', -1, 'split', 1] }),
      stall(198, 507, 0, 2, 4),
    ],
  ],
  [
    '돌아나가는 모랫길',
    [
      ...frame([200, 510], [135, 99], { turn: -12, gaps: { right: [0.4, 0.6] } }),
      ...frame([200, 510], [87, 55], { turn: -12, directions: [-1, 1, 1, -1] }),
    ],
  ],
  [
    '작은 뜰 큰 뜰',
    [
      ...frame([200, 508], [155, 126], { directions: [-1, 'split', 1, -1] }),
      ...frame([178, 508], [89, 80], { directions: [1, -1, 'split', 1] }),
      ...[-1, 0, 1].map((i) => stall(308, 508 + i * 52, 0, i + 1, 4)),
    ],
  ],
  [
    '긴 수로의 성곽',
    [
      ...frame([200, 507], [139, 122], {
        lean: -15,
        directions: [1, -1, -1, -1],
        gaps: { bottom: [0.1, 0.3] },
      }),
      ...frame([200, 507], [90, 76], { lean: -9, phase: 2, gaps: { right: [0, 0.15] } }),
      ...[-1, 1].map((i) => stall(200 + i * 41, 507, i * 90, 2 + i, 4)),
    ],
  ],
];

export const arcStages: CampaignDesign[] = [
  ...fanDesigns.map(([name, stalls], i) => ({ kind: 'fan' as const, variant: i + 1, name, stalls })),
  ...ringDesigns.map(([name, stalls], i) => ({ kind: 'ring' as const, variant: i + 1, name, stalls })),
];
