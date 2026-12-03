import { requiresTarget, validTargets } from '../effects/index';
import type { CardDef, EffectContext, EntityRef } from '../effects/index';
import type { MatchState } from './state';
import { resolveEntity, sameEntity } from './entities/resolve';
import { hasProperty } from './entities/properties';

export function actionTargets(state: MatchState, definition: Pick<CardDef, 'abilities'>, effect: EffectContext): EntityRef[] {
  return validTargets(definition, effect).filter((target) => {
    const entity = resolveEntity(state, target);
    return target.player === effect.player || !entity || (entity.kind !== 'hero' && entity.kind !== 'minion')
      || !hasProperty(entity.value, 'stealth');
  });
}

/** Play/activation share stealth, identity and required-target rules. */
export function targetError(state: MatchState, definition: Pick<CardDef, 'abilities'>, effect: EffectContext,
  selected: EntityRef | undefined, allowEmpty: boolean): string | undefined {
  const targets = actionTargets(state, definition, effect);
  if (requiresTarget(definition)) {
    if (!targets.length) {
      if (!allowEmpty) return 'No valid targets';
    } else if (!selected) return 'Target is required';
  }
  if (selected && !targets.some((target) => sameEntity(target, selected)
      && (target.zone ?? 'board') === (selected.zone ?? 'board'))) return 'Invalid target';
}
