import type { EffectApi } from '../../effects/index';
import { resolveEntity } from '../entities/resolve';
import { damageHero } from '../damage';
import type { KernelContext } from './context';
import { quantity } from './context';

export function combatOperations({ state, events }: KernelContext): Pick<EffectApi, 'damage' | 'heal' | 'destroy'> {
  return {
    damage(source, target, amount) {
      const entity = resolveEntity(state, target);
      amount = quantity(amount);
      if (!entity || !amount) return;
      if (entity.kind === 'hero') damageHero(state, target.player, amount, events);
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
      const entity = resolveEntity(state, target);
      if (!entity || entity.kind !== 'hero' && entity.kind !== 'minion') return;
      const actual = Math.min(entity.value.damage, quantity(amount));
      entity.value.damage -= actual;
      if (actual) events.push({ type: 'healed', target: structuredClone(target), amount: actual });
    },
    destroy(target) {
      const entity = resolveEntity(state, target);
      if (!entity) return;
      if (entity.kind === 'weapon') {
        state.players[target.player].weapon = null;
        events.push({ type: 'weaponDestroyed', player: target.player,
          instanceId: entity.value.instanceId, cardId: entity.value.cardId });
      } else entity.value.destroyed = true;
    },
  };
}
