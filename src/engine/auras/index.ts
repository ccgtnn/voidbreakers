import { evaluateValue, resolveAuraTargets } from '../../effects/index';
import type { EffectContext, EntityRef } from '../../effects/index';
import type { MatchEvent } from '../events';
import type { MatchState } from '../state';
import type { CardCatalog } from '../entities/types';
import { statCollections } from '../entities/collections';
import { expireSources } from '../entities/expiry';
import { getMinionHealth } from '../entities/create';
import { entityStat, resolveEntity } from '../entities/resolve';
import { createEffectApi } from '../kernel/index';
import { getStat } from '../stats';

/** Rebuild, never incrementally stack. Stable IDs do not consume the ordinary modifier sequence. */
export function refreshAuras(state: MatchState, catalog: CardCatalog, events: MatchEvent[] = []): void {
  const collections = statCollections(state);
  expireSources(state, events, collections);
  const apply: (() => void)[] = [];
  const sources = state.players.flatMap((owner, player) => [
    ...owner.board.filter((minion) => !minion.destroyed && getMinionHealth(minion) > 0
      && !minion.statuses.some((entry) => entry.status === 'silenced'))
      .map((value) => ({ value, source: { kind: 'minion', player, instanceId: value.instanceId, zone: 'board' } as EntityRef })),
    ...(owner.weapon && !owner.weapon.destroyed && getStat(owner.weapon.stats.durability) > 0
      ? [{ value: owner.weapon, source: { kind: 'weapon', player, instanceId: owner.weapon.instanceId, zone: 'board' } as EntityRef }] : []),
  ]).sort((a, b) => a.value.instanceId - b.value.instanceId);
  let api: ReturnType<typeof createEffectApi> | undefined;
  for (const { value, source } of sources) {
    const definition = catalog.get(value.cardId);
    if (!definition?.auras.length) continue;
    api ??= createEffectApi(state, catalog, [], true);
    const context: EffectContext = { api, player: source.player, source, sourceType: definition.type };
    definition.auras.forEach((aura, index) => {
      if (aura.condition === 'whileDamaged' && (!('damage' in value) || value.damage <= 0)) return;
      if (aura.condition === 'opponentTurn' && state.activePlayer === source.player) return;
      const amount = aura.value !== undefined ? evaluateValue(aura.value, context) : 0;
      for (const target of resolveAuraTargets(aura, context)) {
        const entity = resolveEntity(state, target);
        if (!entity) continue;
        if (aura.status !== undefined) {
          if (entity.kind === 'hero' || entity.kind === 'minion') {
            const entry = { id: `aura-${value.instanceId}-${index}`, status: aura.status };
            apply.push(() => (entity.value.auraStatuses ??= []).push(entry));
          }
          continue;
        }
        if (aura.keyword !== undefined) {
          if (entity.kind === 'minion') {
            const id = `aura-${value.instanceId}-${index}`;
            const previous = entity.value.auraKeywords?.find(entry => entry.id === id);
            const entry = previous ?? { id, keyword: aura.keyword };
            apply.push(() => (entity.value.auraKeywords ??= []).push(entry));
          }
          continue;
        }
        const stat = entityStat(entity, aura.stat, catalog, true);
        apply.push(() => stat.modifiers.push({
          id: `aura-${value.instanceId}-${index}-${target.kind}-${target.player}-${target.instanceId ?? ''}`,
          source: { ...source }, op: aura.op, value: amount, duration: 'permanent', aura: true,
        }));
      }
    });
  }
  // Select sources, targets and values with the old auras still intact, then replace atomically.
  for (const { stats } of collections) {
    for (const stat of stats) if (stat.modifiers.length) stat.modifiers = stat.modifiers.filter((entry) => !entry.aura);
  }
  for (const owner of state.players) {
    for (const entity of [owner.hero, ...owner.board]) if (entity.auraStatuses) entity.auraStatuses = [];
    for (const minion of owner.board) if (minion.auraKeywords) minion.auraKeywords = [];
  }
  for (const add of apply) add();
}
