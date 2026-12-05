import { refreshAuras } from '../auras/index';
import { runEffects } from '../../effects/index';
import type { Ability, EffectContext } from '../../effects/index';
import type { MatchState } from '../state';
import type { MatchEvent } from '../events';
import type { CardCatalog } from '../entities/types';
import { createEffectApi } from '../kernel/index';
import { processDeaths } from '../deaths';
import type { WeaponDestroyed } from '../deaths';
import { triggerSources } from './sources';
import { matchTrigger } from './match';
import { trackDamageDeath } from './damage-death';
import { secretSources } from '../secrets';

/** One cursor and budget for the whole dispatch, including both turn boundaries. */
export function createTriggerProcessor(state: MatchState, catalog: CardCatalog, events: MatchEvent[]) {
  let cursor = 0, count = 0, limited = false;
  const used = new Set<object>();
  let damageDeath: ReturnType<typeof trackDamageDeath> | undefined;
  const updateAuras = () => refreshAuras(state, catalog, events);
  const refresh = (related = false) => {
    if (damageDeath) damageDeath.refresh(updateAuras, related);
    else updateAuras();
  };
  const execute = (ability: Ability, context: Omit<EffectContext, 'api'>, cause: MatchEvent, before?: () => void): boolean => {
    if (limited) return false;
    if (count === 200) {
      limited = true;
      events.push({ type: 'triggerLimitReached' });
      return false;
    }
    count++;
    before?.();
    const api = createEffectApi(state, catalog, events, true,
      context.sourceType === 'heroPower' ? { sourceType: 'heroPower' } : {});
    const start = events.length;
    const related = damageDeath?.relatedToHit(cause) ?? false;
    damageDeath?.record(start, false);
    runEffects(ability.effects, { ...context, api });
    damageDeath?.record(start, related);
    refresh(related);
    return true;
  };
  const handledWeapons = new Set<WeaponDestroyed>();
  const weaponDeathrattle = (event: WeaponDestroyed) => {
    if (handledWeapons.has(event)) return;
    handledWeapons.add(event);
    const card = state.players[event.player].graveyard.find((entry) => entry.instanceId === event.instanceId);
    const source = { kind: 'weapon' as const, player: event.player, instanceId: event.instanceId, zone: 'board' as const };
    const abilities = [
      ...(catalog.get(event.cardId)?.abilities ?? []).map((ability) => ({ ability, source, sourceType: 'weapon' as const })),
      ...(card?.triggers ?? []),
    ];
    for (const entry of abilities) {
      if (entry.ability.trigger.on === 'deathrattle') execute(entry.ability, {
        player: event.player, source: entry.source, sourceType: entry.sourceType,
      }, event);
    }
  };
  const drain = (cause?: MatchEvent) => {
    refresh(cause !== undefined && damageDeath?.relatedToHit(cause));
    while (cursor < events.length && !limited) {
      const event = events[cursor++]!;
      if (event.type === 'weaponDestroyed') weaponDeathrattle(event);
      const ordinary = triggerSources(state, catalog), secrets = secretSources(state, catalog, events);
      // Proposed-attack secrets precede ordinary pre-attack effects; deaths still wait for settle.
      const sources = event.type === 'attackDeclared' ? [...secrets, ...ordinary] : [...ordinary, ...secrets];
      const matches = sources.flatMap((entry) => {
        const match = matchTrigger(entry, event, state, catalog);
        return match ? [{ entry, match }] : [];
      });
      for (const { entry, match } of matches) {
        if (entry.silenced() || entry.registered && used.has(entry.registered)) continue;
        if (event.type === 'attackDeclared') {
          const source = entry.source, owner = state.players[source.player];
          if (source.kind === 'weapon' && owner.weapon?.instanceId !== source.instanceId
              || source.kind === 'minion' && !owner.board.some(unit => unit.instanceId === source.instanceId)) continue;
        }
        if (!execute(entry.ability, { player: entry.source.player, source: entry.registered?.source ?? entry.source,
          sourceType: entry.registered?.sourceType ?? entry.sourceType, ...(match.target ? { eventTarget: match.target } : {}) }, event, entry.reveal)) break;
        if (entry.registered?.once) {
          used.add(entry.registered);
          entry.remove();
        }
      }
    }
    refresh();
  };
  const settle = () => {
    drain();
    processDeaths(state, events, catalog, execute, drain, weaponDeathrattle);
  };
  const resolveDamageDeath: NonNullable<EffectContext['resolveDamageDeath']> = (target, hit) => {
    const start = events.length;
    const resolution = trackDamageDeath(state, events);
    hit();
    const damage = events[start];
    if (damage?.type !== 'minionDamaged' || damage.target.player !== target.player
        || damage.target.instanceId !== target.instanceId) return false;
    resolution.record(start, true);
    damageDeath = resolution;
    try {
      let cause: MatchEvent | undefined = damage;
      processDeaths(state, events, catalog, execute, () => {
        drain(cause);
        cause = undefined;
      }, weaponDeathrattle, true, refresh);
      return resolution.killed(target, start + 1);
    } finally {
      damageDeath = undefined;
    }
  };
  return { drain, settle, resolveDamageDeath };
}
export type TriggerProcessor = ReturnType<typeof createTriggerProcessor>;
