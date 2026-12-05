import { animationTarget, characterKey, type AnimationStep } from './animationQueue';
/** Only consequences in this queued wave select contacts, including consumed shields. */
export function waveTargets(step: AnimationStep) {
  const unique = new Map<string, { key: string; player: number }>();
  for (const item of step.items) {
    if (item.kind !== 'impact' && item.kind !== 'armorHit' && !('status' in item.event)) continue;
    const ref = animationTarget(item), key = characterKey(ref);
    unique.set(key, { key, player: ref.player });
  }
  return [...unique.values()];
}
/** Shared budget for the whole effect, never per target. All style knobs live here. */
export const PRIEST_WAVE = {
  particles: 56, color: '#a2fff1', white: '#ffffff', arcWidth: 6, trailWidth: 24,
  trailCopies: 5, spread: 38, ringRadius: 25, flashRadius: 11, fade: .65,
} as const;
