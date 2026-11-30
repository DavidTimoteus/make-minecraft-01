// Deterministic randomness: one small seeded generator for world generation, plus a smooth value
// noise field for the isle's outline, its rolling ground and its broken rocky underside.

/** Mulberry32: a fast generator; each call returns the next number in [0, 1). */
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable hash of an integer lattice point into [0, 1). */
export function hash2(x, y, seed = 1) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const ease = (t) => t * t * (3 - 2 * t);

/** Smooth value noise over the plane: 0..1, with a lattice cell one unit across. */
export function noise2(x, y, seed = 1) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = ease(x - ix);
  const fy = ease(y - iy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fy;
}

/** Three octaves of value noise: a coarser, more natural shape than one field alone. */
export function fbm2(x, y, seed = 1) {
  return noise2(x, y, seed) * 0.62 + noise2(x * 2.1, y * 2.1, seed + 17) * 0.26 + noise2(x * 4.3, y * 4.3, seed + 41) * 0.12;
}
