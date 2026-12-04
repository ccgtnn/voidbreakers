import { removeProperty } from '../entities/statuses';
import { getStat } from '../stats';
import { hasProperty } from '../entities/properties';
import type { EffectApi, EntityRef, HealingOrigin } from '../../effects/index';
import { resolveEntity } from '../entities/resolve';
import { destroyWeapon } from '../deaths';
import { damageHero } from '../damage';
import { invalidateSourceAuras } from '../auras/statuses';
import type { KernelContext } from './context';
import { quantity } from './context';

export function combatOperations({ state, catalog, events, deferWinner, sourceType, lifesteal }: KernelContext,
  spellDamage: EffectApi['spellDamage']): Pick<EffectApi, 'damage' | 'heal' | 'destroy'> {
  const healingTarget = (target: EntityRef) => {
    const pendingHero = deferWinner && target.kind === 'hero' && target.instanceId === undefined
      && (!target.zone || target.zone === 'board') ? state.players[target.player]?.hero : undefined;
    return resolveEntity(state, target) ?? (pendingHero && !pendingHero.destroyed
      ? { kind: 'hero' as const, value: pendingHero } : undefined);
  };
  const hit = (source: EntityRef, target: EntityRef, amount: number, damageType = sourceType,
    allowLifesteal = true, pendingHero = false): void => {
    const entity = pendingHero ? healingTarget(target) : resolveEntity(state, target);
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
    if (entity.kind === 'hero') damageHero(state, target.player, amount, events, !deferWinner, source, damageType);
    else if (entity.kind === 'minion') {
      const minion = entity.value;
      minion.damage += amount;
      events.push({ type: 'minionDamaged', source: structuredClone(source), target: structuredClone(target), amount, ...(damageType ? { sourceType: damageType } : {}) });
    }
    // Keep attribution for a lethally hit or poisoned defender's simultaneous retaliation.
    const owner = state.players[source.player];
    const weapon = owner.weapon;
    const weaponKeywords = weapon && !weapon.destroyed && getStat(weapon.stats.durability) > 0
      && damageType !== 'heroPower' ? catalog.get(weapon.cardId)?.keywords ?? [] : [];
    const origin = source.kind === 'minion' && (!source.zone || source.zone === 'board')
      ? owner.board.find((minion) => minion.instanceId === source.instanceId)
      : source.kind === 'hero' ? { ...owner.hero, keywords: weaponKeywords } : undefined;
    if (damageType !== 'heroPower' && origin && hasProperty(origin, 'poisonous') && entity.kind === 'minion') entity.value.destroyed = true;
    if (entity.kind === 'minion') invalidateSourceAuras(state, entity.value);
    if (allowLifesteal && damageType !== 'heroPower' && origin && hasProperty(origin, 'lifesteal')) {
      const healing: HealingOrigin = { player: source.player, source, lifesteal: true,
        sourceType: damageType ?? (source.kind === 'minion' ? 'minion' : 'weapon') };
      (lifesteal ?? operations.heal)({ kind: 'hero', player: source.player }, amount, healing);
    }
  };
  const operations: Pick<EffectApi, 'damage' | 'heal' | 'destroy'> = {
    damage: (source, target, amount) => hit(source, target, amount),
    heal(targets, amount, origin) {
      const stat = origin && state.players[origin.player]?.stats.healingToDamage;
      const convert = stat !== undefined && getStat(stat) > 0;
      // One snapshot per effect, before missing-health caps or any individual hit.
      amount = quantity(amount + (convert && origin?.sourceType === 'spell' && !origin.lifesteal
        ? spellDamage(origin.player) : 0));
      for (const target of 'kind' in targets ? [targets] : targets) {
        if (convert && origin) {
          hit(origin.source, target, amount, origin.sourceType, !origin.lifesteal, true);
          continue;
        }
        const entity = healingTarget(target);
        if (!entity || entity.kind !== 'hero' && entity.kind !== 'minion') continue;
        const actual = Math.min(entity.value.damage, amount);
        entity.value.damage -= actual;
        if (actual) events.push({ type: 'healed', target: structuredClone(target), amount: actual });
      }
    },
    destroy(target) {
      const entity = resolveEntity(state, target);
      if (!entity) return;
      if (entity.kind === 'weapon') {
        destroyWeapon(state, target.player, events);
      } else entity.value.destroyed = true;
      if (entity.kind === 'minion' || entity.kind === 'weapon') invalidateSourceAuras(state, entity.value);
    },
  };
  return operations;
}
