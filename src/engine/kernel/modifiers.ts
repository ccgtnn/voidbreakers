import { removeProperty, silenceStatuses } from '../entities/statuses';
import { hasProperty } from '../entities/properties';
import { expiryFor } from '../entities/expiry';
import { sourceType } from '../entities/source';
import type { EffectApi } from '../../effects/index';
import { entityStat, resolveEntity } from '../entities/resolve';
import { getStat } from '../stats';
import { getMinionHealth } from '../entities/create';
import type { KernelContext } from './context';

export function modifierOperations({ state, catalog, events }: KernelContext): Pick<EffectApi,
  'addKeyword' | 'addModifier' | 'addStatus' | 'removeStatus' | 'hasStatus' | 'spellDamage' | 'addTrigger'> {
  return {
    addModifier(target, name, op, value, duration, source) {
      const entity = resolveEntity(state, target);
      if (!entity) return;
      const stat = entityStat(entity, name, catalog, true);
      stat.modifiers.push({ id: `modifier-${state.nextModifierId++}`, op, value,
        duration: structuredClone(duration), source: structuredClone(source), ...expiryFor(state, target.player, duration) });
      if (entity.kind === 'minion' && name === 'health' && op === 'set') entity.value.damage = 0;
    },
    addKeyword(target, keyword, duration, source) {
      const entity = resolveEntity(state, target);
      if (entity?.kind !== 'minion') return;
      const present = hasProperty(entity.value, keyword);
      (entity.value.grantedKeywords ??= []).push({ keyword, duration: structuredClone(duration),
        source: structuredClone(source), ...expiryFor(state, target.player, duration) });
      if (!present && keyword !== 'spellDamage') events.push({ type: 'statusGained', target: structuredClone(target), status: keyword, source: structuredClone(source) });
    },
    addStatus(target, status, duration, source) {
      const entity = resolveEntity(state, target);
      if (entity?.kind !== 'hero' && entity?.kind !== 'minion') return;
      const present = hasProperty(entity.value, status);
      if (status === 'silenced') silenceStatuses(entity.value, target, events);
      entity.value.statuses.push({ status, appliedOnTurn: state.turn, duration: structuredClone(duration), source: structuredClone(source), ...expiryFor(state, target.player, duration) });
      if (!present) events.push({ type: 'statusGained', target: structuredClone(target), status, source: structuredClone(source) });
    },
    removeStatus(target, status) {
      const entity = resolveEntity(state, target);
      if (entity?.kind !== 'hero' && entity?.kind !== 'minion') return;
      removeProperty(entity.value, target, status, 'removed', events);
    },
    hasStatus(target, status) {
      const entity = resolveEntity(state, target);
      return (entity?.kind === 'hero' || entity?.kind === 'minion')
        && hasProperty(entity.value, status);
    },
    spellDamage(player) {
      const owner = state.players[player];
      if (!owner) return 0;
      const bonus = owner.stats.spellDamage ? getStat(owner.stats.spellDamage) : 0;
      return owner.board.filter((minion) => !minion.destroyed && getMinionHealth(minion) > 0)
        .reduce((total, minion) => total + minion.keywords.reduce((amount, keyword) => amount
          + (keyword === 'spellDamage' ? 1 : typeof keyword === 'object' ? keyword.amount : 0), 0)
          + (minion.grantedKeywords ?? []).filter(entry => entry.keyword === 'spellDamage').length
          + (minion.auraKeywords ?? []).filter(entry => entry.keyword === 'spellDamage' && !entry.consumed).length, bonus);
    },
    addTrigger(owner, ability, once, source) {
      const entity = resolveEntity(state, owner);
      if (!entity) return;
      (entity.value.triggers ??= []).push({ ability: structuredClone(ability), once, source: structuredClone(source),
        sourceType: sourceType(state, catalog, source),
        ...(owner.kind === 'player' || owner.kind === 'hero' ? { instanceId: state.nextInstanceId++ } : {}) });
    },
  };
}
