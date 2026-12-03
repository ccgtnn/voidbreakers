import { removeProperty } from '../entities/statuses';
import { getStat } from '../stats';
import { hasProperty } from '../entities/properties';
import type { EffectApi } from '../../effects/index';
import { resolveEntity } from '../entities/resolve';
import { destroyWeapon } from '../deaths';
import { damageHero } from '../damage';
import { invalidateSourceStatusAuras } from '../auras/statuses';
import type { KernelContext } from './context';
import { quantity } from './context';

export function combatOperations({ state, catalog, events, deferWinner, sourceType, lifesteal }: KernelContext): Pick<EffectApi, 'damage' | 'heal' | 'destroy'> {
  const operations: Pick<EffectApi, 'damage' | 'heal' | 'destroy'> = {
    damage(source, target, amount) {
      const entity = resolveEntity(state, target);
      amount = quantity(amount);
      if (!entity || !amount) return;
      if ((entity.kind === 'hero' || entity.kind === 'minion')
          && hasProperty(entity.value, 'immune')) return;
      if (entity.kind !== 'hero' && entity.kind !== 'minion') return;
      if (hasProperty(entity.value, 'divineShield')) {
        removeProperty(entity.value, target, 'divineShield', 'consumed', events);
        events.push({ type: 'shieldPopped', source: structuredClone(source), target: structuredClone(target) });
        return;
      }
      if (entity.kind === 'hero') damageHero(state, target.player, amount, events, !deferWinner, source, sourceType);
      else if (entity.kind === 'minion') {
        const minion = entity.value;
        minion.damage += amount;
        events.push({ type: 'minionDamaged', source: structuredClone(source), target: structuredClone(target), amount, ...(sourceType ? { sourceType } : {}) });
      }
      // Keep attribution for a lethally hit or poisoned defender's simultaneous retaliation.
      const owner = state.players[source.player];
      const weapon = owner.weapon;
      const weaponKeywords = weapon && !weapon.destroyed && getStat(weapon.stats.durability) > 0
        && sourceType !== 'heroPower' ? catalog.get(weapon.cardId)?.keywords ?? [] : [];
      const origin = source.kind === 'minion' && (!source.zone || source.zone === 'board')
        ? owner.board.find((minion) => minion.instanceId === source.instanceId)
        : source.kind === 'hero' ? { ...owner.hero, keywords: weaponKeywords } : undefined;
      if (sourceType !== 'heroPower' && origin && hasProperty(origin, 'poisonous') && entity.kind === 'minion') entity.value.destroyed = true;
      if (entity.kind === 'minion') invalidateSourceStatusAuras(state, entity.value);
      if (sourceType !== 'heroPower' && origin && hasProperty(origin, 'lifesteal')) (lifesteal ?? operations.heal)({ kind: 'hero', player: source.player }, amount);
    },
    heal(target, amount) {
      // A hero with lethal pending damage is still in combat until the deferred death phase.
      const pendingHero = deferWinner && target.kind === 'hero' && target.instanceId === undefined
        && (!target.zone || target.zone === 'board') ? state.players[target.player]?.hero : undefined;
      const entity = resolveEntity(state, target) ?? (pendingHero && !pendingHero.destroyed
        ? { kind: 'hero' as const, value: pendingHero } : undefined);
      if (!entity || entity.kind !== 'hero' && entity.kind !== 'minion') return;
      const actual = Math.min(entity.value.damage, quantity(amount));
      entity.value.damage -= actual;
      if (actual) events.push({ type: 'healed', target: structuredClone(target), amount: actual });
    },
    destroy(target) {
      const entity = resolveEntity(state, target);
      if (!entity) return;
      if (entity.kind === 'weapon') {
        destroyWeapon(state, target.player, events);
      } else entity.value.destroyed = true;
      if (entity.kind === 'minion' || entity.kind === 'weapon') invalidateSourceStatusAuras(state, entity.value);
    },
  };
  return operations;
}
