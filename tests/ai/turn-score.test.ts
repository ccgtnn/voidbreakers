import { expect, test, vi } from 'vitest';
import { chooseAction } from '../../src/ai/index';
import { evaluate } from '../../src/ai/evaluate';
import * as engine from '../../src/engine/index';
import { apply, catalog, ready } from './fixture';
import { armor, branch, choice, fixture } from './choose-one-fixture';

const end = { type: 'endTurn', player: 0 } as const;
function combat() {
  const state = ready();
  const plain = [...catalog.values()].find(card => card.type === 'minion'
    && !card.keywords?.length && !card.abilities?.length && !card.auras?.length)!;
  for (const player of [0, 1] as const) {
    const minion = engine.createMinion(state.nextInstanceId++, plain, player, state.turn - 1);
    minion.stats.attack = engine.createStat(player === 0 ? 4 : 1);
    minion.stats.health = engine.createStat(player === 0 ? 4 : 6);
    minion.keywords = player === 0 ? [] : ['taunt'];
    state.players[player].board.push(minion);
  }
  return state;
}

test('4/4 skips the losing attack into 1/6 taunt on a common completed-turn horizon', () => {
  const state = combat(), attack = engine.legalActions(state, catalog, 0).find(a => a.type === 'attack')!;
  const before = evaluate(state, catalog, 0);
  const hit = apply(state, attack), stopped = apply(state, end), hitStopped = apply(hit, end);
  expect(evaluate(hit, catalog, 0) - before).toBeCloseTo(-0.2);
  expect(evaluate(stopped, catalog, 0) - before).toBeCloseTo(-1);
  expect(evaluate(hitStopped, catalog, 0) - before).toBeCloseTo(-1.2);
  expect(chooseAction(state, catalog, 0)).toEqual(end);
});

test.each([0, 1, 3])('endTurn includes the actual %i drawsPerTurn', count => {
  const state = combat();
  state.players[1].stats.drawsPerTurn = engine.createStat(count);
  const stopped = apply(state, end);
  expect(stopped.players[1].hand).toHaveLength(count);
  expect(evaluate(stopped, catalog, 0) - evaluate(state, catalog, 0)).toBeCloseTo(-count);
  expect(chooseAction(state, catalog, 0, { depth: 2 })).toEqual(end);
});

test('a full hand burns draws instead of paying an invented hand-card penalty', () => {
  const state = combat(), owner = state.players[1];
  owner.stats.handLimit = engine.createStat(2);
  owner.stats.drawsPerTurn = engine.createStat(3);
  owner.hand = owner.deck.splice(0, 2);
  const stopped = apply(state, end);
  expect(stopped.players[1].hand).toHaveLength(2);
  expect(stopped.players[1].graveyard).toHaveLength(owner.graveyard.length + 3);
  expect(evaluate(stopped, catalog, 0)).toBe(evaluate(state, catalog, 0));
  expect(chooseAction(state, catalog, 0)).toEqual(end);
});

test('empty-deck multiple draws include escalating fatigue and a resulting victory', () => {
  const state = combat(), owner = state.players[1];
  owner.deck = []; owner.fatigue = 2;
  owner.stats.drawsPerTurn = engine.createStat(2);
  const stopped = apply(state, end);
  expect(stopped.players[1].fatigue).toBe(4);
  expect(engine.getHeroHealth(stopped.players[1].hero)).toBe(23);
  expect(chooseAction(state, catalog, 0)).toEqual(end);
  owner.hero.damage = 27;
  expect(apply(state, end).winner).toBe(0);
  expect(chooseAction(state, catalog, 0)).toEqual(end);
});

test('unusable thisTurn attack is not retained as a valuable played-card prefix', () => {
  const f = fixture({ type: 'modifyStat', target: 'friendlyHero', stat: 'attack', op: 'add',
    value: 8, duration: 'thisTurn' });
  f.state.players[0].hero.attacksThisTurn = 1;
  const play = engine.legalActions(f.state, f.cards, 0).find(a => a.type === 'playCard')!;
  const played = f.apply(f.state, play), stopped = f.apply(played, end);
  expect(engine.getStat(played.players[0].hero.stats.attack)).toBe(8);
  expect(engine.getStat(stopped.players[0].hero.stats.attack)).toBe(0);
  expect(evaluate(played, f.cards, 0)).toBeGreaterThan(evaluate(f.apply(f.state, end), f.cards, 0));
  expect(evaluate(stopped, f.cards, 0)).toBeLessThan(evaluate(f.apply(f.state, end), f.cards, 0));
  expect(chooseAction(f.state, f.cards, 0, { depth: 3 })).toEqual(end);
});

test('temporary attack can still be spent on damage before expiring', () => {
  const f = fixture({ type: 'modifyStat', target: 'friendlyHero', stat: 'attack', op: 'add',
    value: 8, duration: 'thisTurn' });
  const action = chooseAction(f.state, f.cards, 0, { depth: 3 });
  expect(action.type).toBe('playCard');
  const played = f.apply(f.state, action);
  const attack = chooseAction(played, f.cards, 0, { depth: 2 });
  expect(attack.type).toBe('attack');
  expect(engine.getHeroHealth(f.apply(f.apply(played, attack), end).players[1].hero)).toBe(22);
});

test.each([{ budget: 2 }, { depth: 1 }, { depth: 2 }])(
  'normal and early return choose the available completed horizon at %j', options => {
    expect(chooseAction(combat(), catalog, 0, options)).toEqual(end);
  },
);

test('without a completed horizon a bounded search retains a legal prefix', () => {
  const state = combat(), before = structuredClone(state), spy = vi.spyOn(engine, 'dispatch');
  try {
    const action = chooseAction(state, catalog, 0, { budget: 1, seed: 17 });
    expect(action.type).toBe('attack');
    expect(engine.legalActions(state, catalog, 0)).toContainEqual(action);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(state).toEqual(before);
    spy.mockClear();
    expect(chooseAction(state, catalog, 0, { budget: 1, seed: 17 })).toEqual(action);
    expect(spy).toHaveBeenCalledTimes(1);
  } finally { spy.mockRestore(); }
});

test('endTurn choices must finish their continuation before becoming a completed horizon', () => {
  const f = fixture(choice([branch([armor(1)])]));
  f.state.players[0].hand = [];
  engine.createEffectApi(f.state, f.cards, []).addTrigger({ kind: 'player', player: 0 }, {
    trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [choice([branch([armor(1)]), branch([armor(5)])])],
  }, true, { kind: 'hero', player: 0 });
  const state = f.apply(f.state, end);
  expect(state.turnContinuation).toBeDefined();
  const action = chooseAction(state, f.cards, 0, { depth: 2 });
  expect(action).toEqual({ type: 'choose', player: 0, index: 1 });
  const stopped = f.apply(state, action);
  expect(stopped.activePlayer).toBe(1);
  expect(stopped.turnContinuation).toBeUndefined();
  expect(stopped.players[0].hero.armor).toBe(5);
});
