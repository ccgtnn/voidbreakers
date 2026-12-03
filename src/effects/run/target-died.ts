import type { Effect } from '../types/effects';

export function isSingleMinionDamage(effect: Effect | undefined): effect is Extract<Effect, { type: 'damage' }> {
  if (effect?.type !== 'damage' || effect.split || typeof effect.target === 'string') return false;
  const { target } = effect;
  return target.filter.kind === 'minion' && (target.type === 'chosen' || target.type === 'random' && target.count === 1);
}
