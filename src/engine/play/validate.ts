import { choicePlayError } from '../choices/effect-choice';
import { readEntityStat } from '../entities/resolve';
import { targetError } from '../targets';
import { getStat } from '../stats';
import { availableMana } from '../state';
import type { PlayStage } from './context';
import { secretPlayError } from '../secrets';

export const validate: PlayStage = (context) => {
  const { state, action, card, definition, effect, catalog } = context;
  const owner = state.players[action.player];
  if (action.player !== state.activePlayer) return 'Only the active player can play cards';
  if (definition.type === 'heroPower') return 'Hero power is not a playable hand card';
  if (!owner.hand.includes(card) || card.destroyed) return 'Card is not in hand';
  context.cost = readEntityStat({ kind: 'card', value: card, ref: effect.source }, 'cost', catalog);
  if (context.cost > availableMana(owner)) return 'Not enough mana';
  if (definition.secret) {
    const error = secretPlayError(state, action.player, definition, catalog);
    if (error) return error;
  }
  if (definition.type === 'minion') {
    if (owner.board.length >= getStat(owner.stats.boardSlots)) return 'Board is full';
    const position = action.position ?? owner.board.length;
    if (!Number.isInteger(position) || position < 0 || position > owner.board.length) return 'Invalid position';
  }
  const choiceError = choicePlayError(state, definition.abilities.filter(ability =>
    ['spell', 'battlecry'].includes(ability.trigger.on)).flatMap(ability => ability.effects), effect);
  return choiceError ?? targetError(state, definition, effect, action.target, definition.type !== 'spell');
};
