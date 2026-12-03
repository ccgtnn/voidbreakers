import { refreshAuras } from '../auras/index';
import { runEffects } from '../../effects/index';
import { createMinion } from '../entities/create';
import { createStat } from '../stats';
import { destroyWeapon } from '../deaths';
import type { PlayStage } from './context';

export const announce: PlayStage = ({ state, action, card, definition, events }) => {
  const counters = state.players[action.player].counters;
  events.push({ type: 'cardPlayed', player: action.player, card: structuredClone(card),
    ...(action.target ? { target: structuredClone(action.target) } : {}) });
  for (const name of ['cardsPlayedThisTurn', 'cardsPlayedThisMatch',
    ...(definition.type === 'spell' ? ['spellsCastThisTurn', 'spellsCastThisMatch'] : [])]) {
    counters[name] = (counters[name] ?? 0) + 1;
  }
};
export const pay: PlayStage = ({ state, action, cost }) => {
  const owner = state.players[action.player];
  owner.manaSpent += cost;
  owner.counters.manaSpentThisTurn = (owner.counters.manaSpentThisTurn ?? 0) + cost;
};
export const move: PlayStage = ({ state, action, card, definition, events, effect }) => {
  const owner = state.players[action.player];
  owner.hand.splice(owner.hand.indexOf(card), 1);
  if (definition.type === 'minion') {
    const minion = createMinion(card.instanceId, definition, action.player, state.turn);
    Object.assign(minion.stats, card.stats);
    minion.triggers.push(...(card.triggers ?? []));
    owner.board.splice(action.position ?? owner.board.length, 0, minion);
    effect.source = { kind: 'minion', player: action.player, instanceId: card.instanceId, zone: 'board' };
    events.push({ type: 'minionSummoned', player: action.player, target: { ...effect.source }, cardId: card.cardId });
  } else if (definition.type === 'weapon') {
    destroyWeapon(state, action.player, events);
    owner.weapon = { ...card, stats: { attack: createStat(definition.attack ?? 0),
      durability: createStat(definition.durability ?? 0), ...card.stats } };
    effect.source = { kind: 'weapon', player: action.player, instanceId: card.instanceId, zone: 'board' };
    events.push({ type: 'weaponEquipped', player: action.player, instanceId: card.instanceId, cardId: card.cardId });
  }
};
export const resolve: PlayStage = ({ state, action, card, definition, effect, events, triggers, catalog }) => {
  refreshAuras(state, catalog, events);
  const trigger = definition.type === 'spell' ? 'spell' : 'battlecry';
  for (const ability of definition.abilities) {
    if (ability.trigger.on === trigger) runEffects(ability.effects, effect);
  }
  if (definition.type === 'spell') {
    events.push({ type: 'spellResolved', player: action.player, card: structuredClone(card) });
    state.players[action.player].graveyard.push(card);
  }
  triggers.drain();
};
export const aftermath: PlayStage = ({ triggers }) => triggers.settle();
