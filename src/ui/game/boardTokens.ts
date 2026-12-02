import { computed, onBeforeUnmount, shallowRef, watch } from 'vue';
import { lastEvents } from './store';
import { deathSnapshots } from './feedback';
import type { boardMinion } from './selectors';

type Token = ReturnType<typeof boardMinion>;
export function useBoardTokens(current: () => Token[]) {
  const dead = shallowRef<{ entry: Token; index: number }[]>([]);
  const timers = new Set<ReturnType<typeof setTimeout>>();
  watch(current, (next, previous) => {
    const batch = deathSnapshots(previous, next, lastEvents.value);
    if (!batch.length) return;
    dead.value = [...dead.value, ...batch];
    const timer = setTimeout(() => {
      dead.value = dead.value.filter(item => !batch.includes(item));
      timers.delete(timer);
    }, 1000);
    timers.add(timer);
  }, { flush: 'sync' });
  onBeforeUnmount(() => timers.forEach(clearTimeout));
  return computed(() => {
    const rows = current().map((entry, position) => ({ entry, position, dying: false }));
    for (const { entry, index } of dead.value) rows.splice(index, 0, { entry, position: -1, dying: true });
    return rows;
  });
}
