import { animationTarget, characterKey, type AnimationStep } from './animationQueue';
import { PROJECTILE_APPEARANCES } from './vfx';
/** Retain a flight only into the first real consequence for its selected target. */
export function priestProjectileSource(step: AnimationStep | undefined, completed: readonly AnimationStep[]) {
  const previous = completed.at(-1);
  const flight = step?.kind === 'projectile' ? step : previous?.kind === 'projectile' ? previous : undefined;
  const source = flight?.items.find(item => item.kind === 'projectile'
    && PROJECTILE_APPEARANCES[item.event.card.cardId] === 'priest-ray');
  if (source?.kind !== 'projectile' || !step) return;
  if (step === flight) return source;
  if (!['impact', 'armorHit', 'shieldPop'].includes(step.kind)) return;
  const target = characterKey(source.event.target!);
  return step.items.some(item => (item.kind === 'armorHit' || item.kind === 'shieldPop'
    || (item.kind === 'impact' && item.event.type !== 'healed' && item.event.amount > 0))
    && characterKey(animationTarget(item)) === target) ? source : undefined;
}
