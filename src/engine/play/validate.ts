import { hasProperty } from '../entities/properties';
import { requiresTarget, validTargets } from '../../effects/index';
import { readEntityStat, resolveEntity, sameEntity } from '../entities/resolve';
import { getStat } from '../stats';
import type { PlayStage } from './context';

export const validate: PlayStage = (context) => {
  const { state, action, card, definition, effect, catalog } = context;
  const owner = state.players[action.player];
  if (action.player !== state.activePlayer) return 'Only the active player can play cards';
  if (!owner.hand.includes(card) || card.destroyed) return 'Card is not in hand';
  context.cost = readEntityStat({ kind: 'card', value: card, ref: effect.source }, 'cost', catalog);
  if (context.cost > owner.manaCrystals + getStat(owner.stats.tempMana) - owner.manaSpent) return 'Not enough mana';
  if (definition.type === 'minion') {
    if (owner.board.length >= getStat(owner.stats.boardSlots)) return 'Board is full';
    const position = action.position ?? owner.board.length;
    if (!Number.isInteger(position) || position < 0 || position > owner.board.length) return 'Invalid position';
  }
  const targets = validTargets(definition, effect).filter((target) => {
    const entity = resolveEntity(state, target);
    return target.player === action.player || !entity || (entity.kind !== 'hero' && entity.kind !== 'minion')
      || !hasProperty(entity.value, 'stealth');
  });
  if (requiresTarget(definition)) {
    if (!targets.length) {
      if (definition.type === 'spell') return 'No valid targets';
    } else if (!action.target) return 'Target is required';
  }
  if (action.target && !targets.some((target) => sameEntity(target, action.target!)
      && (target.zone ?? 'board') === (action.target!.zone ?? 'board'))) return 'Invalid target';
};
