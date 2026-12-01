import { expect, test } from 'vitest';
import { createRng, nextRandom, shuffle } from '../../src/shared/index';

test('the same seed produces the same shuffle', () => {
  const input = Array.from({ length: 20 }, (_, index) => index);
  expect(shuffle(input, createRng(42))).toEqual(shuffle(input, createRng(42)));
});

test('returns a new array without changing the input', () => {
  const input = Object.freeze([1, 2, 3, 4, 5]);
  const result = shuffle(input, createRng(42));
  expect(input).toEqual([1, 2, 3, 4, 5]);
  expect(result).not.toBe(input);
});

test('preserves every element, including duplicates and object identities', () => {
  const first = { name: 'first' };
  const second = { name: 'second' };
  const input = [first, second, first, undefined];
  const result = shuffle(input, createRng(42));
  expect(result).toHaveLength(input.length);
  for (const element of new Set(input)) {
    expect(result.filter((value) => value === element).length)
      .toBe(input.filter((value) => value === element).length);
  }
});

test('advances RNG once for each swap in Fisher–Yates', () => {
  const state = createRng(42);
  const expected = createRng(42);
  shuffle([1, 2, 3, 4, 5], state);
  for (let index = 0; index < 4; index += 1) nextRandom(expected);
  expect(state).toEqual(expected);
  expect(state).not.toEqual(createRng(42));
});

test.each([{ input: [] }, { input: [1] }])(
  'handles a trivial array $input without drawing random numbers', ({ input }) => {
    const state = createRng(42);
    const result = shuffle(input, state);
    expect(result).toEqual(input);
    expect(result).not.toBe(input);
    expect(state).toEqual(createRng(42));
  },
);
