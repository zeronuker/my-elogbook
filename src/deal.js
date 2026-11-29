// Deals `n` different items from a list, in random order (Fisher-Yates). The random source is a parameter so a test can repeat it.
export function deal(list, n, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}
