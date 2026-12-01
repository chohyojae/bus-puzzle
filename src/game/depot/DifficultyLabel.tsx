export function formatDifficulty(grade: number | undefined) {
  if (grade === 0) return '난이도 입문';
  return grade === undefined ? '난이도 미측정' : `난이도 ${grade}/10`;
}

export function DifficultyLabel({ grade }: { grade: number | undefined }) {
  const label = formatDifficulty(grade);
  return grade === 0 ? (
    <span role="img" aria-label={label}>
      난이도 🌱
    </span>
  ) : (
    label
  );
}
