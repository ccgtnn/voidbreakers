import type { TriggerProcessor } from '../triggers/index';
import type { CardDef, EffectContext, EntityRef } from '../../effects/index';
import type { CardCatalog, CardInstance } from '../entities/types';
import type { MatchState, PlayerId } from '../state';
import type { MatchEvent } from '../events';

export interface PlayCardAction {
  type: 'playCard';
  player: PlayerId;
  instanceId: number;
  target?: EntityRef;
  position?: number;
}
export interface PlayContext {
  state: MatchState;
  events: MatchEvent[];
  catalog: CardCatalog;
  action: PlayCardAction;
  card: CardInstance;
  definition: CardDef;
  effect: EffectContext;
  cost: number;
  triggers: TriggerProcessor;
}
export type PlayStage = (context: PlayContext) => string | void;
