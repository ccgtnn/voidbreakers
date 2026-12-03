import { expect, test } from 'vitest';
import { controlMatch, seeds } from './performance-fixture';

// Recorded on main 2a3dbd3 before engine optimizations; SHA-256 of JSON.stringify(state).
const expected = [
  { seed: 1, winner: 0, turns: 34, actions: 138,
    hash: '68b7dfeee011dd7b6bb8a1d9e27fd15165f1e448dc7a408ae49534d119a602d1' },
  { seed: 7, winner: 0, turns: 25, actions: 90,
    hash: 'a2947e7ebe5701384d11a4acd2ae4127284c0abf4cad3c6d2c3f7be54445e23d' },
  { seed: 42, winner: 0, turns: 24, actions: 93,
    hash: '8f66f28506b21f8cb427bbcb2299ca5f10a372adf4439ae9e9846ae87c586dbd' },
];

test('three seeded bot matches preserve the pre-optimization final states', () => {
  expect(seeds.map(seed => controlMatch(seed).result)).toEqual(expected);
}, 55_000);
