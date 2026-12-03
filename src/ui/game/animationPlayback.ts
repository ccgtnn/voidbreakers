import type { AnimationContext } from './castSteps';
import { computed, shallowReadonly, shallowRef } from 'vue';
import type { MatchEvent, MatchState } from '../../engine/index';
import { buildAnimationQueue, type AnimationItem, type AnimationStep } from './animationQueue';

export function createAnimationPlayback(initial: MatchState) {
  const shown = shallowRef(initial);
  const step = shallowRef<AnimationStep>();
  const completed = shallowRef<AnimationItem[]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let endTimer: ReturnType<typeof setTimeout> | undefined;
  let after = initial;
  let queue: AnimationStep[] = [];
  let index = 0, deadline = 0;
  const busy = computed(() => step.value !== undefined);
  function finish() {
    clearTimeout(timer); clearTimeout(endTimer); timer = undefined; endTimer = undefined;
    shown.value = after;
    step.value = undefined; completed.value = [];
    queue = []; deadline = 0;
  }
  function advance() {
    if (step.value) completed.value = [...completed.value, ...step.value.items];
    step.value = queue[index++];
    if (!step.value) { finish(); return; }
    timer = setTimeout(advance, step.value.duration);
  }
  function start(before: MatchState, next: MatchState, events: readonly MatchEvent[], reduced = false, context: AnimationContext = {}) {
    clearTimeout(timer); clearTimeout(endTimer);
    after = next;
    shown.value = before; step.value = undefined; completed.value = [];
    queue = buildAnimationQueue(events, reduced, { ...context, before, after: next }); index = 0;
    deadline = Date.now() + queue.reduce((sum, s) => sum + s.duration, 0);
    if (queue.length) endTimer = setTimeout(finish, deadline - Date.now());
    advance();
  }
  function reset(state: MatchState) { after = state; finish(); }
  return { shown: shallowReadonly(shown), step: shallowReadonly(step), completed: shallowReadonly(completed),
    busy, start, skip: finish, reset, remaining: () => Math.max(0, deadline - Date.now()) };
}
