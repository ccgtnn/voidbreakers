import type { EffectHandler } from './handlers';
import { pickDistinct, playerFor } from './targets';
import { evaluateValue } from './values';

export const gainArmor: EffectHandler<'gainArmor'> = (effect, context) => {
  context.api.gainArmor(context.player, Math.max(0, Math.floor(evaluateValue(effect.amount, context))));
};
export const loseArmor: EffectHandler<'loseArmor'> = (effect, context) => {
  context.api.loseArmor(context.player, Math.max(0, Math.floor(evaluateValue(effect.amount, context))));
};
export const draw: EffectHandler<'draw'> = (effect, context) => {
  context.api.draw(context.player, Math.max(0, Math.floor(evaluateValue(effect.count, context))));
};
export const equipWeapon: EffectHandler<'equipWeapon'> = (effect, context) => {
  context.api.equipWeapon(context.player, effect.cardId);
};
export const summon: EffectHandler<'summon'> = (effect, context) => {
  const count = Math.max(0, Math.floor(evaluateValue(effect.count, context)));
  for (let i = 0; i < count; i++) context.api.summon(context.player, effect.cardId);
};
export const createCard: EffectHandler<'createCard'> = (effect, context) => {
  const cardId = effect.cardId ?? pickDistinct(effect.pool!, 1, () => context.api.random())[0];
  if (cardId === undefined) return;
  context.api.createCard(context.player, cardId, effect.zone, effect.position);
};
export const destroyWeapon: EffectHandler<'destroyWeapon'> = (effect, context) => {
  context.api.destroyWeapon(playerFor(effect.side, context));
};
