import { BALANCE, createRng, nextRandom, shuffle } from '../shared/index';
import type { MatchState, PlayerId } from './state';
import type { MatchEvent } from './events';
import { drawCards } from './draw';
import { beginTurn } from './turn';
import { createCardInstance } from './entities/create';

export interface StartMatchAction {
  type: 'startMatch';
  seed: number;
  decks: [string[], string[]];
}

export function startMatch(state: MatchState, action: StartMatchAction, events: MatchEvent[], settle: () => void = () => {}): void {
  state.rng = createRng(action.seed);
  for (const player of [0, 1] as const) {
    const cards = action.decks[player].map((cardId) => createCardInstance(state.nextInstanceId++, cardId));
    state.players[player].deck = shuffle(cards, state.rng);
  }
  const first: PlayerId = nextRandom(state.rng) < 0.5 ? 0 : 1;
  const second: PlayerId = first === 0 ? 1 : 0;
  state.activePlayer = first;
  events.push({ type: 'matchStarted', firstPlayer: first });
  drawCards(state, first, BALANCE.openingHand.first, events);
  drawCards(state, second, BALANCE.openingHand.second, events);
  if (state.winner !== null) return;
  if (BALANCE.openingHand.secondReceivesCoin) {
    const card = createCardInstance(state.nextInstanceId++, 'coin');
    state.players[second].hand.push(card);
    events.push({ type: 'cardDrawn', player: second, card: structuredClone(card) });
  }
  settle();
  if (state.winner === null) beginTurn(state, events, settle);
}
