// Simple seedable RNG (Mulberry32) for reproducible experiments.
// Usage: call `seed(someNumber)` at start of an experiment to get repeatable runs.
let _state = (Date.now() >>> 0);
export function seed(s: number) {
  _state = s >>> 0;
}

export function random(): number {
  // mulberry32
  let t = _state += 0x6D2B79F5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
