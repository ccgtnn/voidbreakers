import { expect, test } from 'vitest';
import { controlMatch, seeds } from './performance-fixture';

// Hearthstone mulligan order: draw replacements before returning held instances.
// Baseline hashes confirmed by reverting only mulligan.ts to main 52df7d1; SHA-256 of JSON.stringify(state).
const expected = [
  { seed: 1, winner: 0, turns: 32, actions: 122,
    hash: '5ec4a4d66783817e5c6a67501fac1d0df36ff2b685bef6348444604fd53630c6' },
  { seed: 7, winner: 0, turns: 45, actions: 159,
    hash: '4fb9091a1e67919b497c088aa2bd54be38bccc544fe3f67f9811d0ffe4b98f58' },
  { seed: 42, winner: 0, turns: 26, actions: 92,
    hash: 'f48c2ad6a73a6d63028c4e2e9e86da4bab91c7a225dcbdc95f9bbf6f709e2f28' },
];

test('three seeded bot matches preserve deterministic final states', () => {
  expect(seeds.map(seed => controlMatch(seed).result)).toEqual(expected);
}, 55_000);
