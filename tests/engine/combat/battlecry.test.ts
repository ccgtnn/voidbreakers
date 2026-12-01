import { expect, test } from 'vitest';
import { createCardInstance, createMatchState, dispatch } from '../../../src/engine/index';
import { definition } from '../catalog';

test('battlecry without valid targets skips chosen damage but still draws', () => {
  const card = definition('cryDraw', { abilities: [{ trigger: { on: 'battlecry' }, effects: [
    { type: 'damage', target: { type: 'chosen', filter: { kind: 'minion', side: 'enemy' } }, amount: 5 },
    { type: 'draw', count: 1 },
  ] }] });
  const catalog = new Map([[card.id, card]]);
  const state = createMatchState();
  state.turn = 1;
  state.players[0].manaCrystals = 10;
  state.players[0].hand.push(createCardInstance(1, card.id));
  state.players[0].deck.push(createCardInstance(2, card.id));
  const result = dispatch(state, { type: 'playCard', player: 0, instanceId: 1 }, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hand.map((c) => c.instanceId)).toEqual([2]);
  expect(result.events.map((e) => e.type)).toEqual(['cardPlayed', 'minionSummoned', 'cardDrawn']);
});
