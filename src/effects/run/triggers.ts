import type { EffectHandler } from './handlers';

export const addTrigger: EffectHandler<'addTrigger'> = (effect, context) => {
  const owner = effect.owner === 'source' ? context.source
    : { kind: 'player' as const, player: context.player };
  context.api.addTrigger(owner, effect.ability, effect.once, context.source);
};
