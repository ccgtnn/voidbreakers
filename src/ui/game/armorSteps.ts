import type { MatchEvent } from '../../engine/index';
import type { AnimationContext, CastItem } from './castSteps';

/** Exact event breakdown wins; the state delta only supports older event producers. */
export function splitArmor(events: readonly MatchEvent[], context: AnimationContext): { event?: MatchEvent | undefined; armor?: CastItem }[] {
  const balances = context.before?.players.map(p => p.hero.armor) ?? [0, 0];
  return events.map(event => {
    if (event.type === 'armorGained') balances[event.player]! += event.amount;
    if (event.type === 'armorLost') balances[event.player] = Math.max(0, balances[event.player]! - event.amount);
    if (event.type !== 'heroDamaged') return { event };
    const absorbed = event.armorAbsorbed ?? Math.min(event.amount, Math.max(0,
      balances[event.player]! - (context.after?.players[event.player].hero.armor ?? 0)));
    const remaining = Math.max(0, balances[event.player]! - absorbed);
    balances[event.player] = remaining;
    const armor: CastItem | undefined = absorbed > 0 ? { kind: 'armorHit', event, amount: absorbed, remaining, shattered: remaining === 0 } : undefined;
    const health = event.healthDamage ?? event.amount - absorbed;
    return { ...(armor ? { armor } : {}), event: health > 0 ? { ...event, amount: health, armorAbsorbed: 0, healthDamage: health } : undefined };
  });
}
