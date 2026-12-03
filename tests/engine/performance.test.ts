import { expect, test } from 'vitest';
import { controlMatch, seeds } from './performance-fixture';

// Recorded on main 2a3dbd3 before engine optimizations; SHA-256 of JSON.stringify(state).
const expected = [
  { seed: 1, winner: 0, turns: 36, actions: 139,
    hash: '93cf1357dd0e8442c2147a67a3129a9c43492e544b5bff776083029cfcee4484' },
  { seed: 7, winner: 0, turns: 25, actions: 90,
    hash: 'a2947e7ebe5701384d11a4acd2ae4127284c0abf4cad3c6d2c3f7be54445e23d' },
  { seed: 42, winner: 0, turns: 24, actions: 87,
    hash: '0ef1862bc00c8f6e9c64ccd91530d121e366cdf68ca678b05837ee99bcdf6d94' },
];

test('three seeded bot matches preserve the pre-optimization final states', () => {
  expect(seeds.map(seed => controlMatch(seed).result)).toEqual(expected);
}, 55_000);
