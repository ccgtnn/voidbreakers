import { getHeroHealth, getMinionHealth } from '../../engine/index';
import type { EntityRef } from '../../effects/index';
import { animationStep, animationCompleted, match } from './store';
import { animationTarget } from './animationQueue';
import { sameRef } from './interaction';

export function impactDisplay(ref: EntityRef): { health: number; damaged: boolean } | undefined {
  const impacts = [...animationCompleted.value, ...(animationStep.value?.items ?? [])];
  if (!impacts.some(item => item.kind === 'impact' && sameRef(animationTarget(item), ref))) return undefined;
  const owner = match.value.players[ref.player];
  if (ref.kind === 'hero') return { health: getHeroHealth(owner.hero), damaged: owner.hero.damage > 0 };
  const minion = owner.board.find(m => m.instanceId === ref.instanceId);
  return { health: minion ? getMinionHealth(minion) : 0, damaged: !minion || minion.damage > 0 };
}
export function impactClasses(ref: EntityRef) {
  const hits = animationStep.value?.items.filter(item => item.kind === 'impact' && sameRef(animationTarget(item), ref)) ?? [];
  return { 'impact-playing': hits.length > 0,
    'impact-healing': hits.some(item => item.event.type === 'healed') };
}
