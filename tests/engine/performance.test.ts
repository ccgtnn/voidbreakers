import { expect, test } from 'vitest';
import { controlMatch, seeds } from './performance-fixture';

// Hearthstone mulligan order: draw replacements before returning held instances.
// Baseline hashes confirmed by reverting only mulligan.ts to main 52df7d1; SHA-256 of JSON.stringify(state).
const expected = [
  { seed: 1, winner: 0, turns: 28, actions: 110,
    hash: 'a88faffcb18fe4fc39d9660802af9c4531923c65fc1f0397c6343e52483dca84' },
  { seed: 7, winner: 0, turns: 46, actions: 160,
    hash: 'a23bca65fb5bbbf66ebad18d0e5633b3db6aa56ece6204b9062d13c126ad2741' },
  { seed: 42, winner: 0, turns: 30, actions: 111,
    hash: '58e613cce3bbbffb2de1653bd52d044eeef586481932110bb07c21075d57b889' },
];

test('three seeded bot matches preserve deterministic final states', () => {
  expect(seeds.map(seed => controlMatch(seed).result)).toEqual(expected);
}, 55_000);
