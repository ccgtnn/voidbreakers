import { hasProperty } from '../entities/properties';
import type { EntityRef } from '../../effects/index';
import type { MatchState, PlayerId } from '../state';
import { resolveEntity } from '../entities/resolve';
import type { HeroState } from '../state';
import type { MinionState } from '../entities/types';
import { getStat } from '../stats';

export interface AttackAction {
  type: 'attack';
  player: PlayerId;
  attacker: EntityRef;
  defender: EntityRef;
}
export type Character = { kind: 'hero'; value: HeroState } | { kind: 'minion'; value: MinionState };
export const hasStatus = (entity: Character, status: string): boolean =>
  entity.value.statuses.some((entry) => entry.status === status);
export function attackValue(state: MatchState, entity: Character, player: PlayerId): number {
  const weapon = state.players[player].weapon;
  return getStat(entity.value.stats.attack) + (entity.kind === 'hero' && weapon && !weapon.destroyed
    && getStat(weapon.stats.durability) > 0 ? getStat(weapon.stats.attack) : 0);
}
export function validateAttack(state: MatchState, action: AttackAction): string | undefined {
  const { player, attacker: from, defender: to } = action;
  if (player !== state.activePlayer) return 'Only the active player can attack';
  if (from.player !== player || to.player !== (player === 0 ? 1 : 0)) return 'Invalid combat owners';
  const attacker = resolveEntity(state, from), defender = resolveEntity(state, to);
  if (!attacker || (attacker.kind !== 'hero' && attacker.kind !== 'minion')
      || !defender || (defender.kind !== 'hero' && defender.kind !== 'minion')) return 'Invalid combat characters';
  if (attackValue(state, attacker, player) <= 0) return 'Attacker has no attack';
  if (hasStatus(attacker, 'frozen') || hasStatus(attacker, 'dormant')) return 'Attacker cannot attack';
  if (hasProperty(defender.value, 'stealth')) return 'Defender is stealthed';
  const limit = attacker.kind === 'minion' && hasProperty(attacker.value, 'windfury') ? 2 : 1;
  if (attacker.value.attacksThisTurn >= limit) return 'No attacks remaining';
  if (attacker.kind === 'minion' && attacker.value.summonedOnTurn === state.turn
      && !hasProperty(attacker.value, 'charge')
      && !(hasProperty(attacker.value, 'rush') && defender.kind === 'minion')) return 'Summoning sickness';
  const taunts = state.players[to.player].board.filter((minion) => {
    const entity = resolveEntity(state, { kind: 'minion', player: to.player, instanceId: minion.instanceId });
    return entity?.kind === 'minion' && hasProperty(minion, 'taunt') && !hasProperty(entity.value, 'stealth');
  });
  if (taunts.length && (defender.kind !== 'minion' || !taunts.includes(defender.value))) return 'Must attack taunt';
}
