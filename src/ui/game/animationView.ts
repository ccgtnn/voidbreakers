import { projectBoardTokens } from './boardTokens';
import { boardMinion } from './selectors';
import { getHeroHealth } from '../../engine/index';
import type { EntityRef } from '../../effects/index';
import { animationItems, animationStep, animationCompleted, shown, animationAfter } from './store';
import { animationTarget } from './animationQueue';
import { sameRef } from './interaction';

export function impactDisplay(ref: EntityRef): { health: number; damaged: boolean } | undefined {
  const impacts = [...animationCompleted.value, ...animationItems.value];
  if (!impacts.some(item => item.kind === 'impact' && sameRef(animationTarget(item), ref))) return undefined;
  const owner = shown.value.players[ref.player];
  const base = ref.kind === 'hero' ? getHeroHealth(owner.hero)
    : projectBoardTokens(owner.board.map(m => boardMinion(m, [])), ref.player, animationAfter.value,
      animationCompleted.value, animationItems.value).find(r => r.entry.instanceId === ref.instanceId)?.entry.health;
  if (base === undefined) return;
  const delta = impacts.reduce((sum, item) => item.kind === 'impact' && sameRef(animationTarget(item), ref)
    ? sum + (item.event.type === 'healed' ? -item.event.amount : item.event.amount) : sum, 0);
  const damage = ref.kind === 'hero' ? owner.hero.damage : owner.board.find(m => m.instanceId === ref.instanceId)?.damage ?? 0;
  return { health: Math.max(0, base - delta), damaged: damage + delta > 0 };
}
export function impactClasses(ref: EntityRef) {
  const hits = animationItems.value.filter(item => item.kind === 'impact' && sameRef(animationTarget(item), ref));
  return { 'impact-playing': hits.length > 0, 'impact-wave': hits.length > 0 && animationStep.value?.kind === 'wave',
    'impact-healing': hits.some(item => item.event.type === 'healed') };
}
