import type { Effect, EffectContext, EntityRef } from '../../effects/index';
import type { PlayerId } from '../state';

export type PendingChoice =
  | { kind: 'discover'; player: PlayerId; options: string[]; then: Effect[];
      source: EntityRef; sourceType: EffectContext['sourceType'] }
  | { kind: 'mulligan'; player: PlayerId };
export type ChoiceAction =
  | { type: 'choose'; player: PlayerId; index: number }
  | { type: 'mulligan'; player: PlayerId; replace: number[] };
