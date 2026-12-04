import { wavePhases } from './wavePhases';
import { groupSpeed, parseAnimationSpeeds, type AnimationSpeeds } from './animationSpeed';
import { STEP_GROUP } from './animationGroups';
import { botRevealPhases } from './botCardReveal';
import { speedDuration } from './animationTiming';
import type { AnimationContext } from './castSteps';
import { computed, shallowReadonly, shallowRef } from 'vue';
import type { MatchEvent, MatchState } from '../../engine/index';
import { buildAnimationQueue, type AnimationItem, type AnimationStep } from './animationQueue';

export function createAnimationPlayback(initial: MatchState, readSpeeds: () => AnimationSpeeds = () => parseAnimationSpeeds(null)) {
  const shown = shallowRef(initial);
  const step = shallowRef<AnimationStep>();
  const contact = shallowRef(false);
  const visibleItems = computed(() => step.value?.items.filter(item =>
    step.value?.kind !== 'wave' || contact.value || item.kind === 'wave') ?? []);
  let contactTimer: ReturnType<typeof setTimeout> | undefined;
  const completed = shallowRef<AnimationItem[]>([]);
  const completedSteps = shallowRef<AnimationStep[]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const motions = new Set<symbol>();
  let drained = false;
  const speeds = shallowRef(parseAnimationSpeeds(null));
  let after = initial;
  let queue: AnimationStep[] = [];
  let index = 0, deadline = 0;
  const busy = computed(() => step.value !== undefined);
  function finish() {
    clearTimeout(contactTimer); contactTimer = undefined; contact.value = false;
    clearTimeout(timer); timer = undefined; motions.clear(); drained = false;
    shown.value = after;
    step.value = undefined; completed.value = []; completedSteps.value = [];
    queue = []; deadline = 0;
  }
  function advance() {
    if (index >= queue.length) {
      drained = true;
      if (!motions.size) finish();
      return;
    }
    if (step.value) {
      completed.value = [...completed.value, ...step.value.items];
      completedSteps.value = [...completedSteps.value, step.value];
    }
    clearTimeout(contactTimer); contactTimer = undefined; contact.value = false;
    step.value = queue[index++];
    if (step.value!.kind === 'wave') contactTimer = setTimeout(() => {
      contactTimer = undefined; contact.value = true;
    }, wavePhases(step.value!.duration).contact);
    timer = setTimeout(advance, step.value!.duration);
  }
  function start(before: MatchState, next: MatchState, events: readonly MatchEvent[], reduced = false, context: AnimationContext = {}) {
    startSteps(before, next, buildAnimationQueue(events, reduced, { ...context, before, after: next }));
  }
  function startSteps(before: MatchState, next: MatchState, steps: AnimationStep[]) {
    clearTimeout(contactTimer); contactTimer = undefined; contact.value = false;
    clearTimeout(timer); motions.clear(); drained = false;
    after = next;
    shown.value = before; step.value = undefined; completed.value = []; completedSteps.value = [];
    // Snapshot once: adapters and every phase keep this speed until the queue ends.
    speeds.value = parseAnimationSpeeds(readSpeeds());
    queue = steps.map(s => {
      const speed = groupSpeed(speeds.value, STEP_GROUP[s.kind]);
      // Bot reading time is already real time; only its transitions scale.
      const duration = s.botReveal ? botRevealPhases(s.botReveal.reduced, speed).duration : speedDuration(s.duration, speed);
      return { ...s, speed, duration,
        items: s.items.map(item => 'delay' in item ? { ...item, delay: speedDuration(item.delay, speed) } : item) };
    });
    index = 0;
    deadline = Date.now() + queue.reduce((sum, s) => sum + s.duration, 0);
    advance();
  }
  // Register before nextTick so the last phase cannot finish before FLIP measures layout.
  function retainMotion() {
    const token = Symbol();
    motions.add(token);
    return (duration?: number) => {
      if (!motions.has(token)) return;
      if (duration !== undefined) { deadline = Math.max(deadline, Date.now() + duration); return; }
      motions.delete(token);
      if (drained && !motions.size) finish();
    };
  }
  function reset(state: MatchState) { after = state; finish(); }
  return { visibleItems, shown: shallowReadonly(shown), step: shallowReadonly(step), completed: shallowReadonly(completed),
    completedSteps: shallowReadonly(completedSteps),
    speeds: shallowReadonly(speeds), retainMotion, busy, start, startSteps, skip: finish, reset, remaining: () => Math.max(0, deadline - Date.now()) };
}
