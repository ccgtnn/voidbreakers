import type { DamageOptions } from './context';
import { chooseOneOperation } from '../choices/effect-choice';
import { discoverOperation } from '../choices/discover';
import { readEntityStat, resolveEntity } from '../entities/resolve';
import { getMinionHealth } from '../entities/create';
import { getHeroHealth } from '../state';
import type { EffectApi } from '../../effects/index';
import type { MatchState } from '../state';
import type { CardCatalog } from '../entities/types';
import type { MatchEvent } from '../events';
import { combatOperations } from './combat';
import { modifierOperations } from './modifiers';
import { resourceOperations } from './resources';
import { query } from './query';
import { currentReference } from '../entities/reference';
import { takeControl } from '../entities/control';

/** Mutates a working state; callers outside dispatch must explicitly clone first. */
export function createEffectApi(state: MatchState, catalog: CardCatalog, events: MatchEvent[], deferWinner = false, damageOptions: DamageOptions = {}): EffectApi {
  const context = { state, catalog, events, deferWinner, ...damageOptions };
  const modifiers = modifierOperations(context);
  return {
    ...combatOperations(context, modifiers.spellDamage), ...modifiers, ...resourceOperations(context),
    takeControl: (player, target) => takeControl(state, catalog, events, player, target),
    currentRef: (target) => resolveEntity(state, currentReference(state, target))?.ref,
    discover: discoverOperation(context),
    chooseOne: chooseOneOperation(context),
    query: (filter, effectContext) => query(state, catalog, filter, effectContext),
    readStat: (target, stat, mode) => {
      const entity = resolveEntity(state, currentReference(state, target));
      if (!entity) return 0;
      if (stat === 'health' && mode === 'current') {
        if (entity.kind === 'hero') return getHeroHealth(entity.value);
        if (entity.kind === 'minion') return getMinionHealth(entity.value);
      }
      return readEntityStat(entity, stat, catalog);
    },
  };
}
