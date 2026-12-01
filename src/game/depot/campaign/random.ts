export function randomSequence(seed: number) {
  let word = seed >>> 0;
  return (limit: number) => {
    word ^= word << 13;
    word ^= word >>> 17;
    word ^= word << 5;
    return Math.floor(((word >>> 0) / 2 ** 32) * limit);
  };
}
