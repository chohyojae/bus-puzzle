import { expect, it } from 'vitest';
import { displayDifficulty } from '../src/game/depot/stages';

it.each([
  [0, 1],
  [3.2, 1],
  [14.99, 1],
  [15, 2],
  [19.99, 2],
  [20, 2],
  [74.99, 7],
  [75, 8],
  [79.99, 8],
  [80, 8],
  [94.99, 9],
  [95, 10],
  [99.99, 10],
  [100, 10],
])('난이도 원점수 %s점은 화면에 %s/10으로 표시한다', (score, grade) => {
  expect(displayDifficulty(score)).toBe(grade);
});
