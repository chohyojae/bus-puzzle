import { expansionMinimum } from './expansion';
import { expansionData } from './expansion-data';
import { publishedStageOrder } from './published-order';
import { randomSequence } from './random';

export const MIN_MIXED_SCORE = 70;
export const CHAPTER_SIZE = 50;
// Scores use the unrounded result from four play policies and 32 seeds per policy.
export const stageScores: number[] = [
  3.1978283898305078, // depot-lighthouse
  95.37388392857143, // depot-wave
  94.09598214285715, // depot-sunset
  95.87983630952381, // depot-pinwheel-1
  43.03010838952723, // depot-wedge-1
  92.87605406746032, // depot-comb-1
  94.42429315476191, // depot-branch-1
  88.1477985146605, // depot-fan-1
  94.45095486111113, // depot-twin-1
  11.18711703431373, // depot-ring-1
  12.211727914222873, // depot-islands-1
  94.08463541666667, // depot-bands-1
  63.13049768518519, // depot-satellite-1
  93.56336805555556, // depot-pinwheel-2
  87.72364267676767, // depot-wedge-2
  59.963948414116516, // depot-comb-2
  92.92751736111111, // depot-branch-2
  33.013020833333336, // depot-fan-2
  55.01838282230464, // depot-twin-2
  43.47217605939319, // depot-ring-2
  95.68452380952381, // depot-islands-2
  35.9536480591168, // depot-bands-2
  92.13391426282051, // depot-satellite-2
  94.97860863095238, // depot-pinwheel-3
  94.80096726190477, // depot-wedge-3
  89.69555844907407, // depot-comb-3
  13.202406588637059, // depot-branch-3
  95.1450892857143, // depot-fan-3
  95.30598958333334, // depot-twin-3
  50.34968006891836, // depot-ring-3
  93.02349668560606, // depot-islands-3
  94.48939732142858, // depot-bands-3
  51.01164135343823, // depot-satellite-3
  96.73084077380953, // depot-pinwheel-4
  52.99140542459082, // depot-wedge-4
  92.9018124401341, // depot-comb-4
  80.26458333333333, // depot-branch-4
  45.69512907159392, // depot-fan-4
  94.36941964285715, // depot-twin-4
  96.48251488095238, // depot-ring-4
  53.187325496407524, // depot-islands-4
  93.74674479166667, // depot-bands-4
  95.6919642857143, // depot-satellite-4
  9.115317234848485, // depot-pinwheel-5
  87.90361319966581, // depot-wedge-5
  88.65932436342592, // depot-comb-5
  91.96371378113027, // depot-branch-5
  92.00415826612904, // depot-fan-5
  60.96333969371367, // depot-twin-5
  94.67912946428572, // depot-ring-5
  60.77774439102564, // depot-islands-5
  54.87251109237856, // depot-bands-5
  87.29570646367522, // depot-satellite-5
  92.69078752955083, // depot-pinwheel-6
  17.335873382260097, // depot-wedge-6
  95.13206845238096, // depot-comb-6
  94.8015873015873, // depot-branch-6
  47.35055605877617, // depot-fan-6
  94.73028273809523, // depot-twin-6
  10.771019345238097, // depot-ring-6
  95.08928571428572, // depot-islands-6
  93.00704794337607, // depot-bands-6
  45.32825909112673, // depot-satellite-6
  96.00818452380952, // depot-pinwheel-7
  94.68284970238095, // depot-wedge-7
  47.64858786024494, // depot-comb-7
  82.3374046984073, // depot-branch-7
  90.13052335349462, // depot-fan-7
  94.69401041666667, // depot-twin-7
  88.2087673611111, // depot-ring-7
  93.14232772435898, // depot-islands-7
  94.58705357142857, // depot-bands-7
  87.76766213037635, // depot-satellite-7
  53.88101270806076, // depot-pinwheel-8
  71.62633201628351, // depot-wedge-8
  45.95714718842546, // depot-comb-8
  44.5747113400922, // depot-branch-8
  93.4271701388889, // depot-fan-8
  87.51664603369655, // depot-twin-8
  11.780719521604938, // depot-ring-8
  91.03317901234568, // depot-islands-8
  96.1774672809829, // depot-bands-8
  93.98871527777779, // depot-satellite-8
  93.96918402777779, // depot-pinwheel-9
  27.25431247355075, // depot-wedge-9
  19.019355196990322, // depot-comb-9
  88.45286606439979, // depot-branch-9
  36.011009462181335, // depot-fan-9
  94.08765388257576, // depot-twin-9
  11.05870535714286, // depot-ring-9
  95.33962673611111, // depot-islands-9
  93.80642361111113, // depot-bands-9
  17.099662415529878, // depot-satellite-9
  94.84002976190476, // depot-pinwheel-10
  93.19433022660819, // depot-wedge-10
  90.56148855496656, // depot-comb-10
  18.068731398809522, // depot-branch-10
  38.96640000684597, // depot-fan-10
  45.45534620098039, // depot-twin-10
  8.330891927083332, // depot-ring-10
  90.64987486471861, // depot-islands-10
  94.72563244047619, // depot-bands-10
  92.85807291666669, // depot-satellite-10
  ...expansionData.map(([, score]) => score),
];

// Spread nearby scores across different chapters, then shuffle each chapter.
// A fixed seed keeps the same stop at the same number on every device and replay.
function mixChapters(sources: number[], scores: number[]) {
  const choose = randomSequence(0x425578);
  function shuffle(items: number[]) {
    for (let end = items.length - 1; end > 0; end--) {
      const index = choose(end + 1);
      [items[end], items[index]] = [items[index], items[end]];
    }
    return items;
  }
  const chapters = Array.from({ length: sources.length / CHAPTER_SIZE }, () => [] as number[]);
  sources.sort((a, b) => scores[a] - scores[b] || a - b);
  for (let i = 0; i < sources.length; i += chapters.length) {
    const draw = shuffle(sources.slice(i, i + chapters.length));
    for (const [chapter, source] of draw.entries()) chapters[chapter].push(source);
  }
  return chapters.flatMap(shuffle);
}

const firstStages = publishedStageOrder.slice(0, CHAPTER_SIZE);
const fixedSources = new Set(firstStages);
export const stageOrder = [
  ...firstStages,
  ...mixChapters(
    stageScores.map((_, i) => i).filter((i) => !fixedSources.has(i)),
    stageScores,
  ),
];

// Minimum simultaneous bays, indexed by stable source index.
const minimumBays = [
  4, 7, 7, 7, 5, 6, 7, 5, 6, 5, 4, 5, 5, 6, 5, 5, 6, 5, 4, 4, 7, 4, 6, 7, 7, 6, 4, 7, 7, 4, 6, 7, 4, 7, 5, 6,
  6, 4, 7, 7, 4, 6, 7, 4, 4, 5, 6, 6, 5, 7, 4, 4, 5, 6, 4, 7, 7, 5, 7, 4, 7, 5, 4, 7, 7, 4, 5, 6, 7, 5, 5, 7,
  6, 6, 6, 5, 5, 6, 5, 4, 5, 4, 6, 6, 4, 5, 5, 4, 6, 5, 6, 6, 5, 7, 6, 4, 6, 4, 4, 4, 5, 7, 6,
];

export function stageMinimum(sourceIndex: number) {
  return sourceIndex < minimumBays.length ? minimumBays[sourceIndex] : expansionMinimum(sourceIndex);
}
