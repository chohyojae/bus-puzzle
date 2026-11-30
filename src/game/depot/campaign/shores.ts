import type { CampaignDesign, Stall } from './types';

const seats = [16, 24, 32, 48] as const;

interface Wedge {
  name: string;
  widths: number[];
  centers: number[];
  up: boolean;
  rim: number[];
}

// Each row is a cross-section. The offsets move the tip, shoulder, or waist
// without stretching the vehicles. A subset of the rows has sloping rim cars.
const wedges: Wedge[] = [
  {
    name: '돛을 편 나룻배',
    widths: [6, 6, 5, 4, 4, 3, 2],
    centers: [0, 0, 4, 4, 0, 0, 0],
    up: false,
    rim: [1, 3, 5],
  },
  {
    name: '모래톱 끝',
    widths: [6, 5, 4, 4, 3, 2, 2, 1],
    centers: [-6, -6, 0, 9, 15, 23, 30, 40],
    up: false,
    rim: [0, 2, 4, 6],
  },
  {
    name: '뒤집힌 고깔',
    widths: [7, 6, 5, 4, 3, 3, 2],
    centers: [0, 0, 0, 0, 0, 0, 0],
    up: true,
    rim: [2, 4, 6],
  },
  {
    name: '한쪽 돛',
    widths: [6, 6, 5, 5, 4, 3, 2, 2],
    centers: [12, 12, 0, -3, -16, -26, -40, -50],
    up: true,
    rim: [1, 3, 5, 7],
  },
  {
    name: '깊은 물잔',
    widths: [6, 6, 6, 5, 4, 3, 2, 2],
    centers: [0, 0, 0, 0, 0, 0, 0, 0],
    up: false,
    rim: [0, 2, 4, 6],
  },
  {
    name: '비탈 선착장',
    widths: [6, 5, 5, 4, 3, 3, 2],
    centers: [-12, -5, 2, 14, 29, 44, 60],
    up: true,
    rim: [1, 3, 5],
  },
  {
    name: '연꼬리',
    widths: [3, 5, 6, 5, 4, 3, 2, 1],
    centers: [0, 0, 0, 4, 8, 10, 0, -8],
    up: false,
    rim: [0, 2, 4, 6],
  },
  {
    name: '조각 얼음',
    widths: [7, 5, 5, 3, 3, 2, 1],
    centers: [0, 14, 14, -4, -4, -24, -40],
    up: false,
    rim: [1, 3, 5],
  },
  {
    name: '물수리 날개',
    widths: [4, 6, 7, 6, 5, 4, 2],
    centers: [0, 0, 0, -8, -17, -29, -36],
    up: true,
    rim: [0, 3, 5],
  },
  {
    name: '곶을 도는 배',
    widths: [6, 7, 6, 5, 5, 3, 2, 1],
    centers: [6, 0, -3, -14, -18, -30, -30, -18],
    up: false,
    rim: [2, 4, 6],
  },
];

function wedgeStage(recipe: Wedge, index: number): CampaignDesign {
  const stalls: Stall[] = [];
  const pitch = 50;
  const rowY = (row: number) => 506 + (recipe.up ? -1 : 1) * (row - (recipe.widths.length - 1) / 2) * 36;
  for (const [row, width] of recipe.widths.entries()) {
    const center = 200 + recipe.centers[row];
    for (let col = 0; col < width; col++) {
      const direction = (row + index) % 3 === 0 ? 90 : -90;
      stalls.push([
        center + (col - (width - 1) / 2) * pitch,
        rowY(row),
        direction,
        seats[(row * 3 + col + index) % 4],
        row,
      ]);
    }
    if (!recipe.rim.includes(row)) continue;
    for (const side of [-1, 1]) {
      const neighbors = recipe.widths.flatMap((w, r) =>
        Math.abs(row - r) <= 1 ? [side * recipe.centers[r] + ((w - 1) * pitch) / 2] : [],
      );
      const x = 200 + side * (Math.max(...neighbors) + 47);
      if (x < 40 || x > 360) continue;
      stalls.push([x, rowY(row), side * (recipe.up ? 153 : 27), seats[(row + index) % 4], 8]);
    }
  }
  return { kind: 'wedge', name: recipe.name, variant: index + 1, stalls };
}

