import { requiresTarget, validTargets } from '../effects/index';
import type { CardDef, EffectContext, EntityRef } from '../effects/index';
import type { MatchState } from './state';
import { resolveEntity, sameEntity } from './entities/resolve';
import { hasProperty } from './entities/properties';
import { getStat } from './stats';

export function actionTargets(state: MatchState, definition: Pick<CardDef, 'abilities'>, effect: EffectContext): EntityRef[] {
  const immediate = definition.abilities.filter(ability => ability.trigger.on === 'spell').flatMap(ability => ability.effects);
  const owner = state.players[effect.player];
  if (effect.sourceType === 'spell' && immediate.length === 1 && immediate[0]?.type === 'takeControl'
      && typeof immediate[0].target !== 'string' && immediate[0].target.type === 'chosen'
      && owner.board.length >= getStat(owner.stats.boardSlots)) return [];
  return validTargets(definition, effect).filter((target) => {
    const entity = resolveEntity(state, target);
    if ((effect.sourceType === 'spell' || effect.sourceType === 'heroPower')
        && (entity?.kind === 'minion' || entity?.kind === 'hero') && hasProperty(entity.value, 'elusive')) return false;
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
