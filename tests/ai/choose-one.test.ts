import { isDeepStrictEqual } from 'node:util';
import { expect, test, vi } from 'vitest';
import { chooseAction } from '../../src/ai/index';
import * as engine from '../../src/engine/index';
import { unit } from './fixture';
import { armor, branch, buff, burn, choice, chosen, fixture } from './choose-one-fixture';

function synergy() {
  const f = fixture(choice([branch([armor(100)]), branch([buff])]));
  const hitter = unit(f.state, 0, 4, 4);
  unit(f.state, 0, 0, 1);
  f.state.players[1].hero.damage = 24;
  return { ...f, target: { kind: 'minion', player: 0, instanceId: hitter.instanceId, zone: 'board' } as const };
}

test('branch and chosen hero target deliver immediate lethal', () => {
  const f = fixture(choice([branch([armor(10)]), branch([{ type: 'damage', target: chosen, amount: 3 }])]));
  f.state.players[1].hero.damage = 27;
  unit(f.state, 1, 1, 1);
  const state = f.open();
  const action = chooseAction(state, f.cards, 0);
  expect(action).toEqual({ type: 'choose', player: 0, index: 1, target: { kind: 'hero', player: 1 } });
  expect(engine.legalActions(state, f.cards, 0)).toContainEqual(action);
  expect(f.apply(state, action).winner).toBe(0);
});

test('choice values a branch and target together with the following attack', () => {
  const f = synergy(), state = f.open();
  expect(chooseAction(state, f.cards, 0, { depth: 1 })).toEqual({ type: 'choose', player: 0, index: 0 });
  const action = chooseAction(state, f.cards, 0, { depth: 2 });
  expect(action).toEqual({ type: 'choose', player: 0, index: 1, target: f.target });
  const next = f.apply(state, action);
  expect(f.apply(next, chooseAction(next, f.cards, 0)).winner).toBe(0);
});

test('normal turn search expands a played choice before the lethal attack', () => {
  const f = synergy();
  const first = chooseAction(f.state, f.cards, 0, { depth: 3 });
  expect(first).toMatchObject({ type: 'playCard' });
  const state = f.apply(f.state, first);
  expect(chooseAction(state, f.cards, 0)).toEqual({ type: 'choose', player: 0, index: 1, target: f.target });
});

test('nested choice continues through two choices and an attack', () => {
  const nested = choice([branch([armor(1)]), branch([buff])]);
  const f = fixture(choice([branch([armor(100)]), branch([nested])]));
  unit(f.state, 0, 4, 4); f.state.players[1].hero.damage = 24;
  let state = f.open();
  for (let i = 0; i < 2; i++) {
    const action = chooseAction(state, f.cards, 0, { depth: 3 - i });
    expect(action).toMatchObject({ type: 'choose', index: 1 });
    state = f.apply(state, action);
  }
  expect(state.pendingChoices).toHaveLength(0);
  expect(f.apply(state, chooseAction(state, f.cards, 0)).winner).toBe(0);
});

test('unavailable targeted branch retains its index and is never dispatched', () => {
  const f = fixture(choice([
    branch([{ type: 'damage', target: { type: 'chosen', filter: { kind: 'minion' } }, amount: 99 }]),
    branch([armor(1)]), branch([burn(3)]),
  ]));
  f.state.players[1].hero.damage = 27;
  const state = f.open(), legal = engine.legalActions(state, f.cards, 0);
  expect(legal).toEqual([1, 2].map(index => ({ type: 'choose', player: 0, index })));
  const spy = vi.spyOn(engine, 'dispatch');
  try {
    expect(chooseAction(state, f.cards, 0)).toEqual({ type: 'choose', player: 0, index: 2 });
    expect(spy.mock.calls.every(([, action]) => legal.some(candidate => isDeepStrictEqual(candidate, action)))).toBe(true);
  } finally { spy.mockRestore(); }
});

test('endTurn with an unfinished choice keeps searching until the engine completes it', () => {
  const f = fixture(choice([branch([armor(1)])]));
  f.state.players[0].hand = [];
  unit(f.state, 0, 1, 5);
  f.state.players[1].hero.damage = 27;
  engine.createEffectApi(f.state, f.cards, []).addTrigger({ kind: 'player', player: 0 }, {
    trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [choice([branch([armor(1)]), branch([burn(3)])])],
  }, true, { kind: 'hero', player: 0 });
  const first = chooseAction(f.state, f.cards, 0, { depth: 2 });
  expect(first).toEqual({ type: 'endTurn', player: 0 });
  const state = f.apply(f.state, first);
  expect(state.pendingChoices[0]?.kind).toBe('chooseOne');
  expect(f.apply(state, chooseAction(state, f.cards, 0)).winner).toBe(0);
});

test.each([1, 2, 4])('budget %i caps dispatch and returns an evaluated legal prefix', budget => {
  const f = synergy(), state = f.open(), legal = engine.legalActions(state, f.cards, 0);
  const spy = vi.spyOn(engine, 'dispatch');
  try {
    const first = chooseAction(state, f.cards, 0, { budget });
    expect(legal).toContainEqual(first);
    expect(spy).toHaveBeenCalledTimes(budget);
    expect(spy.mock.calls.some(([, action]) => isDeepStrictEqual(action, first))).toBe(true);
  } finally { spy.mockRestore(); }
});

test('depth and width bound nested choice expansion', () => {
  const f = fixture(choice([branch([choice([branch([armor(1)]), branch([armor(2)])])]), branch([armor(10)])]));
  const state = f.open(), spy = vi.spyOn(engine, 'dispatch');
  try {
    chooseAction(state, f.cards, 0, { depth: 1, width: 1 });
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockClear();
    chooseAction(state, f.cards, 0, { depth: 2, width: 1 });
    expect(spy).toHaveBeenCalledTimes(3); // Only the higher-scoring armor branch expands (endTurn).
    spy.mockClear();
    chooseAction(state, f.cards, 0, { depth: 2, width: 2 });
    expect(spy).toHaveBeenCalledTimes(5); // Both nested options and endTurn.
  } finally { spy.mockRestore(); }
});

test('seeded nested search preserves input, parents and sibling continuation results', () => {
  const f = fixture(choice([branch([choice([branch([armor(3)]), branch([armor(4)])])]), branch([armor(1)])]));
  const state = f.open(), before = structuredClone(state), dispatch = engine.dispatch;
  const transitions: { parent: engine.MatchState; input: engine.MatchState;
    child: engine.MatchState; output: engine.MatchState }[] = [];
  const spy = vi.spyOn(engine, 'dispatch').mockImplementation((parent, action, cards) => {
    const input = structuredClone(parent), result = dispatch(parent, action, cards);
    transitions.push({ parent, input, child: result.state, output: structuredClone(result.state) });
    return result;
  });
  try {
    const first = chooseAction(state, f.cards, 0, { seed: 17, depth: 3, width: 2, budget: 20 });
    expect(chooseAction(structuredClone(state), f.cards, 0, { seed: 17, depth: 3, width: 2, budget: 20 })).toEqual(first);
    expect(state).toEqual(before);
    expect(transitions.some(t => t.input.pendingChoices[0]?.kind === 'chooseOne'
      && !isDeepStrictEqual(t.input, state))).toBe(true);
    for (const { parent, input, child, output } of transitions) {
      expect(parent).toEqual(input); expect(child).toEqual(output);
      expect(child).not.toBe(parent); expect(child.pendingChoices).not.toBe(parent.pendingChoices);
    }
  } finally { spy.mockRestore(); }
});
