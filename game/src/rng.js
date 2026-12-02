// Seeded random numbers for Neon Monsoon Grand Prix.
// Everything in the game that needs randomness uses one of these generators,
// seeded from a fixed number, so a given seed always builds the same world
// and the same race. Math.random and Date.now are never used for gameplay.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small helper: pick a value in [min, max) from a seeded generator. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}