interface Shore {
  name: string;
  // Horizontal position of the seam, sampled from top to bottom.
  seam: number[];
  mirror: boolean;
  reverse: boolean;
  empty: [number, number][];
}

const shores: Shore[] = [
  { name: '두 물길', seam: [130, 185, 245], mirror: false, reverse: false, empty: [] },
  { name: '갈대와 모래', seam: [255, 205, 150], mirror: false, reverse: true, empty: [[0, 0]] },
  { name: '굽은 방파제', seam: [145, 145, 230, 245], mirror: true, reverse: false, empty: [[7, 0]] },
  {
    name: '엇갈린 물빛',
    seam: [240, 170, 165, 228],
    mirror: false,
    reverse: true,
    empty: [
      [0, 1],
      [6, 0],
    ],
  },
  { name: '두 갈래 조류', seam: [125, 210, 265, 185], mirror: true, reverse: true, empty: [[4, 1]] },
  {
    name: '썰물의 경계',
    seam: [280, 245, 205, 140],
    mirror: false,
    reverse: false,
    empty: [
      [2, 0],
      [3, 0],
    ],
  },
  {
    name: '해안 절벽',
    seam: [188, 188, 110, 120, 215],
    mirror: true,
    reverse: false,
    empty: [
      [0, 2],
      [7, 0],
    ],
  },
  { name: '포개진 물결', seam: [140, 240, 235, 140, 180], mirror: false, reverse: true, empty: [[3, 1]] },
  {
    name: '갈라진 빙하',
    seam: [252, 145, 120, 210, 265],
    mirror: true,
    reverse: true,
    empty: [
      [1, 0],
      [6, 0],
    ],
  },
  {
    name: '만조의 수문',
    seam: [170, 255, 150, 225, 135],
    mirror: false,
    reverse: false,
    empty: [
      [0, 0],
      [4, 0],
      [7, 1],
    ],
  },
];

function shoreStage(recipe: Shore, index: number): CampaignDesign {
  const stalls: Stall[] = [];
  const cut = (y: number) => {
    const t = Math.min(1, Math.max(0, (y - 350) / 313)) * (recipe.seam.length - 1);
    const i = Math.floor(t);
    return recipe.seam[i] + (recipe.seam[Math.min(i + 1, recipe.seam.length - 1)] - recipe.seam[i]) * (t - i);
  };
  const place = (x: number, y: number, angle: number, size: number, band: number) =>
    stalls.push([recipe.mirror ? 400 - x : x, y, recipe.mirror ? -angle : angle, seats[size % 4], band]);
  for (let row = 0; row < 8; row++) {
    const y = 381 + row * 36;
    for (let col = 0; col < 6; col++) {
      const x = 41 + col * 50 + (row % 2) * 5;
      if (x + 24 > Math.min(cut(y - 15), cut(y), cut(y + 15))) continue;
      if (recipe.empty.some(([r, c]) => r === row && c === col)) continue;
      place(x, y, -90, row + col * 3 + index, 0);
    }
  }
  for (let col = 0; col < 8; col++) {
    const x = 364 - col * 35;
    for (let row = 0; row < 6; row++) {
      const y = 381 + row * 50 + (col % 2) * 4;
      if (x - 16 < Math.max(cut(y - 24), cut(y), cut(y + 24))) continue;
      place(x, y, (col % 3 === 0) === recipe.reverse ? 180 : 0, row * 3 + col + index, 1);
    }
  }
  return { kind: 'bands', name: recipe.name, variant: index + 1, stalls };
}

export const shoreStages = [...wedges.map(wedgeStage), ...shores.map(shoreStage)];
