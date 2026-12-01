import { expect, it } from 'vitest';
import { formatDifficulty } from '../src/game/depot/DifficultyLabel';
import { displayDifficulty } from '../src/game/depot/stages';

it.each([
  [0, 0],
  [3.2, 0],
  [4.99, 0],
  [5, 0],
  [9.99, 0],
  [10, 1],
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
])('난이도 원점수 %s점을 표시 등급 %s로 환산한다', (score, grade) => {
  expect(displayDifficulty(score)).toBe(grade);
});

it('입문, 숫자 점수, 미측정에는 서로 다른 읽기용 이름을 쓴다', () => {
  expect(formatDifficulty(0)).toBe('난이도 입문');
  expect(formatDifficulty(1)).toBe('난이도 1/10');
  expect(formatDifficulty(10)).toBe('난이도 10/10');
  expect(formatDifficulty(undefined)).toBe('난이도 미측정');
});
