import { readEntityStat } from '../entities/resolve';
import { targetError } from '../targets';
import { getStat } from '../stats';
import type { PlayStage } from './context';

export const validate: PlayStage = (context) => {
  const { state, action, card, definition, effect, catalog } = context;
  const owner = state.players[action.player];
  if (action.player !== state.activePlayer) return 'Only the active player can play cards';
  if (definition.type === 'heroPower') return 'Hero power is not a playable hand card';
  if (!owner.hand.includes(card) || card.destroyed) return 'Card is not in hand';
  context.cost = readEntityStat({ kind: 'card', value: card, ref: effect.source }, 'cost', catalog);
  if (context.cost > owner.manaCrystals + getStat(owner.stats.tempMana) - owner.manaSpent) return 'Not enough mana';
  if (definition.type === 'minion') {
    if (owner.board.length >= getStat(owner.stats.boardSlots)) return 'Board is full';
    const position = action.position ?? owner.board.length;
    if (!Number.isInteger(position) || position < 0 || position > owner.board.length) return 'Invalid position';
  }
  return targetError(state, definition, effect, action.target, definition.type !== 'spell');
};
