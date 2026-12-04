import { expect, test, vi } from 'vitest';
import { chooseAction } from '../../src/ai/index';
import * as engine from '../../src/engine/index';
import type { Effect } from '../../src/effects/index';
import { armor, branch, burn, choice, fixture } from './choose-one-fixture';

const hurt = (amount: number): Effect => ({ type: 'damage', target: 'friendlyHero', amount });
const choose = (index: number) => ({ type: 'choose', player: 0, index } as const);

function temporaryArmor() {
  return fixture(choice([
    branch([armor(5)]),
    branch([armor(10), choice([branch([hurt(8)]), branch([hurt(9)])])]),
  ]));
}

test('resolved armor beats a larger temporary score before nested self-damage', () => {
  const f = temporaryArmor(), state = f.open();
  const pending = f.apply(state, choose(1));
  expect(pending.players[0].hero.armor).toBe(10);
  expect(pending.pendingChoices).toHaveLength(1);
  expect(f.apply(pending, choose(0)).players[0].hero.armor).toBe(2);
  expect(f.apply(pending, choose(1)).players[0].hero.armor).toBe(1);
  const action = chooseAction(state, f.cards, 0, { budget: 100, depth: 4, width: 4 });
  expect(action).toEqual(choose(0));
  expect(f.apply(state, action).players[0].hero.armor).toBe(5);
});

test.each([{ depth: 1 }, { budget: 2 }, { budget: 3 }])(
  'resolved result also wins when search stops at %j', options => {
    const f = temporaryArmor();
    expect(chooseAction(f.open(), f.cards, 0, options)).toEqual(choose(0));
  },
);

test('continuation penalty after a nested choice is included in the resolved score', () => {
  const f = fixture(choice([
    branch([armor(5)]),
    branch([armor(10), choice([branch([armor(1)]), branch([armor(2)])]), hurt(9)]),
  ]));
  const state = f.open(), pending = f.apply(state, choose(1));
  expect(f.apply(pending, choose(1)).players[0].hero.armor).toBe(3);
  expect(chooseAction(state, f.cards, 0, { depth: 3, width: 4 })).toEqual(choose(0));
});

test.each([{ depth: 1 }, { budget: 2 }])(
  'unresolved states supply the best evaluated fallback at %j', options => {
    const nested = choice([branch([hurt(1)])]);
    const f = fixture(choice([branch([armor(1), nested]), branch([armor(4), nested])]));
    const state = f.open(), before = structuredClone(state);
    const spy = vi.spyOn(engine, 'dispatch');
    try {
      const action = chooseAction(state, f.cards, 0, { ...options, seed: 17 });
      expect(action).toEqual(choose(1));
      expect(spy).toHaveBeenCalledTimes(2);
      expect(engine.legalActions(state, f.cards, 0)).toContainEqual(action);
      expect(state).toEqual(before);
    } finally { spy.mockRestore(); }
  },
);

test('budget exhausted before any resolution returns the evaluated first branch', () => {
  const f = fixture(choice([
    branch([armor(1), choice([branch([armor(1)])])]), branch([armor(9)]),
  ]));
  expect(chooseAction(f.open(), f.cards, 0, { budget: 1 })).toEqual(choose(0));
});

test('equal resolved scores retain the first candidate even after an optimistic prefix', () => {
  const f = fixture(choice([
    branch([armor(5)]), branch([armor(10), choice([branch([hurt(5)])])]), branch([armor(5)]),
  ]));
  expect(chooseAction(f.open(), f.cards, 0, { depth: 3, width: 4 })).toEqual(choose(0));
});

test('a nested lethal outcome still wins over resolved armor', () => {
  const f = fixture(choice([
    branch([armor(100)]), branch([choice([branch([burn(30)]), branch([armor(1)])])]),
  ]));
  const state = f.open();
  const action = chooseAction(state, f.cards, 0, { depth: 2, width: 4 });
  expect(action).toEqual(choose(1));
  expect(f.apply(f.apply(state, action), choose(0)).winner).toBe(0);
});
