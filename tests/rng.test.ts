import { expect, test } from 'vitest';
import { createRng, nextRandom } from '../src/shared/index';

test('same seed produces the same sequence', () => {
  const first = createRng(42);
  const second = createRng(42);
  const values = Array.from({ length: 100 }, () => nextRandom(first));
  expect(values).toEqual(Array.from({ length: 100 }, () => nextRandom(second)));
  expect(new Set(values).size).toBeGreaterThan(1);
  expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
});

test('a serialized copy continues the same sequence independently', () => {
  const original = createRng(0);
  for (let index = 0; index < 17; index += 1) nextRandom(original);
  const copy = JSON.parse(JSON.stringify(original));
  expect(copy).not.toBe(original);
  expect(Array.from({ length: 100 }, () => nextRandom(copy)))
    .toEqual(Array.from({ length: 100 }, () => nextRandom(original)));
});
