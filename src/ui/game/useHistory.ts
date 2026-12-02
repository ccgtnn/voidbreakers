import { shallowReadonly, shallowRef, watch, type Ref } from 'vue';
import type { MatchEvent, MatchState } from '../../engine/index';
import { catalog } from './catalog';
import { heroes, lastEvents, match } from './store';
import { appendHistory, buildHistory, type HistoryEntry } from './history';

export function useHistory(state: Readonly<Ref<MatchState>> = match,
  events: Readonly<Ref<readonly MatchEvent[]>> = lastEvents) {
  const entries = shallowRef<HistoryEntry[]>([]);
  let before = state.value;
  let nextId = 1;
  watch(events, batch => {
    if (!batch.length || batch.some(e => e.type === 'matchStarted')) {
      entries.value = [];
      nextId = 1;
    } else {
      const added = buildHistory(batch, { before, after: state.value, catalog, heroes }, nextId);
      nextId += added.length;
      entries.value = appendHistory(entries.value, added);
    }
    before = state.value;
  }, { flush: 'sync' });
  return shallowReadonly(entries);
}
