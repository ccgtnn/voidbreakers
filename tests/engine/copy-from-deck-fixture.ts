import type { Side, Value } from '../../src/effects/index';
import { createCardInstance, createMatchState, dispatch } from '../../src/engine/index';
import type { MatchState, PlayerId } from '../../src/engine/index';
import { createRng } from '../../src/shared/index';
import { definition } from './catalog';

export function setup(count: Value = 2, side: Side = 'enemy', player: PlayerId = 0, seed = 42) {
  const power = definition('copy-power', { type: 'heroPower', cost: 0,
    abilities: [{ trigger: { on: 'spell' }, effects: [{ type: 'copyFromDeck', side, count }] }] });
  const catalog = new Map([power, definition('unit'), definition('other')].map(card => [card.id, card]));
  const state = createMatchState();
  state.turn = 3;
  state.activePlayer = player;
  state.rng = createRng(seed);
  state.players[player].manaCrystals = 10;
  state.players[player].heroPower = { cardId: power.id, usedThisTurn: false };
  const action = { type: 'heroPower', player } as const;
  return { state, catalog, action, run: () => dispatch(state, action, catalog) };
}

export function addCard(state: MatchState, player: PlayerId, zone: 'hand' | 'deck', cardId = 'unit') {
  const card = createCardInstance(state.nextInstanceId++, cardId);
  state.players[player][zone].push(card);
  return card;
}
