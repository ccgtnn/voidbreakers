import type { EntityRef } from '../../effects/index';
import type { MatchState, PlayerId } from '../state';
import type { MatchEvent } from '../events';
import { hasProperty } from '../entities/properties';
import { resolveEntity } from '../entities/resolve';
import { canAttackOnTurn, hasAttacksRemaining } from './validate';
import type { Character } from './validate';

function missedAttack(state: MatchState, entity: Character): boolean {
  if (!hasAttacksRemaining(entity)) return false;
  if (entity.kind === 'hero' || entity.value.summonedOnTurn !== state.turn) return true;
  const player: PlayerId = state.activePlayer === 0 ? 1 : 0;
  const owner = state.players[player];
  const targets: EntityRef[] = [{ kind: 'hero', player }, ...owner.board.map(minion =>
    ({ kind: 'minion' as const, player, instanceId: minion.instanceId }))];
  return targets.some(target => {
    const defender = resolveEntity(state, target);
    return defender && (defender.kind === 'hero' || defender.kind === 'minion')
      && !hasProperty(defender.value, 'stealth') && !hasProperty(defender.value, 'immune')
      && canAttackOnTurn(entity, state.turn, defender.kind);
  });
}

export function thawCharacters(state: MatchState, events: MatchEvent[]): void {
  const player = state.activePlayer;
  const owner = state.players[player];
  for (const entity of [owner.hero, ...owner.board]) {
    const wasFrozen = entity.statuses.some((entry) => entry.status === 'frozen');
    const character: Character = 'instanceId' in entity ? { kind: 'minion', value: entity } : { kind: 'hero', value: entity };
    const skipped = wasFrozen && missedAttack(state, character);
    entity.statuses = entity.statuses.filter((entry) => entry.status !== 'frozen'
      || (entry.appliedOnTurn >= state.turn && !skipped));
    if (wasFrozen && !entity.statuses.some((entry) => entry.status === 'frozen')) {
      const target: EntityRef = 'instanceId' in entity
        ? { kind: 'minion', player, instanceId: entity.instanceId } : { kind: 'hero', player };
      events.push({ type: 'statusLost', target: structuredClone(target), status: 'frozen', reason: 'expired' });
      events.push({ type: 'unfrozen', target });
    }
  }
}
