import type { EffectApi } from '../../effects/index';
import { resolveEntity } from '../entities/resolve';
import { destroyWeapon } from '../deaths';
import { damageHero } from '../damage';
import type { KernelContext } from './context';
import { quantity } from './context';

export function combatOperations({ state, events, deferWinner }: KernelContext): Pick<EffectApi, 'damage' | 'heal' | 'destroy'> {
  return {
    damage(source, target, amount) {
      const entity = resolveEntity(state, target);
      amount = quantity(amount);
      if (!entity || !amount) return;
      if ((entity.kind === 'hero' || entity.kind === 'minion')
          && entity.value.statuses.some((entry) => entry.status === 'immune')) return;
      if (entity.kind === 'hero') damageHero(state, target.player, amount, events, !deferWinner, source);
      else if (entity.kind === 'minion') {
        const minion = entity.value;
        if (minion.keywords.includes('divineShield')) {
          minion.keywords = minion.keywords.filter((keyword) => keyword !== 'divineShield');
          events.push({ type: 'shieldPopped', source: structuredClone(source), target: structuredClone(target) });
        } else {
          minion.damage += amount;
          events.push({ type: 'minionDamaged', source: structuredClone(source), target: structuredClone(target), amount });
        }
      }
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
    },
  };
}
