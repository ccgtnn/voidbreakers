import type { ChooseOption, Effect, EffectContext, EffectContinuation, EntityRef } from '../../effects/index';
import type { PlayerId } from '../state';

export type PendingChoice =
  | { kind: 'discover'; player: PlayerId; options: string[]; then: Effect[];
      source: EntityRef; sourceType: EffectContext['sourceType']; continuation?: EffectContinuation[] }
  | { kind: 'chooseOne'; player: PlayerId; options: string[]; branches: ChooseOption[];
      then: EffectContinuation[]; source: EntityRef; sourceType: EffectContext['sourceType'];
      eventTarget?: EntityRef }
  | { kind: 'mulligan'; player: PlayerId };
export type ChoiceAction =
  | { type: 'choose'; player: PlayerId; index: number; target?: EntityRef }
  | { type: 'mulligan'; player: PlayerId; replace: number[] };
