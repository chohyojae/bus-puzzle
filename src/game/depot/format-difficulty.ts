export function formatDifficulty(grade: number | undefined) {
  return grade === undefined ? '난이도 미측정' : `난이도 ${grade}/10`;
}
