import type { CardType, EntityRef } from '../effects/index';
import type { MatchState, PlayerId } from './state';
import type { MatchEvent } from './events';
import { hasProperty } from './entities/properties';
import { checkWinner } from './rules';

// Internal helper: mutates only the working copy owned by dispatch.
export function damageHero(state: MatchState, player: PlayerId, amount: number, events: MatchEvent[], checkEnd = true, source?: EntityRef, sourceType?: CardType): void {
  const hero = state.players[player].hero;
  if (hasProperty(hero, 'immune')) return;
  const armorAbsorbed = Math.min(hero.armor, amount);
  hero.armor -= armorAbsorbed;
  const healthDamage = amount - armorAbsorbed;
  hero.damage += healthDamage;
  events.push({ type: 'heroDamaged', player, amount, armorAbsorbed, healthDamage, ...(source ? { source: structuredClone(source) } : {}), ...(sourceType ? { sourceType } : {}) });
  if (checkEnd) checkWinner(state, events);
}
