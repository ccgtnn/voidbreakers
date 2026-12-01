import { BALANCE, shuffle } from '../../shared/index';
import type { MatchState, PlayerId } from '../state';
import type { MatchEvent } from '../events';
import { drawCards } from '../draw';
import { beginTurn } from '../turn';
import { createCardInstance } from '../entities/create';
import { getStat } from '../stats';

export function mulligan(state: MatchState, player: PlayerId, replace: number[], events: MatchEvent[],
  settle: () => void): string | undefined {
  const index = state.pendingChoices.findIndex((choice) => choice.kind === 'mulligan' && choice.player === player);
  if (state.pendingChoices[0]?.kind !== 'mulligan' || index < 0) return 'No mulligan for this player';
  const owner = state.players[player];
  if (new Set(replace).size !== replace.length || replace.some((id) => !owner.hand.some((card) => card.instanceId === id))) {
    return 'Invalid mulligan replacement';
  }
  state.pendingChoices.splice(index, 1);
  if (replace.length) {
    const ids = new Set(replace);
    owner.deck.push(...owner.hand.filter((card) => ids.has(card.instanceId)));
    owner.hand = owner.hand.filter((card) => !ids.has(card.instanceId));
    owner.deck = shuffle(owner.deck, state.rng);
    drawCards(state, player, replace.length, events, false);
  }
  events.push({ type: 'mulliganDone', player, replace: [...replace] });
  settle();
  if (state.winner !== null || state.pendingChoices.some((choice) => choice.kind === 'mulligan')) return;
  const second: PlayerId = state.activePlayer === 0 ? 1 : 0;
  if (BALANCE.openingHand.secondReceivesCoin) {
    const card = createCardInstance(state.nextInstanceId++, 'coin');
    const receiver = state.players[second];
    const burned = receiver.hand.length >= getStat(receiver.stats.handLimit);
    (burned ? receiver.graveyard : receiver.hand).push(card);
    events.push({ type: burned ? 'cardBurned' : 'cardDrawn', player: second, card: structuredClone(card) });
  }
  settle();
  if (state.winner === null) beginTurn(state, events, settle);
}
