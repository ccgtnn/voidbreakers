import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { buildAnimationQueue, type AnimationStep } from '../../src/ui/game/animationQueue';
import { play, ready, summon } from './animationFixture';
import { uniformSpeeds } from './speedFixture';

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(0); });
afterEach(() => {
  expect(vi.getTimerCount()).toBe(0);
  vi.restoreAllMocks(); vi.useRealTimers();
});
function fixture(wave = false) {
  const before = ready();
  for (let i = 0; i < 3; i++) summon(before, 1, 'neutral-18');
  const result = play(before, 'mage-14');
  const source = buildAnimationQueue(result.events);
  expect(source[0]?.kind).toBe('wave');
  const steps: AnimationStep[] = wave ? source : [
    { kind: 'impact', items: source[0]!.items.filter(i => i.kind === 'impact'), duration: 100 },
    { kind: 'move', items: [], duration: 200 },
  ];
  let settings = uniformSpeeds(1);
  const playback = createAnimationPlayback(before, () => settings);
  playback.startSteps(before, result.state, steps);
  return { before, after: result.state, playback, steps, slow: () => { settings = uniformSpeeds(.1); } };
}

it('freezes a middle step, completed effects, shown and speeds, then uses only the remainder', () => {
  const { before, after, playback: p, slow } = fixture();
  vi.advanceTimersByTime(140);
  const step = p.step.value, completed = p.completed.value, completedSteps = p.completedSteps.value, speeds = p.speeds.value;
  expect(completed).toHaveLength(3);
  p.pause(); slow();
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(5000);
  expect(p.step.value).toBe(step);
  expect(p.completed.value).toBe(completed);
  expect(p.completedSteps.value).toBe(completedSteps);
  expect(p.shown.value).toBe(before);
  expect(p.speeds.value).toBe(speeds);
  expect(p.busy.value).toBe(true);
  expect(p.remaining()).toBe(160);
  p.resume();
  vi.advanceTimersByTime(159);
  expect(p.step.value).toBe(step);
  vi.advanceTimersByTime(1);
  expect(p.shown.value).toBe(after);
  expect(p.busy.value).toBe(false);
});

it.each([120, 350])('freezes wave before/after contact at %i ms', elapsed => {
  const { playback: p } = fixture(true);
  vi.advanceTimersByTime(elapsed);
  const visible = p.visibleItems.value;
  expect(visible.some(i => i.kind === 'impact')).toBe(elapsed >= 300);
  p.pause();
  vi.advanceTimersByTime(5000);
  expect(p.visibleItems.value).toBe(visible);
  expect(p.remaining()).toBe(500 - elapsed);
  p.resume();
  if (elapsed < 300) {
    vi.advanceTimersByTime(300 - elapsed - 1);
    expect(p.visibleItems.value).toBe(visible);
    vi.advanceTimersByTime(1);
    expect(p.visibleItems.value.filter(i => i.kind === 'impact')).toHaveLength(3);
    vi.advanceTimersByTime(199);
  } else vi.advanceTimersByTime(500 - elapsed - 1);
  expect(p.busy.value).toBe(true);
  vi.advanceTimersByTime(1);
  expect(p.busy.value).toBe(false);
});

it('makes repeated pause/resume idempotent across multiple cycles and phases', () => {
  const { playback: p } = fixture();
  for (const elapsed of [30, 40, 80]) {
    p.resume();
    vi.advanceTimersByTime(elapsed);
    p.pause(); p.pause();
    const remaining = p.remaining();
    vi.advanceTimersByTime(1000);
    expect(p.remaining()).toBe(remaining);
    p.resume(); p.resume();
    expect(vi.getTimerCount()).toBe(1);
  }
  expect(p.remaining()).toBe(150);
  vi.advanceTimersByTime(150);
  expect(p.busy.value).toBe(false);
  p.pause(); p.resume();
  expect(p.remaining()).toBe(0);
});

it.each([false, true])('retains final motion and defers its release while paused, drained=%s', drained => {
  const { before, after, playback: p } = fixture();
  const release = p.retainMotion(), other = p.retainMotion();
  release(600);
  vi.advanceTimersByTime(drained ? 300 : 140);
  p.pause();
  const remaining = p.remaining();
  vi.advanceTimersByTime(5000);
  other(); other(); release();
  expect(p.remaining()).toBe(remaining);
  expect(p.shown.value).toBe(before);
  expect(p.busy.value).toBe(true);
  p.resume();
  if (!drained) {
    expect(p.busy.value).toBe(true);
    vi.advanceTimersByTime(160);
  }
  expect(p.shown.value).toBe(after);
  expect(p.busy.value).toBe(false);
});

it('resumes a drained queue with motion still retained and freezes duration updates', () => {
  const { playback: p } = fixture();
  const release = p.retainMotion();
  vi.advanceTimersByTime(300);
  p.pause();
  vi.advanceTimersByTime(5000);
  release(900);
  expect(p.remaining()).toBe(900);
  vi.advanceTimersByTime(5000);
  expect(p.remaining()).toBe(900);
  p.resume();
  expect(p.busy.value).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(901);
  expect(p.busy.value).toBe(true);
  release();
  expect(p.busy.value).toBe(false);
});

it.each(['skip', 'reset', 'startSteps', 'start'] as const)('%s clears pause and invalidates previous callbacks and motion', action => {
  const schedule = vi.spyOn(globalThis, 'setTimeout');
  const { before, after, playback: p, steps } = fixture(true);
  const oldCallbacks = schedule.mock.calls.map(([callback]) => callback as () => void);
  const release = p.retainMotion();
  vi.advanceTimersByTime(120);
  p.pause();
  vi.advanceTimersByTime(1000);
  if (action === 'skip') p.skip();
  else if (action === 'reset') p.reset(before);
  else if (action === 'startSteps') p.startSteps(before, after, steps);
  else p.start(before, after, []);
  const step = p.step.value, shown = p.shown.value;
  release(10000); release();
  oldCallbacks.forEach(callback => callback());
  expect(p.step.value).toBe(step);
  expect(p.shown.value).toBe(shown);
  expect(p.visibleItems.value.some(i => i.kind === 'impact')).toBe(false);
  p.resume();
  if (action === 'startSteps') {
    expect(p.remaining()).toBe(500);
    vi.advanceTimersByTime(300);
    expect(p.visibleItems.value.filter(i => i.kind === 'impact')).toHaveLength(3);
    vi.advanceTimersByTime(200);
  }
  expect(p.busy.value).toBe(false);
  expect(p.shown.value).toBe(action === 'reset' ? before : after);
  expect(p.remaining()).toBe(0);
});

it('ignores callbacks cancelled by pause even after resume and in later phases', () => {
  const schedule = vi.spyOn(globalThis, 'setTimeout');
  const { playback: p } = fixture(true);
  const callbacks = schedule.mock.calls.map(([callback]) => callback as () => void);
  vi.advanceTimersByTime(120);
  p.pause();
  callbacks.forEach(callback => callback());
  expect(p.remaining()).toBe(380);
  expect(p.visibleItems.value.some(i => i.kind === 'impact')).toBe(false);
  p.resume();
  vi.advanceTimersByTime(179);
  callbacks.forEach(callback => callback());
  expect(p.visibleItems.value.some(i => i.kind === 'impact')).toBe(false);
  vi.advanceTimersByTime(201);
  callbacks.forEach(callback => callback());
  expect(p.busy.value).toBe(false);
});
