import { expect, test, vi } from 'vitest';
import { chooseAction } from '../../src/ai/index';
import * as engine from '../../src/engine/index';
import type { Effect } from '../../src/effects/index';
import { catalog, ready } from './fixture';

function fixture(player: engine.PlayerId = 0) {
  const state = ready(), cards = new Map(catalog);
  const spell = (id: string, effects: Effect[]) => cards.set(id, {
    id, name: id, type: 'spell', cost: 0, class: 'neutral', rarity: 'common',
    keywords: [], auras: [], tags: [], abilities: [{ trigger: { on: 'spell' }, effects }],
  });
  spell('test-draw', [{ type: 'draw', count: 1 }]);
  spell('test-armor', [{ type: 'gainArmor', amount: 3 }]);
  spell('test-lethal', [{ type: 'damage', target: 'enemyHero', amount: 30 }]);
  cards.set('test-expensive', { id: 'test-expensive', name: 'Expensive', type: 'minion', cost: 10,
    class: 'neutral', rarity: 'common', attack: 1, health: 1, keywords: [], auras: [], tags: [], abilities: [] });
  const instance = (id: string) => engine.createCardInstance(state.nextInstanceId++, id);
  state.activePlayer = player;
  state.players[player].hand = [instance('test-draw'), instance('test-armor')];
  state.players[player].deck = [instance('test-lethal'), instance('test-expensive')];
  return { state, cards };
}

test.each([0, 1] as const)('player %i: hidden draw order cannot choose between draw and armor', player => {
  const { state, cards } = fixture(player), reversed = structuredClone(state);
  reversed.players[player].deck.reverse();
  const options = { seed: 17, depth: 2 };
  const first = chooseAction(state, cards, player, options);
  const second = chooseAction(reversed, cards, player, options);
  expect(engine.legalActions(state, cards, player)).toContainEqual(first);
  expect(second).toEqual(first);
});

test.each([0, 1] as const)('player %i: both decks and RNG normalize without losing instance data', player => {
  const { state, cards } = fixture(player);
  // Same cardId, distinct identities and per-instance stats must survive normalization.
  for (const owner of state.players) {
    const duplicate = engine.createCardInstance(state.nextInstanceId++, 'test-expensive');
    duplicate.stats.cost = engine.createStat(7);
    owner.deck.push(duplicate);
  }
  const before = structuredClone(state), spy = vi.spyOn(engine, 'dispatch');
  try {
    let root: engine.MatchState | undefined;
    let action: engine.Action | undefined;
    for (const changed of [[], [0], [1], [0, 1]] as const) {
      const input = structuredClone(state);
      for (const owner of changed) input.players[owner].deck.reverse();
      const snapshot = structuredClone(input);
      spy.mockClear();
      const selected = chooseAction(input, cards, player, { seed: 17, depth: 2, budget: 12 });
      const copy = spy.mock.calls[0]![0];
      expect(spy.mock.calls.length).toBeLessThanOrEqual(12);
      if (root) { expect(copy).toEqual(root); expect(selected).toEqual(action); }
      else { root = copy; action = selected; }
      for (const owner of [0, 1] as const) {
        expect(copy.players[owner].deck).toHaveLength(input.players[owner].deck.length);
        for (const card of input.players[owner].deck) {
          const simulated = copy.players[owner].deck.find(c => c.instanceId === card.instanceId)!;
          expect(simulated).toEqual(card);
          expect(simulated).not.toBe(card);
          expect(simulated.stats).not.toBe(card.stats);
        }
      }
      expect(input).toEqual(snapshot);
    }
    expect(state).toEqual(before);
  } finally { spy.mockRestore(); }
});

test('different seeds still vary simulated draws and every root uses one shared model', () => {
  const { state, cards } = fixture(), spy = vi.spyOn(engine, 'dispatch');
  try {
    const orders = new Set<string>();
    for (const seed of [1, 7, 17]) {
      spy.mockClear();
      chooseAction(state, cards, 0, { seed, depth: 1 });
      const roots = spy.mock.calls.map(([copy]) => copy);
      expect(roots.length).toBeGreaterThan(1);
      for (const copy of roots) expect(copy).toBe(roots[0]);
      orders.add(roots[0]!.players[0].deck.map(card => card.instanceId).join(','));
    }
    expect(orders.size).toBeGreaterThan(1);
  } finally { spy.mockRestore(); }
});
