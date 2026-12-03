import type { DamageOptions } from './context';
import { chooseOneOperation } from '../choices/effect-choice';
import { discoverOperation } from '../choices/discover';
import { readEntityStat, resolveEntity } from '../entities/resolve';
import type { EffectApi } from '../../effects/index';
import type { MatchState } from '../state';
import type { CardCatalog } from '../entities/types';
import type { MatchEvent } from '../events';
import { combatOperations } from './combat';
import { modifierOperations } from './modifiers';
import { resourceOperations } from './resources';
import { query } from './query';

/** Mutates a working state; callers outside dispatch must explicitly clone first. */
export function createEffectApi(state: MatchState, catalog: CardCatalog, events: MatchEvent[], deferWinner = false, damageOptions: DamageOptions = {}): EffectApi {
  const context = { state, catalog, events, deferWinner, ...damageOptions };
  return {
    ...combatOperations(context), ...modifierOperations(context), ...resourceOperations(context),
    discover: discoverOperation(context),
    chooseOne: chooseOneOperation(context),
    query: (filter, effectContext) => query(state, catalog, filter, effectContext),
    readStat: (target, stat) => {
      const entity = resolveEntity(state, target);
      return entity ? readEntityStat(entity, stat, catalog) : 0;
    },
  };
}
