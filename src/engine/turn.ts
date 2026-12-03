import { BALANCE } from '../shared/index';
import type { MatchState } from './state';
import type { MatchEvent } from './events';
import { getStat } from './stats';
import { drawCards } from './draw';
import { checkWinner } from './rules';
import { thawCharacters } from './combat/freeze';
import { expireTurn } from './entities/expiry';
import { createCardInstance } from './entities/create';

/** Serializable checkpoints survive choices without replaying events, cleanup or draws. */
export type TurnContinuation = { phase: 'openingCoin' | 'firstTurn' | 'endCleanup' | 'switchPlayer' | 'beginSetup' | 'beginDraw' }
  | { phase: 'draw'; remaining: number };

export function beginTurn(state: MatchState, events: MatchEvent[], settle: () => void = () => {}): void {
  state.turn += 1;
  state.turnContinuation = { phase: 'beginSetup' };
  settle();
  resumeTurn(state, events, settle);
}

export function endTurn(state: MatchState, events: MatchEvent[], settle: () => void = () => {}): void {
  events.push({ type: 'turnEnded', player: state.activePlayer, turn: state.turn });
  state.turnContinuation = { phase: 'endCleanup' };
  settle();
  resumeTurn(state, events, settle);
}

export function resumeTurn(state: MatchState, events: MatchEvent[], settle: () => void): void {
  while (state.turnContinuation && !state.pendingChoices.length && state.winner === null) {
    const step = state.turnContinuation;
    const player = state.activePlayer;
    const owner = state.players[player];
    switch (step.phase) {
      case 'openingCoin': {
        state.turnContinuation = { phase: 'firstTurn' };
        if (BALANCE.openingHand.secondReceivesCoin) {
          const second = player === 0 ? 1 : 0;
          const receiver = state.players[second];
          const card = createCardInstance(state.nextInstanceId++, 'coin');
          const burned = receiver.hand.length >= getStat(receiver.stats.handLimit);
          (burned ? receiver.graveyard : receiver.hand).push(card);
          events.push({ type: burned ? 'cardBurned' : 'cardDrawn', player: second, card: structuredClone(card) });
        }
        break;
      }
      case 'firstTurn': beginTurn(state, events, settle); return;
      case 'endCleanup':
        state.turnContinuation = { phase: 'switchPlayer' };
        if (owner.manaLocked !== undefined) delete owner.manaLocked;
        thawCharacters(state, events);
        expireTurn(state, events);
        break;
      case 'switchPlayer':
        for (const entry of state.players) entry.manaCrystals = Math.min(entry.manaCrystals, getStat(entry.stats.maxMana));
        if (checkWinner(state, events)) return;
        state.activePlayer = player === 0 ? 1 : 0;
        beginTurn(state, events, settle);
        return;
      case 'beginSetup': {
        state.turnContinuation = { phase: 'beginDraw' };
        events.push({ type: 'turnStarted', player, turn: state.turn });
        const previous = owner.manaCrystals;
        owner.manaCrystals = Math.min(getStat(owner.stats.maxMana), previous + getStat(owner.stats.manaPerTurn));
        owner.manaSpent = 0;
        if (owner.heroPower) owner.heroPower.usedThisTurn = false;
        for (const name of Object.keys(owner.counters)) if (name.endsWith('ThisTurn')) owner.counters[name] = 0;
        owner.hero.attacksThisTurn = 0;
        for (const minion of owner.board) minion.attacksThisTurn = 0;
        events.push({ type: 'manaGained', player, amount: owner.manaCrystals - previous, manaCrystals: owner.manaCrystals });
        if (owner.overloadPending) {
          owner.manaLocked = owner.overloadPending;
          delete owner.overloadPending;
          events.push({ type: 'manaLocked', player, amount: owner.manaLocked });
        }
        break;
      }
      case 'beginDraw':
        state.turnContinuation = { phase: 'draw', remaining: getStat(owner.stats.drawsPerTurn) };
        continue;
      case 'draw':
        if (step.remaining <= 0) { delete state.turnContinuation; return; }
        state.turnContinuation = { phase: 'draw', remaining: step.remaining - 1 };
        drawCards(state, player, 1, events, false);
        break;
    }
    settle();
  }
}
