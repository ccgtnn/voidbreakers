import type { MatchState, PlayerId } from './state';
import type { MatchEvent } from './events';
import { getMinionHealth } from './entities/create';
import { getStat } from './stats';
import { checkWinner } from './rules';

export function destroyWeapon(state: MatchState, player: PlayerId, events: MatchEvent[]): void {
  const owner = state.players[player];
  const weapon = owner?.weapon;
  if (!weapon) return;
  owner.weapon = null;
  owner.graveyard.push({ instanceId: weapon.instanceId, cardId: weapon.cardId, stats: weapon.stats,
    ...(weapon.triggers ? { triggers: weapon.triggers } : {}) });
  events.push({ type: 'weaponDestroyed', player, instanceId: weapon.instanceId, cardId: weapon.cardId });
}

/** Remove a whole wave before checking again; future deathrattles can produce another wave. */
export function processDeaths(state: MatchState, events: MatchEvent[]): void {
  while (true) {
    const dead = state.players.flatMap((owner, player) => owner.board
      .filter((minion) => minion.destroyed || getMinionHealth(minion) <= 0)
      .map((minion) => ({ minion, player: player as PlayerId })))
      .sort((a, b) => a.minion.instanceId - b.minion.instanceId);
    let removed = dead.length > 0;
    for (const { minion, player } of dead) {
      const owner = state.players[player];
      owner.board.splice(owner.board.indexOf(minion), 1);
      owner.graveyard.push({ instanceId: minion.instanceId, cardId: minion.cardId, stats: minion.stats });
      for (const name of ['minionsDiedThisTurn', 'minionsDiedThisMatch']) {
        owner.counters[name] = (owner.counters[name] ?? 0) + 1;
      }
      events.push({ type: 'minionDied', player, instanceId: minion.instanceId, cardId: minion.cardId });
    }
    for (const player of [0, 1] as const) {
      const weapon = state.players[player].weapon;
      if (weapon && (weapon.destroyed || getStat(weapon.stats.durability) <= 0)) {
        destroyWeapon(state, player, events);
        removed = true;
      }
    }
    checkWinner(state, events);
    if (!removed) break;
  }
}
