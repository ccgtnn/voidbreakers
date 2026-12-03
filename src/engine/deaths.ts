import { refreshAuras } from './auras/index';
import type { Ability, EffectContext } from '../effects/index';
import type { CardCatalog } from './entities/types';
import type { MatchState, PlayerId } from './state';
import type { MatchEvent } from './events';
import { getMinionHealth } from './entities/create';
import { hasProperty } from './entities/properties';
import { summonMinion } from './entities/summon';
import { rebornPosition } from './reborn';
import { getStat } from './stats';
import { checkWinner } from './rules';

export type WeaponDestroyed = Extract<MatchEvent, { type: 'weaponDestroyed' }>;

export function destroyWeapon(state: MatchState, player: PlayerId, events: MatchEvent[]): WeaponDestroyed | undefined {
  const owner = state.players[player];
  const weapon = owner?.weapon;
  if (!weapon) return;
  owner.weapon = null;
  owner.graveyard.push({ instanceId: weapon.instanceId, cardId: weapon.cardId, stats: weapon.stats,
    ...(weapon.triggers ? { triggers: weapon.triggers } : {}) });
  const event: WeaponDestroyed = { type: 'weaponDestroyed', player, instanceId: weapon.instanceId, cardId: weapon.cardId };
  events.push(event);
  return event;
}

/** Remove the whole wave, execute its deathrattles, drain triggers, then repeat. */
export function processDeaths(state: MatchState, events: MatchEvent[], catalog: CardCatalog,
  execute: (ability: Ability, context: Omit<EffectContext, 'api'>, cause: MatchEvent) => boolean, drain: () => void,
  weaponDeathrattle: (event: WeaponDestroyed) => void, deferWinner = false,
  refresh = () => refreshAuras(state, catalog, events)): void {
  while (true) {
    drain();
    const dead = state.players.flatMap((owner, player) => owner.board
      .filter((minion) => minion.destroyed || getMinionHealth(minion) <= 0)
      .map((minion) => ({ minion, event: { type: 'minionDied' as const, player: player as PlayerId,
        instanceId: minion.instanceId, cardId: minion.cardId } })))
      .sort((a, b) => a.minion.instanceId - b.minion.instanceId);
    const weapons: WeaponDestroyed[] = [];
    const reborn = dead.filter(({ minion }) => hasProperty(minion, 'reborn') && !hasProperty(minion, 'silenced'));
    const positions = reborn.length ? state.players.map(owner => owner.board.map(minion => minion.instanceId)) : [];
    let removed = dead.length > 0;
    for (const { minion, event } of dead) {
      const owner = state.players[event.player];
      owner.board.splice(owner.board.indexOf(minion), 1);
      owner.graveyard.push({ instanceId: minion.instanceId, cardId: minion.cardId, stats: minion.stats });
      for (const name of ['minionsDiedThisTurn', 'minionsDiedThisMatch']) {
        owner.counters[name] = (owner.counters[name] ?? 0) + 1;
      }
      events.push(event);
    }
    for (const player of [0, 1] as const) {
      const weapon = state.players[player].weapon;
      if (weapon && (weapon.destroyed || getStat(weapon.stats.durability) <= 0)) {
        weapons.push(destroyWeapon(state, player, events)!);
        removed = true;
      }
    }
    if (removed) refresh();
    const rattles = dead.map(({ minion, event }) => ({ instanceId: minion.instanceId, run: () => {
      const { player } = event;
      if (minion.statuses.some((entry) => entry.status === 'silenced')) return;
      const source = { kind: 'minion' as const, player, instanceId: minion.instanceId, zone: 'board' as const };
      const abilities = [
        ...(catalog.get(minion.cardId)?.abilities ?? []).map((ability) => ({ ability, source, sourceType: 'minion' as const })),
        ...minion.triggers,
      ];
      for (const { ability, source: origin, sourceType } of abilities) {
        if (ability.trigger.on !== 'deathrattle') continue;
        execute(ability, { player, source: origin, sourceType }, event);
      }
    } }));
    rattles.push(...weapons.map(event => ({ instanceId: event.instanceId, run: () => weaponDeathrattle(event) })));
    for (const entry of rattles.sort((a, b) => a.instanceId - b.instanceId)) entry.run();
    if (reborn.length) drain();
    const returned = new Map<number, number>();
    for (const { minion, event } of reborn) {
      const board = state.players[event.player].board;
      const position = rebornPosition(positions[event.player]!, minion.instanceId, board, returned);
      const fresh = summonMinion(state, catalog, events, event.player, minion.cardId, position, unit => {
        unit.keywords = unit.keywords.filter(keyword => keyword !== 'reborn');
        unit.damage = Math.max(0, getStat(unit.stats.health) - 1);
      });
      if (fresh) returned.set(minion.instanceId, fresh.instanceId);
    }
    if (!removed) break;
  }
  if (!deferWinner) checkWinner(state, events);
}
