import { afterEach, expect, it, vi } from 'vitest';
import { computed, createSSRApp, h, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { dispatch, getMinionHealth } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { animateMechanics } from '../../src/ui/game/animateMechanics';
import { finishVisualPhase } from '../../src/ui/game/phaseAnimations';
import { projectileAppearanceKey, type ProjectileAppearance } from '../../src/ui/game/projectileAppearance';
import { goToMenu } from '../../src/ui/game/store';
import { scenes } from '../../src/ui/sandbox/scenes';
import { priestProjectile } from '../../src/ui/sandbox/scenes/priestProjectile';
import { createSandboxSession } from '../../src/ui/sandbox/session';
import MechanicEffects from '../../src/ui/components/MechanicEffects.vue';
import { projectileScene } from './projectileFixture';

function result() {
  const { state, actions } = priestProjectile.create();
  return { before: state, ...dispatch(state, actions[0]!, catalog) };
}
afterEach(() => { goToMenu(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it('only the new scene opts in, and real priest-02 dispatch produces projectile then damage', () => {
  const { events, state, error } = result();
  expect(error).toBeUndefined();
  expect(events).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'cardPlayed', card: expect.objectContaining({ cardId: 'priest-02' }) }),
    expect.objectContaining({ type: 'minionDamaged', amount: 2 }),
  ]));
  expect(getMinionHealth(state.players[1].board[0]!)).toBe(4);
  expect(scenes.filter(s => s.projectileAppearance)).toEqual([priestProjectile]);
});

it('scoped appearance switches back to the unchanged default markup and has no global state', async () => {
  vi.useFakeTimers();
  const session = createSandboxSession(priestProjectile); session.play();
  const appearance = ref<ProjectileAppearance>('priest-preview');
  const app = createSSRApp({ render: () => h(MechanicEffects) });
  app.provide(projectileAppearanceKey, computed(() => appearance.value));
  const preview = await renderToString(app);
  expect(preview).toContain('projectile-priest-preview');
  expect(preview.match(/class="projectile-trail"/g)).toHaveLength(1);
  expect(preview.match(/class="projectile-particle"/g)).toHaveLength(4);
  appearance.value = 'default';
  for (const ordinary of [await renderToString(app),
    await renderToString(createSSRApp({ render: () => h(MechanicEffects) }))]) {
    expect(ordinary).not.toContain('projectile-priest-preview');
    expect(ordinary.match(/class="projectile-trail"/g)).toHaveLength(3);
  }
  session.close(); expect(vi.getTimerCount()).toBe(0);
});

const cases = Array.from({ length: 10 }, (_, i) => i + 1).flatMap(effects =>
  [false, true].flatMap(reduced => [[1920, 1080], [840, 360]].map(viewport => ({ effects, reduced, viewport }))));
it.each(cases)('real priest timing/contact at $effects, reduced=$reduced, $viewport', ({ effects, reduced, viewport }) => {
  vi.useFakeTimers();
  const { before, state, events } = result();
  const playback = createAnimationPlayback(before, () => ({ effects, combat: 10, choices: 10, service: 10 }));
  playback.start(before, state, events, reduced);
  const step = playback.step.value!;
  expect(step.kind).toBe('projectile');
  expect(step.duration).toBeCloseTo(3500 / effects * (reduced ? .2 : 1));
  const { scene, calls, target, contact, origin } = projectileScene(0, 'minion', viewport);
  const stop = animateMechanics(scene, step, reduced);
  expect(calls.every(c => c.duration === step.duration)).toBe(true);
  if (reduced) expect(calls.every(c => c.frames.every(f => !('transform' in f)))).toBe(true);
  else {
    expect(contact.style.left).toBe(`${target.x - origin.x}px`);
    expect(calls.find(c => c.name === 'contact')!.frames.find(f => f.offset === .84)?.opacity).toBe(0);
    expect(calls.find(c => c.name === 'flight')!.frames.find(f => f.offset === .84)?.opacity).toBe(1);
  }
  expect(getMinionHealth(playback.shown.value.players[1].board[0]!)).toBe(6);
  vi.advanceTimersByTime(Math.floor(step.duration) - 1);
  expect(playback.step.value).toBe(step);
  vi.advanceTimersByTime(1);
  expect(playback.step.value!.kind).toBe('impact');
  expect(playback.step.value!.items[0]!.event.type).toBe('minionDamaged');
  expect(getMinionHealth(playback.shown.value.players[1].board[0]!)).toBe(6);
  vi.advanceTimersByTime(playback.step.value!.duration);
  expect(getMinionHealth(playback.shown.value.players[1].board[0]!)).toBe(4);
  stop(); playback.reset(before); expect(vi.getTimerCount()).toBe(0);
});

it.each(['reset', 'skip'] as const)('%s disposes real priest motion and ignores saved late callbacks in a new FIFO', operation => {
  vi.useFakeTimers();
  const { before, state, events } = result();
  const playback = createAnimationPlayback(before, () => ({ effects: 1, combat: 10, choices: 10, service: 10 }));
  for (const fraction of [.1, .5, .95]) {
    playback.start(before, state, events);
    const { scene, calls } = projectileScene(0, 'minion');
    const animations: Animation[] = [];
    const release = playback.retainMotion(true);
    const cleanup = animateMechanics(scene, playback.step.value!, false, animations);
    const stop = finishVisualPhase(animations, release, cleanup, ref(false));
    const late = animations.map(a => a.onfinish!);
    vi.advanceTimersByTime(3500 * fraction);
    if (operation === 'reset') playback.reset(before); else playback.skip();
    stop();
    expect(calls.every(c => c.cancel.mock.calls.length === 1)).toBe(true);
    playback.start(before, state, events);
    playback.enqueue(state, state, events);
    const current = playback.step.value;
    late.forEach(fn => fn.call(animations[0]!, {} as AnimationPlaybackEvent));
    expect(playback.step.value).toBe(current);
    expect(playback.busy.value).toBe(true);
    playback.reset(before); expect(vi.getTimerCount()).toBe(0);
  }
});
