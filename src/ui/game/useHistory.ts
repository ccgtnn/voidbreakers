import { ref, shallowReadonly, shallowRef, watch, type Ref } from 'vue';
import type { MatchEvent, MatchState } from '../../engine/index';
import { catalog } from './catalog';
import { animationBusy, heroes, lastEvents, match } from './store';
import { appendHistory, buildHistory, type HistoryEntry } from './history';

export function useHistory(state: Readonly<Ref<MatchState>> = match,
  events: Readonly<Ref<readonly MatchEvent[]>> = lastEvents,
  busy: Readonly<Ref<boolean>> = state === match ? animationBusy : ref(false)) {
  const entries = shallowRef<HistoryEntry[]>([]);
  let before = state.value;
  let nextId = 1;
  let pending: HistoryEntry[] = [];
  function publish() {
    if (busy.value || !pending.length) return;
    entries.value = appendHistory(entries.value, pending);
    pending = [];
  }
  watch(busy, publish, { flush: 'sync' });
  watch(events, batch => {
    if (!batch.length || batch.some(e => e.type === 'matchStarted')) {
      entries.value = [];
      pending = [];
      nextId = 1;
    } else {
      const added = buildHistory(batch, { before, after: state.value, catalog, heroes }, nextId);
      nextId += added.length;
      pending.push(...added);
      publish();
    }
    before = state.value;
  }, { flush: 'sync' });
  return shallowReadonly(entries);
}
