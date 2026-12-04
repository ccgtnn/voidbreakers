import { getHeroHealth, getMinionHealth } from '../../engine/index';
import type { EntityRef } from '../../effects/index';
import { animationItems, animationStep, animationCompleted, animationCompletedSteps, shown, animationAfter } from './store';
import { animationTarget } from './animationQueue';
import { sameRef } from './interaction';

export function impactDisplay(ref: EntityRef): { health: number; damaged: boolean } | undefined {
  const impacts = [...animationCompleted.value, ...animationItems.value];
  if (!impacts.some(item => item.kind === 'impact' && sameRef(animationTarget(item), ref))) return undefined;
  if (animationStep.value?.kind === 'wave' || animationCompletedSteps.value.some(s => s.kind === 'wave')) {
    const owner = shown.value.players[ref.player];
    const character = ref.kind === 'hero' ? owner.hero : owner.board.find(m => m.instanceId === ref.instanceId);
    if (character) {
      const base = ref.kind === 'hero' ? getHeroHealth(owner.hero) : getMinionHealth(character as typeof owner.board[number]);
      const delta = impacts.reduce((sum, item) => item.kind === 'impact' && sameRef(animationTarget(item), ref)
        ? sum + (item.event.type === 'healed' ? -item.event.amount : item.event.amount) : sum, 0);
      return { health: Math.max(0, base - delta), damaged: character.damage + delta > 0 };
    }
  }
  const owner = animationAfter.value.players[ref.player];
  if (ref.kind === 'hero') return { health: getHeroHealth(owner.hero), damaged: owner.hero.damage > 0 };
  const minion = owner.board.find(m => m.instanceId === ref.instanceId);
  return { health: minion ? getMinionHealth(minion) : 0, damaged: !minion || minion.damage > 0 };
}
export function impactClasses(ref: EntityRef) {
  const hits = animationItems.value.filter(item => item.kind === 'impact' && sameRef(animationTarget(item), ref));
  return { 'impact-playing': hits.length > 0, 'impact-wave': hits.length > 0 && animationStep.value?.kind === 'wave',
    'impact-healing': hits.some(item => item.event.type === 'healed') };
}
