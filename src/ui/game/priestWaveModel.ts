import { animationTarget, characterKey, type AnimationStep } from './animationQueue';
import { DISCHARGE as S } from '../discharge/model';
import { WAVE_PHASES } from './wavePhases';
/** Only actual consequences of the active package; no match/rule lookup. */
export function waveTargets(step: AnimationStep) {
  const unique = new Map<string, { key: string; player: number; healing: boolean }>();
  for (const item of step.items) {
    const healing = item.kind === 'impact' && item.event.type === 'healed';
    const hit = item.kind === 'impact' && item.event.amount > 0;
    if (!hit && item.kind !== 'armorHit' && item.kind !== 'shieldPop') continue;
    if (healing && (!('amount' in item.event) || item.event.amount <= 0)) continue;
    const ref = animationTarget(item), key = characterKey(ref);
    // Damage wins if a target has both kinds of consequences in one package.
    const previous = unique.get(key);
    unique.set(key, { key, player: ref.player, healing: healing && (previous?.healing ?? true) });
  }
  return [...unique.values()].slice(0, S.maxTargets);
}
/** Fit the approved study's phases onto playback, keeping its drawing/motion intact. */
export function dischargeProgress(p: number) {
  const { prepared, contact } = WAVE_PHASES;
  if (p < prepared) return p / prepared * S.launch;
  if (p < contact) return S.launch + (p - prepared) / (contact - prepared) * (S.contact - S.launch);
  return S.contact + (p - contact) / (1 - contact) * (1 - S.contact);
}
