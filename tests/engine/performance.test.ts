import { expect, test } from 'vitest';
import { controlMatch, seeds } from './performance-fixture';

// Hearthstone mulligan order: draw replacements before returning held instances.
// Baseline hashes confirmed by reverting only mulligan.ts to main 52df7d1; SHA-256 of JSON.stringify(state).
const expected = [
  { seed: 1, winner: 0, turns: 32, actions: 122,
    hash: '5ec4a4d66783817e5c6a67501fac1d0df36ff2b685bef6348444604fd53630c6' },
  { seed: 7, winner: 0, turns: 46, actions: 167,
    hash: 'cf72e6e503e3225571d7e55283aaeec1e55a8c7e4ecd4e357657907bf9ed744c' },
  { seed: 42, winner: 0, turns: 30, actions: 111,
    hash: '58e613cce3bbbffb2de1653bd52d044eeef586481932110bb07c21075d57b889' },
];

test('three seeded bot matches preserve deterministic final states', () => {
  expect(seeds.map(seed => controlMatch(seed).result)).toEqual(expected);
}, 55_000);
