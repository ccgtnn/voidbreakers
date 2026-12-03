import { DEFAULT_ANIMATION_SPEED } from './animationSpeed';
import { speedDuration } from './animationTiming';
import type { AnimationContext } from './castSteps';
import { computed, shallowReadonly, shallowRef } from 'vue';
import type { MatchEvent, MatchState } from '../../engine/index';
import { buildAnimationQueue, type AnimationItem, type AnimationStep } from './animationQueue';

export function createAnimationPlayback(initial: MatchState, readSpeed: () => number = () => DEFAULT_ANIMATION_SPEED) {
  const shown = shallowRef(initial);
  const step = shallowRef<AnimationStep>();
  const completed = shallowRef<AnimationItem[]>([]);
  const completedSteps = shallowRef<AnimationStep[]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let endTimer: ReturnType<typeof setTimeout> | undefined;
  let after = initial;
  let queue: AnimationStep[] = [];
  let index = 0, deadline = 0;
  const busy = computed(() => step.value !== undefined);
  function finish() {
    clearTimeout(timer); clearTimeout(endTimer); timer = undefined; endTimer = undefined;
    shown.value = after;
    step.value = undefined; completed.value = []; completedSteps.value = [];
    queue = []; deadline = 0;
  }
  function advance() {
    if (step.value) {
      completed.value = [...completed.value, ...step.value.items];
      completedSteps.value = [...completedSteps.value, step.value];
    }
    step.value = queue[index++];
    if (!step.value) { finish(); return; }
    timer = setTimeout(advance, step.value.duration);
  }
  function start(before: MatchState, next: MatchState, events: readonly MatchEvent[], reduced = false, context: AnimationContext = {}) {
    startSteps(before, next, buildAnimationQueue(events, reduced, { ...context, before, after: next }));
  }
  function startSteps(before: MatchState, next: MatchState, steps: AnimationStep[]) {
    clearTimeout(timer); clearTimeout(endTimer);
    after = next;
    shown.value = before; step.value = undefined; completed.value = []; completedSteps.value = [];
    // Snapshot once: adapters and every phase keep this speed until the queue ends.
    const speed = readSpeed();
    queue = steps.map(s => ({ ...s, speed, duration: speedDuration(s.duration, speed),
      items: s.items.map(item => 'delay' in item ? { ...item, delay: speedDuration(item.delay, speed) } : item) }));
    index = 0;
    deadline = Date.now() + queue.reduce((sum, s) => sum + s.duration, 0);
    if (queue.length) endTimer = setTimeout(finish, deadline - Date.now());
    advance();
  }
  function reset(state: MatchState) { after = state; finish(); }
  return { shown: shallowReadonly(shown), step: shallowReadonly(step), completed: shallowReadonly(completed),
    completedSteps: shallowReadonly(completedSteps),
    busy, start, startSteps, skip: finish, reset, remaining: () => Math.max(0, deadline - Date.now()) };
}
