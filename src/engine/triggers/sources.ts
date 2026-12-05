import type { Ability, EffectContext, EntityRef, Zone } from '../../effects/index';
import type { MatchState } from '../state';
import type { CardCatalog, CardInstance, MinionState, RegisteredTrigger, WeaponState } from '../entities/types';

export interface TriggerSource {
  ability: Ability;
  source: EntityRef;
  sourceType: EffectContext['sourceType'];
  order: number;
  registered?: RegisteredTrigger;
  reveal?: () => void;
  remove: () => void;
  silenced: () => boolean;
}

export function triggerSources(state: MatchState, catalog: CardCatalog): TriggerSource[] {
  const result: TriggerSource[] = [];
  for (const player of [0, 1] as const) {
    const owner = state.players[player];
    const add = (value: { triggers?: RegisteredTrigger[] }, source: EntityRef,
      order: number, sourceType: EffectContext['sourceType'], silenced = () => false) => {
      for (const registered of value.triggers ?? []) result.push({
        ability: registered.ability, source, sourceType, order: registered.instanceId ?? order,
        registered, silenced,
        remove: () => { value.triggers = (value.triggers ?? []).filter((entry) => entry !== registered); },
      });
    };
    const card = (value: CardInstance | MinionState | WeaponState, kind: EntityRef['kind'], zone: Zone) => {
      const definition = catalog.get(value.cardId);
      const source: EntityRef = { kind, player, instanceId: value.instanceId, zone };
      const silenced = () => 'statuses' in value && value.statuses.some((entry) => entry.status === 'silenced');
      for (const ability of definition?.abilities ?? []) {
        if (!(ability.trigger.activeIn ?? ['board']).includes(zone)) continue;
        if (zone === 'board' && definition?.type !== 'minion' && definition?.type !== 'weapon') continue;
        result.push({ ability, source, sourceType: definition!.type, order: value.instanceId,
          remove: () => {}, silenced });
      }
      add(value, source, value.instanceId, definition?.type ?? 'minion', silenced);
    };
    for (const minion of owner.board) card(minion, 'minion', 'board');
    if (owner.weapon) card(owner.weapon, 'weapon', 'board');
    for (const zone of ['hand', 'deck'] as const) for (const entry of owner[zone]) card(entry, 'card', zone);
    add(owner, { kind: 'player', player }, 0, 'spell');
    add(owner.hero, { kind: 'hero', player }, 0, 'spell');
  }
  return result.sort((a, b) => a.order - b.order);
}
