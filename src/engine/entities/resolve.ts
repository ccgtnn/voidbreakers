import type { EntityRef, StatName, Zone } from '../../effects/index';
import { BALANCE } from '../../shared/index';
import { getHeroHealth } from '../state';
import type { HeroState, MatchState, PlayerState } from '../state';
import { createStat, getStat } from '../stats';
import type { Stat } from '../stats';
import { getMinionHealth } from './create';
import type { CardCatalog, CardInstance, MinionState, WeaponState } from './types';

export type ResolvedEntity =
  | { kind: 'minion'; value: MinionState; ref: EntityRef }
  | { kind: 'hero'; value: HeroState; ref: EntityRef }
  | { kind: 'weapon'; value: WeaponState; ref: EntityRef }
  | { kind: 'player'; value: PlayerState; ref: EntityRef }
  | { kind: 'card'; value: CardInstance; ref: EntityRef };

export function sameEntity(a: EntityRef, b: EntityRef): boolean {
  return a.kind === b.kind && a.player === b.player && a.instanceId === b.instanceId;
}

export function resolveEntity(state: MatchState, ref: EntityRef): ResolvedEntity | undefined {
  const owner = state.players[ref.player];
  if (!owner) return;
  if (ref.kind === 'card') {
    const zones: Zone[] = ref.zone ? [ref.zone] : ['hand', 'deck', 'graveyard', 'secret'];
    for (const zone of zones) {
      if (zone === 'board') continue;
      const cards = zone === 'secret' ? owner.secrets ?? [] : owner[zone];
      const value = cards.find((card) => card.instanceId === ref.instanceId && !card.destroyed);
      if (value) return { kind: 'card', value, ref: { ...ref, zone } };
    }
    return;
  }
  if (ref.zone && ref.zone !== 'board') return;
  if (ref.kind === 'minion') {
    const value = owner.board.find((minion) => minion.instanceId === ref.instanceId);
    if (value && !value.destroyed && getMinionHealth(value) > 0) return { kind: 'minion', value, ref };
  } else if (ref.kind === 'weapon') {
    const value = owner.weapon;
    if (value && value.instanceId === ref.instanceId && !value.destroyed) return { kind: 'weapon', value, ref };
  } else if (ref.instanceId === undefined && ref.kind === 'hero') {
    if (!owner.hero.destroyed && getHeroHealth(owner.hero) > 0) return { kind: 'hero', value: owner.hero, ref };
  } else if (ref.instanceId === undefined && ref.kind === 'player' && !owner.destroyed) {
    return { kind: 'player', value: owner, ref };
  }
}

function baseValue(entity: ResolvedEntity, stat: StatName, catalog: CardCatalog): number {
  if (entity.kind === 'player' && stat === 'maxSecrets') return BALANCE.secretSlots;
  if (entity.kind === 'player' && stat === 'spellAndHeroPowerMultiplier') return 1;
  if (!('cardId' in entity.value)) return 0;
  const card = catalog.get(entity.value.cardId);
  if (!card) return 0;
  const values = { cost: card.cost, attack: card.attack, health: card.health, durability: card.durability };
  return stat in values ? values[stat as keyof typeof values] ?? 0 : 0;
}

/** Missing card stats stay lazy; reads must never mutate the state. */
export function entityStat(entity: ResolvedEntity, name: StatName, catalog: CardCatalog, create = false): Stat {
  if (entity.kind === 'hero' && name === 'health') return entity.value.maxHealth;
  const existing = entity.value.stats[name];
  if (existing) return existing;
  const stat = createStat(baseValue(entity, name, catalog));
  if (create) entity.value.stats[name] = stat;
  return stat;
}

export function readEntityStat(entity: ResolvedEntity, name: StatName, catalog: CardCatalog): number {
  return getStat(entityStat(entity, name, catalog));
}
