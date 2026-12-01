import { runEffects } from '../../effects/index';
import type { Ability, EffectContext } from '../../effects/index';
import type { MatchState } from '../state';
import type { MatchEvent } from '../events';
import type { CardCatalog } from '../entities/types';
import { createEffectApi } from '../kernel/index';
import { processDeaths } from '../deaths';
import { triggerSources } from './sources';
import { matchTrigger } from './match';

/** One cursor and budget for the whole dispatch, including both turn boundaries. */
export function createTriggerProcessor(state: MatchState, catalog: CardCatalog, events: MatchEvent[]) {
  let cursor = 0, count = 0, limited = false;
  const used = new Set<object>();
  const api = createEffectApi(state, catalog, events, true);
  const execute = (ability: Ability, context: Omit<EffectContext, 'api'>): boolean => {
    if (limited) return false;
    if (count === 200) {
      limited = true;
      events.push({ type: 'triggerLimitReached' });
      return false;
    }
    count++;
    runEffects(ability.effects, { ...context, api });
    return true;
  };
  const drain = () => {
    while (cursor < events.length && !limited) {
      const event = events[cursor++]!;
      const matches = triggerSources(state, catalog).flatMap((entry) => {
        const match = matchTrigger(entry, event);
        return match ? [{ entry, match }] : [];
      });
      for (const { entry, match } of matches) {
        if (entry.silenced() || entry.registered && used.has(entry.registered)) continue;
        if (!execute(entry.ability, { player: entry.source.player, source: entry.source,
          sourceType: entry.sourceType, ...(match.target ? { eventTarget: match.target } : {}) })) break;
        if (entry.registered?.once) {
          used.add(entry.registered);
          entry.remove();
        }
      }
    }
  };
  const settle = () => {
    drain();
    processDeaths(state, events, catalog, execute, drain);
  };
  return { drain, settle };
}
export type TriggerProcessor = ReturnType<typeof createTriggerProcessor>;
