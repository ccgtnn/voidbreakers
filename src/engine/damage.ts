import type { EntityRef } from '../effects/index';
import type { MatchState, PlayerId } from './state';
import type { MatchEvent } from './events';
import { checkWinner } from './rules';

// Internal helper: mutates only the working copy owned by dispatch.
export function damageHero(state: MatchState, player: PlayerId, amount: number, events: MatchEvent[], checkEnd = true, source?: EntityRef): void {
  const hero = state.players[player].hero;
  const armorAbsorbed = Math.min(hero.armor, amount);
  hero.armor -= armorAbsorbed;
  const healthDamage = amount - armorAbsorbed;
  hero.damage += healthDamage;
  events.push({ type: 'heroDamaged', player, amount, armorAbsorbed, healthDamage, ...(source ? { source: structuredClone(source) } : {}) });
  if (checkEnd) checkWinner(state, events);
}
