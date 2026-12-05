import { expect, test, vi } from 'vitest';
import { chooseAction } from '../../src/ai/index';
import * as engine from '../../src/engine/index';
import type { Ability, CardDef } from '../../src/effects/index';
import { catalog, ready, unit } from './fixture';

const trap = (amount: number): Ability => ({
  trigger: { on: 'beforeAttack', who: 'enemy', targetKind: 'hero' },
  effects: [{ type: 'damage', target: 'enemyHero', amount }],
});
function fixture(player: engine.PlayerId = 0) {
  const state = ready(), cards = new Map(catalog);
  const opponent: engine.PlayerId = player === 0 ? 1 : 0;
  const secret = (id: string, ability: Ability) => {
    const def: CardDef = { id, name: id, type: 'spell', cost: 0, class: 'neutral',
      rarity: 'common', keywords: [], tags: [], auras: [], abilities: [], secret: ability };
    cards.set(id, def);
  };
  secret('dangerous', trap(30)); secret('harmless', trap(0));
  secret('own', { trigger: { on: 'turnStart', who: 'enemy' },
    effects: [{ type: 'gainArmor', amount: 7 }] });
  state.activePlayer = player;
  unit(state, player, 3, 3);
  state.players[opponent].hero.damage = 27;
  state.players[opponent].secrets = [engine.createCardInstance(state.nextInstanceId++, 'dangerous')];
  return { state, cards, opponent };
}

test.each([0, 1] as const)('player %i: hidden identity, effects and stats cannot alter search', player => {
  const { state, cards, opponent } = fixture(player), other = structuredClone(state);
  const hidden = other.players[opponent].secrets![0]!;
  hidden.cardId = 'harmless';
  hidden.stats.cost = engine.createStat(99);
  hidden.stats.attack = engine.createStat(100);
  hidden.destroyed = true;
  hidden.triggers = [{ ability: trap(15), once: false,
    source: { kind: 'hero', player: opponent }, sourceType: 'spell' }];
  const dispatch = engine.dispatch, traces: unknown[][] = [];
  const spy = vi.spyOn(engine, 'dispatch');
  try {
    let selected: engine.Action | undefined;
    for (const input of [state, other]) {
      const before = structuredClone(input), trace: unknown[] = [];
      spy.mockImplementation((parent, action, modelCatalog) => {
        const result = dispatch(parent, action, modelCatalog);
        trace.push({ parent: structuredClone(parent), action, result });
        return result;
      });
      const action = chooseAction(input, cards, player, { seed: 17, depth: 3, budget: 20 });
      expect(engine.legalActions(input, cards, player)).toContainEqual(action);
      expect(dispatch(input, action, cards).error).toBeUndefined();
      expect(action).toMatchObject({ type: 'attack', defender: { kind: 'hero', player: opponent } });
      if (selected) expect(action).toEqual(selected);
      selected = action;
      expect(input).toEqual(before);
      expect(trace.length).toBeGreaterThan(0);
      expect(trace.length).toBeLessThanOrEqual(20);
      traces.push(trace);
    }
    expect(traces[1]).toEqual(traces[0]);
  } finally { spy.mockRestore(); }
});

test.each([0, 1] as const)('player %i: public count and own secret survive every root', player => {
  const { state, cards, opponent } = fixture(player);
  state.players[opponent].hero.damage = 0;
  const own = engine.createCardInstance(state.nextInstanceId++, 'own');
  own.stats.cost = engine.createStat(2);
  state.players[player].secrets = [own];
  state.players[opponent].secrets!.push(engine.createCardInstance(state.nextInstanceId++, 'harmless'));
  const before = structuredClone(state), dispatch = engine.dispatch;
  let ended = false;
  const spy = vi.spyOn(engine, 'dispatch').mockImplementation((parent, action, modelCatalog) => {
    expect(parent.players[player].secrets).toEqual([own]);
    expect(parent.players[player].secrets![0]).not.toBe(own);
    const unknown = parent.players[opponent].secrets!;
    expect(unknown).toHaveLength(2);
    expect(unknown.map(c => c.instanceId)).toEqual(state.players[opponent].secrets!.map(c => c.instanceId));
    for (const card of unknown) {
      expect(card.stats).toEqual({});
      expect(card.triggers).toBeUndefined();
      expect(modelCatalog.get(card.cardId)).toBeUndefined();
    }
    const result = dispatch(parent, action, modelCatalog);
    if (action.type === 'endTurn') {
      ended = true;
      expect(result.state.players[player].secrets).toEqual([]);
      expect(result.state.players[player].hero.armor).toBe(7);
      expect(result.state.players[player].graveyard).toContainEqual(own);
      expect(result.state.players[opponent].secrets).toHaveLength(2);
    }
    return result;
  });
  try {
    chooseAction(state, cards, player, { seed: 17, depth: 1 });
    expect(ended).toBe(true);
    expect(state).toEqual(before);
  } finally { spy.mockRestore(); }
});

test('absent and empty secret zones preserve the same action and RNG', () => {
  const state = ready(); unit(state, 0, 3, 3);
  const empty = structuredClone(state);
  for (const owner of empty.players) owner.secrets = [];
  const spy = vi.spyOn(engine, 'dispatch');
  try {
    const first = chooseAction(state, catalog, 0, { seed: 17, depth: 1 });
    const rng = structuredClone(spy.mock.calls[0]![0].rng);
    spy.mockClear();
    expect(chooseAction(empty, catalog, 0, { seed: 17, depth: 1 })).toEqual(first);
    expect(spy.mock.calls[0]![0].rng).toEqual(rng);
    expect(state.players[1].secrets).toBeUndefined();
  } finally { spy.mockRestore(); }
});
