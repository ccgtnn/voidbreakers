import { expect, test } from 'vitest';
import { getStat } from '../../src/engine/index';
import type { Modifier, Stat } from '../../src/engine/index';

function modifier(op: Modifier['op'], value: number): Modifier {
  return { id: `${op}-${value}`, source: { kind: 'player', player: 0 }, op, value, duration: 'permanent' };
}

test('only modifiers after the last set apply in multiply → add → max floor → min cap order', () => {
  const stat: Stat = { base: 99, modifiers: [
    modifier('min', 0), modifier('set', 10), modifier('add', -99), modifier('set', 8),
    modifier('min', 9.8), modifier('add', -2), modifier('max', 7), modifier('multiply', 1.5),
  ] };
  expect(getStat(stat)).toBe(9);
  expect(getStat({ base: 0, modifiers: [modifier('add', 2), modifier('multiply', 3), modifier('set', 4)] })).toBe(4);
  expect(getStat({ base: 5.9, modifiers: [] })).toBe(5);
  expect(getStat({ base: 0, modifiers: [modifier('set', -3), modifier('multiply', 2)] })).toBe(0);
});

test('without set, multipliers and additions compose and max respects the base', () => {
  expect(getStat({ base: 1, modifiers: [modifier('multiply', 2), modifier('multiply', 3),
    modifier('add', 2), modifier('add', 3)] })).toBe(11);
  expect(getStat({ base: 4, modifiers: [modifier('max', 7), modifier('max', 8), modifier('min', 10), modifier('min', 9)] })).toBe(4);
  expect(getStat({ base: 4, modifiers: [modifier('add', 4), modifier('min', 6)] })).toBe(6);
});

test('max uses the post-set baseline, before multiply and add', () => {
  expect(getStat({ base: 1, modifiers: [modifier('set', 6), modifier('multiply', 2),
    modifier('add', -10), modifier('max', 8)] })).toBe(6);
  expect(getStat({ base: 5, modifiers: [modifier('multiply', 0), modifier('max', 3)] })).toBe(3);
});

test('aura sets apply regardless of position and preserve ordinary modifiers after the last ordinary set', () => {
  const aura: Modifier = { ...modifier('set', 2), aura: true };
  const set = modifier('set', 1);
  const add = modifier('add', 3);
  expect(getStat({ base: 5, modifiers: [aura, set, add] })).toBe(5);
  expect(getStat({ base: 5, modifiers: [set, add, aura] })).toBe(5);
});
