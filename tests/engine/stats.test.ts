import { expect, test } from 'vitest';
import { getStat } from '../../src/engine/index';
import type { Modifier, Stat } from '../../src/engine/index';

function modifier(op: Modifier['op'], value: number): Modifier {
  return { id: `${op}-${value}`, source: { kind: 'player', player: 0 }, op, value, duration: 'permanent' };
}

test('stats order is set → multiply → add → max floor → min cap, independent of list interleaving', () => {
  const stat: Stat = { base: 99, modifiers: [
    modifier('min', 8.8), modifier('add', -10), modifier('max', 9), modifier('multiply', 1.5),
    modifier('set', 10), modifier('set', 8),
  ] };
  expect(getStat(stat)).toBe(8);
  expect(getStat({ base: 0, modifiers: [modifier('add', 2), modifier('multiply', 3), modifier('set', 4)] })).toBe(14);
  expect(getStat({ base: 5.9, modifiers: [] })).toBe(5);
  expect(getStat({ base: 0, modifiers: [modifier('set', -3), modifier('multiply', 2)] })).toBe(0);
});

test('multiple multipliers and additions compose; last set wins, max respects baseline and min caps apply', () => {
  expect(getStat({ base: 1, modifiers: [modifier('multiply', 2), modifier('multiply', 3),
    modifier('add', 2), modifier('add', 3)] })).toBe(11);
  expect(getStat({ base: 4, modifiers: [modifier('max', 7), modifier('max', 8), modifier('min', 10), modifier('min', 9)] })).toBe(4);
});

test('max uses the post-set baseline, before multiply and add', () => {
  expect(getStat({ base: 1, modifiers: [modifier('set', 6), modifier('multiply', 2),
    modifier('add', -10), modifier('max', 8)] })).toBe(6);
  expect(getStat({ base: 5, modifiers: [modifier('multiply', 0), modifier('max', 3)] })).toBe(3);
});
