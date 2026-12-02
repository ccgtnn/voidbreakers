import { expect, test, vi } from 'vitest';
import { chooseAction, DEFAULT_WEIGHTS } from '../../src/ai/index';
import { evaluate } from '../../src/ai/evaluate';
import * as engine from '../../src/engine/index';
import { apply, catalog, hand, ready, unit } from './fixture';

function give(state: engine.MatchState, cardId: string, mana: number) {
  state.players[0].manaCrystals = mana;
  const card = engine.createCardInstance(state.nextInstanceId++, cardId);
  state.players[0].hand.push(card);
  return card.instanceId;
}
function health(state: engine.MatchState, player: engine.PlayerId, value: number) {
  state.players[player].hero.damage = engine.getStat(state.players[player].hero.maxHealth) - value;
}

test.each(['spell', 'attack'])('two-action lethal: remove taunt by %s, then hit hero', (removal) => {
  // Minimum budgets from exhaustive checks of 1..6: spell 6, attack 2.
  const budget = removal === 'spell' ? 6 : 2;
  const state = ready(); health(state, 1, 10);
  const hitter = unit(state, 0, 10, 4);
  const guard = unit(state, 1, 1, 2, true);
  if (removal === 'spell') give(state, 'mage-06', 2);
  else unit(state, 0, 2, 3);
  const action = chooseAction(state, catalog, 0, { budget });
  expect(action).toMatchObject(removal === 'spell'
    ? { type: 'playCard' } : { type: 'attack', defender: { instanceId: guard.instanceId } });
  let after = apply(state, action);
  expect(after.winner).toBeNull();
  expect(after.players[1].board).toHaveLength(0);
  const finish = chooseAction(after, catalog, 0, { budget });
  expect(finish).toMatchObject({ type: 'attack', attacker: { instanceId: hitter.instanceId },
    defender: { kind: 'hero', player: 1 } });
  after = apply(after, finish);
  expect(after.winner).toBe(0);
});

test('play the catalog +2 attack battlecry before the lethal attack', () => {
  // Minimum budget 2, verified against every smaller positive budget.
  const state = ready(); health(state, 1, 6);
  const hitter = unit(state, 0, 4, 4);
  const buff = give(state, 'neutral-01', 1);
  const first = chooseAction(state, catalog, 0, { budget: 2 });
  expect(first).toMatchObject({ type: 'playCard', instanceId: buff });
  const after = apply(state, first);
  expect(engine.getStat(after.players[0].board.find(m => m.instanceId === hitter.instanceId)!.stats.attack)).toBe(6);
  expect(apply(after, chooseAction(after, catalog, 0, { budget: 2 })).winner).toBe(0);
});

test('threat weights make removal beat nonlethal burn with material weights disabled', () => {
  // Minimum budget 4, verified against every smaller positive budget.
  const state = ready(); health(state, 0, 7);
  const danger = unit(state, 1, 7, 6);
  give(state, 'mage-13', 4);
  const weights = { minionAttack: 0, minionHealth: 0, minionAlive: 0, lethalThreat: 30 };
  const first = chooseAction(state, catalog, 0, { weights, budget: 4 });
  const after = apply(state, first);
  expect(first.type).toBe('playCard');
  expect(after.players[1].board.some(m => m.instanceId === danger.instanceId)).toBe(false);
  expect(engine.getHeroHealth(after.players[1].hero)).toBe(30);
  const face = chooseAction(state, catalog, 0, { weights: { ...weights, lethalThreat: 0 }, budget: 4 });
  expect(engine.getHeroHealth(apply(state, face).players[1].hero)).toBe(24);
});

test.each([[1, 6, 'endTurn'], [3, 3, 'attack']])('4/4 against %i/%i taunt chooses %s', (attack, hp, type) => {
  // Minimum budgets: endTurn needs both root candidates; profitable attack needs one.
  const budget = type === 'endTurn' ? 2 : 1;
  const state = ready(); unit(state, 0, 4, 4); unit(state, 1, Number(attack), Number(hp), true);
  expect(chooseAction(state, catalog, 0, { budget }).type).toBe(type);
});

test('threat is symmetric, increases near lethal, includes armor and excludes frozen units', () => {
  const state = ready(), minion = unit(state, 0, 4, 4);
  const weights = { ...DEFAULT_WEIGHTS, heroHealth: 0 };
  const far = evaluate(state, catalog, 0, weights);
  health(state, 1, 5);
  const near = evaluate(state, catalog, 0, weights);
  expect(near).toBeGreaterThan(far);
  state.players[1].hero.armor = 25;
  expect(evaluate(state, catalog, 0, weights)).toBe(far);
  expect(evaluate(state, catalog, 1, weights)).toBe(-far);
  const api = engine.createEffectApi(state, catalog, []);
  api.addStatus({ kind: 'minion', player: 0, instanceId: minion.instanceId },
    'frozen', 'permanent', { kind: 'hero', player: 1 });
  expect(evaluate(state, catalog, 0, weights)).toBeLessThan(far);
});

test('midgame chooseAction: time, dispatch budget, determinism and immutable input', () => {
  const state = ready();
  state.players[0].manaCrystals = 6;
  hand(state, 0, [1, 2, 3, 4]);
  for (const player of [0, 1] as const) {
    unit(state, player, 3, 4); unit(state, player, 2, 3); unit(state, player, 4, 5);
  }
  const before = structuredClone(state), spy = vi.spyOn(engine, 'dispatch');
  try {
    const started = performance.now();
    const first = chooseAction(state, catalog, 0, { seed: 17 });
    const elapsed = performance.now() - started;
    console.info(`Midgame chooseAction: ${elapsed.toFixed(1)} ms; dispatch=${spy.mock.calls.length}`);
    expect(spy.mock.calls.length).toBeLessThanOrEqual(2000);
    expect(state).toEqual(before);
    expect(chooseAction(structuredClone(state), catalog, 0, { seed: 17 })).toEqual(first);
  } finally { spy.mockRestore(); }
});


test('normal turn planning stops at the configured dispatch budget', () => {
  const state = ready();
  state.players[0].manaCrystals = 10;
  for (let i = 0; i < 4; i++) unit(state, 0, 0, 10);
  for (let i = 0; i < 7; i++) unit(state, 1, 0, 10);
  for (let i = 0; i < 10; i++) give(state, 'neutral-01', 10);
  const legal = engine.legalActions(state, catalog, 0);
  const spy = vi.spyOn(engine, 'dispatch');
  try {
    expect(legal).toContainEqual(chooseAction(state, catalog, 0, { budget: 20 }));
    expect(spy).toHaveBeenCalledTimes(20);
  } finally { spy.mockRestore(); }
});

test('equal scores retain attacks before card plays and the first legal attack', () => {
  // Two candidates are needed to exercise equal-score tie breaking.
  const state = ready(); unit(state, 0, 3, 4); unit(state, 0, 3, 4);
  give(state, 'neutral-01', 1);
  const weights = Object.fromEntries(Object.keys(DEFAULT_WEIGHTS).map(key => [key, 0]));
  const first = engine.legalActions(state, catalog, 0).find(action => action.type === 'attack');
  expect(chooseAction(state, catalog, 0, { weights, budget: 2 })).toEqual(first);
});
