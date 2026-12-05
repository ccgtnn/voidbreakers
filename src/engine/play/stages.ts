import { finishPlay } from '../choices/effect-choice';
import { refreshAuras } from '../auras/index';
import { runPlayEffects } from './effects';
import { createMinion } from '../entities/create';
import { equipWeapon } from '../weapons';
import type { PlayStage } from './context';
import { setSecret } from '../secrets';

export const announce: PlayStage = ({ state, action, card, definition, events }) => {
  const counters = state.players[action.player].counters;
  events.push({ type: 'cardPlayed', player: action.player, card: structuredClone(card),
    ...(action.target ? { target: structuredClone(action.target) } : {}) });
  for (const name of ['cardsPlayedThisTurn', 'cardsPlayedThisMatch',
    ...(definition.type === 'spell' ? ['spellsCastThisTurn', 'spellsCastThisMatch'] : [])]) {
    counters[name] = (counters[name] ?? 0) + 1;
  }
};
export const pay: PlayStage = ({ state, action, cost, definition, events }) => {
  const owner = state.players[action.player];
  owner.manaSpent += cost;
  owner.counters.manaSpentThisTurn = (owner.counters.manaSpentThisTurn ?? 0) + cost;
  const amount = definition.overload ?? 0;
  if (Number.isSafeInteger(amount) && amount > 0) {
    owner.overloadPending = (owner.overloadPending ?? 0) + amount;
    events.push({ type: 'overloaded', player: action.player, amount });
  }
};
export const move: PlayStage = ({ state, action, card, definition, events, effect }) => {
  const owner = state.players[action.player];
  owner.hand.splice(owner.hand.indexOf(card), 1);
  if (definition.secret) {
    setSecret(state, action.player, card, events);
    effect.source = { kind: 'card', player: action.player, instanceId: card.instanceId, zone: 'secret' };
  } else if (definition.type === 'minion') {
    const minion = createMinion(card.instanceId, definition, action.player, state.turn);
    Object.assign(minion.stats, card.stats);
    minion.triggers.push(...(card.triggers ?? []));
    owner.board.splice(action.position ?? owner.board.length, 0, minion);
    effect.source = { kind: 'minion', player: action.player, instanceId: card.instanceId, zone: 'board' };
    events.push({ type: 'minionSummoned', player: action.player, target: { ...effect.source }, cardId: card.cardId });
  } else if (definition.type === 'weapon') {
    equipWeapon(state, action.player, definition, card, events);
    effect.source = { kind: 'weapon', player: action.player, instanceId: card.instanceId, zone: 'board' };
  }
};
export const resolve: PlayStage = ({ state, action, card, definition, effect, events, triggers, catalog }) => {
  refreshAuras(state, catalog, events);
  const trigger = definition.type === 'spell' ? 'spell' : 'battlecry';
  effect.resolveDamageDeath = triggers.resolveDamageDeath;
  const abilities = definition.abilities.filter(ability => ability.trigger.on === trigger);
  const suspended = runPlayEffects(state, abilities, effect);
  if (definition.type === 'spell') {
    if (suspended) state.playContinuation = { player: action.player, card };
    else {
      events.push({ type: 'spellResolved', player: action.player, card: structuredClone(card) });
      if (!definition.secret) state.players[action.player].graveyard.push(card);
    }
  }
  finishPlay(state, events);
  triggers.drain();
};
export const aftermath: PlayStage = ({ triggers }) => triggers.settle();
