import { shuffle } from '../../shared/index';
import type { MatchState, PlayerId } from '../state';
import type { MatchEvent } from '../events';
import { drawCards } from '../draw';
import { resumeTurn } from '../turn';
import { mulliganError } from './validate';

export function mulligan(state: MatchState, player: PlayerId, replace: number[], events: MatchEvent[],
  settle: () => void): string | undefined {
  const error = mulliganError(state, player, replace);
  if (error) return error;
  const index = state.pendingChoices.findIndex((choice) => choice.kind === 'mulligan' && choice.player === player);
  const owner = state.players[player];
  state.pendingChoices.splice(index, 1);
  if (replace.length) {
    const ids = new Set(replace);
    const held = owner.hand.filter((card) => ids.has(card.instanceId));
    owner.hand = owner.hand.filter((card) => !ids.has(card.instanceId));
    drawCards(state, player, replace.length, events, false);
    owner.deck.push(...held);
    owner.deck = shuffle(owner.deck, state.rng);
  }
  events.push({ type: 'mulliganDone', player, replace: [...replace] });
  if (!state.pendingChoices.some((choice) => choice.kind === 'mulligan')) {
    state.turnContinuation = { phase: 'openingCoin' };
  }
  settle();
  resumeTurn(state, events, settle);
}
