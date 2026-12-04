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
  let landingHeld = false;
  const speeds = shallowRef(parseAnimationSpeeds(null));
  let after = initial;
  let queue: AnimationStep[] = [];
  let index = 0, deadline = 0;
  let stepDeadline = 0, contactDeadline: number | undefined;
  const pausedAt = shallowRef<number>();
  let generation = 0;
  const paused = computed(() => pausedAt.value !== undefined);
  const busy = computed(() => step.value !== undefined);
  const now = () => pausedAt.value ?? Date.now();
  function clearTimers() {
    generation++;
    clearTimeout(contactTimer); contactTimer = undefined;
    clearTimeout(timer); timer = undefined;
  }
  function finish() {
    clearTimers(); contactDeadline = undefined; contact.value = false;
    stepDeadline = 0; motions.clear(); drained = false; landingHeld = false;
    shown.value = after;
    step.value = undefined; completed.value = []; completedSteps.value = [];
    pausedAt.value = undefined;
    queue = []; deadline = 0;
  }
  function schedule() {
    if (paused.value) return;
    const version = generation;
    if (contactDeadline !== undefined) contactTimer = setTimeout(() => {
      if (version !== generation) return;
      contactTimer = undefined; contactDeadline = undefined; contact.value = true;
    }, Math.max(0, contactDeadline - now()));
    timer = setTimeout(() => {
      if (version !== generation) return;
      timer = undefined; advance();
    }, Math.max(0, stepDeadline - now()));
  }
  function advance() {
    clearTimers();
    if (index < queue.length && motions.size && step.value?.items.some(i => i.kind === 'summon' && i.played)) {
      landingHeld = true;
      return;
    }
    landingHeld = false;
    if (index >= queue.length) {
      drained = true;
      if (!motions.size) finish();
      return;
    }
    if (step.value) {
      completed.value = [...completed.value, ...step.value.items];
      completedSteps.value = [...completedSteps.value, step.value];
    }
    contact.value = false;
    step.value = queue[index++];
    stepDeadline = now() + step.value!.duration;
    contactDeadline = step.value!.kind === 'wave' ? now() + wavePhases(step.value!.duration).contact : undefined;
    schedule();
  }
  function pause() {
    if (!busy.value || pausedAt.value !== undefined) return;
    pausedAt.value = Date.now();
    clearTimers();
  }
  function resume() {
    if (pausedAt.value === undefined) return;
    const elapsed = Date.now() - pausedAt.value;
    deadline += elapsed; stepDeadline += elapsed;
    if (contactDeadline !== undefined) contactDeadline += elapsed;
    pausedAt.value = undefined;
    if (!busy.value) return; // A synchronous visual completion may have released the last motion.
    if (landingHeld) { if (!motions.size) advance(); }
    else if (drained) { if (!motions.size) finish(); }
    else schedule();
  }
  function start(before: MatchState, next: MatchState, events: readonly MatchEvent[], reduced = false, context: AnimationContext = {}) {
    startSteps(before, next, buildAnimationQueue(events, reduced, { ...context, before, after: next }));
  }
  function startSteps(before: MatchState, next: MatchState, steps: AnimationStep[]) {
    clearTimers(); contactDeadline = undefined; contact.value = false;
    motions.clear(); drained = false; landingHeld = false;
    after = next;
    shown.value = before; step.value = undefined; completed.value = []; completedSteps.value = [];
    pausedAt.value = undefined;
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
      if (duration !== undefined) { deadline = Math.max(deadline, now() + duration); return; }
      motions.delete(token);
      if (landingHeld && !motions.size && pausedAt.value === undefined) { advance(); return; }
      if (drained && !motions.size && pausedAt.value === undefined) finish();
    };
  }
  function reset(state: MatchState) { after = state; finish(); }
  return { visibleItems, shown: shallowReadonly(shown), step: shallowReadonly(step), completed: shallowReadonly(completed),
    completedSteps: shallowReadonly(completedSteps),
    speeds: shallowReadonly(speeds), retainMotion, busy, start, startSteps, paused, pause, resume,
    skip: finish, reset, remaining: () => Math.max(0, deadline - now()) };
}
