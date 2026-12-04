import { getMinionHealth, getStat, hasProperty, type MinionState, type PlayerState, type PlayerId } from '../../engine/index';
import type { EntityRef } from '../../effects/index';
import type { AnimationItem } from './animationQueue';
import { heroDetails } from './view';
import { sameRef } from './interaction';

/** Public engine data distinguishes summoning sickness from other attack restrictions. */
export function isSummoningSick(minion: MinionState, turn: number): boolean {
  return minion.summonedOnTurn === turn && getMinionHealth(minion) > 0 && getStat(minion.stats.attack) > 0
    && !minion.destroyed && !hasProperty(minion, 'frozen') && !hasProperty(minion, 'dormant')
    && !hasProperty(minion, 'charge') && !hasProperty(minion, 'rush');
}
export function statusPresentation<T extends object>(entry: T, target: EntityRef,
  completed: readonly AnimationItem[], current: readonly AnimationItem[]): T {
  const result = { ...entry };
  for (const item of [...completed, ...current]) {
    if (!('status' in item.event) || !sameRef(item.event.target, target)) continue;
    const { status, type } = item.event;
    if (['frozen', 'divineShield', 'stealth', 'taunt'].includes(status)) {
      // The active gain is drawn by the overlay; completed gains become permanent visuals.
      Object.assign(result, { [status]: type === 'statusGained' && completed.includes(item) });
    }
  }
  return result;
}

export function heroPresentation(player: PlayerState, playerId: PlayerId, final: PlayerState,
  completed: readonly AnimationItem[], current: readonly AnimationItem[]) {
  const result = heroDetails(player);
  if (completed.some(i => i.kind === 'weaponBreak' && i.event.player === playerId)) result.weapon = null;
  const waveContact = current.some(item => item.kind === 'wave');
  for (const item of [...completed, ...current]) {
    if (item.kind === 'armor' && item.event.player === playerId) result.armor += item.event.amount;
    if (item.kind === 'armorHit' && item.event.player === playerId) result.armor = item.remaining + (completed.includes(item) || waveContact ? 0 : item.amount);
  }
  return result;
}
