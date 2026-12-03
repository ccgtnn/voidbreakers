import { expect, test } from 'vitest';
import { createEffectApi, createMatchState, dispatch, legalActions, type MatchEvent } from '../../src/engine/index';
import { createRng, nextRandom } from '../../src/shared/index';
import { definition } from './catalog';

const spell = definition('discard-spell', { type: 'spell', cost: 0,
  abilities: [{ trigger: { on: 'spell' }, effects: [{ type: 'discard', count: 2, random: true }] }] });
const minion = definition('discard-minion', { cost: 0,
  abilities: [{ trigger: { on: 'battlecry' }, effects: [{ type: 'discard', count: 2, random: true }] }] });
const cards = new Map([spell, minion, definition('same-card')].map(card => [card.id, card]));

test.each([spell, minion])('$type discards from the owner after leaving the hand', (source) => {
  const state = createMatchState();
  state.activePlayer = 1;
  state.turn = 2;
  const api = createEffectApi(state, cards, []);
  api.createCard(0, 'same-card', 'hand');
  api.createCard(1, 'same-card', 'hand');
  api.createCard(1, source.id, 'hand');
  const [discarded, played] = state.players[1].hand;
  const action = legalActions(state, cards, 1).find(candidate =>
    candidate.type === 'playCard' && candidate.instanceId === played!.instanceId);
  expect(action).toBeDefined();
  const result = dispatch(state, action!, cards);
  expect(result.error).toBeUndefined();
  expect(result.events.filter(e => e.type === 'cardDiscarded')).toEqual([
    { type: 'cardDiscarded', player: 1, card: discarded },
  ]);
  expect(result.state.players[1].graveyard).toContainEqual(discarded);
  expect(result.state.players[1].hand).toEqual([]);
  expect(result.state.players[0].hand).toEqual(state.players[0].hand);
  expect(state.players[1].hand).toEqual([discarded, played]);
});

test('discard conserves instances, is seeded and takes at most the hand size', () => {
  const firstDiscards = new Set<number>();
  for (let seed = 0; seed < 12; seed++) {
    for (let size = 0; size <= 10; size++) {
      const count = seed % 5 === 0 ? 20 : seed % 5;
      const state = createMatchState();
      state.rng = createRng(seed);
      const api = createEffectApi(state, cards, []);
      for (let i = 0; i < size; i++) api.createCard(0, 'same-card', 'hand');
      const expectedRng = structuredClone(state.rng);
      const replay = structuredClone(state);
      const events: MatchEvent[] = [];
      const replayEvents: MatchEvent[] = [];
      createEffectApi(state, cards, events).discardRandom(0, count);
      createEffectApi(replay, cards, replayEvents).discardRandom(0, count);
      const { hand, graveyard } = state.players[0];
      expect(hand.length + graveyard.length).toBe(size);
      expect(new Set([...hand, ...graveyard].map(card => card.instanceId)).size).toBe(size);
      expect(graveyard).toHaveLength(Math.min(size, count));
      expect(events).toEqual(graveyard.map(card => ({ type: 'cardDiscarded', player: 0, card })));
      for (const card of graveyard) {
        nextRandom(expectedRng);
        expect(events.find(event => event.type === 'cardDiscarded' && event.card === card)).toBeUndefined();
      }
      expect(state.rng).toEqual(expectedRng);
      expect(state).toEqual(replay);
      expect(events).toEqual(replayEvents);
      if (size === 10 && graveyard[0]) firstDiscards.add(graveyard[0].instanceId);
    }
  }
  expect(firstDiscards.size).toBeGreaterThan(1);
});
