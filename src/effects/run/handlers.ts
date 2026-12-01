import type { EffectContext } from '../api';
import type { Effect } from '../types/effects';

export type RunEffects = (effects: readonly Effect[], context: EffectContext) => void;
export type EffectHandler<K extends Effect['type']> = (
  effect: Extract<Effect, { type: K }>, context: EffectContext, run: RunEffects,
) => void;
export type EffectHandlers = { readonly [K in Effect['type']]: EffectHandler<K> };
