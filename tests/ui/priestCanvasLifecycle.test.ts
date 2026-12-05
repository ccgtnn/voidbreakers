import { DEFAULT_PROJECTILE_PRESET } from '../../src/ui/game/priestProjectilePreset';
import { afterEach, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { animatePriestCanvas, preparePriestCanvas } from '../../src/ui/game/animatePriestCanvas';
import { finishVisualPhase } from '../../src/ui/game/phaseAnimations';
import { drawDischarge } from '../../src/ui/discharge/draw';
import { dischargeProgress } from '../../src/ui/game/priestWaveModel';
import { drawPriestCanvas } from '../../src/ui/game/drawPriestCanvas';
import { timedAnimation } from './waapiFixture';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { dispatch, getMinionHealth } from '../../src/engine/index';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { priestWave } from '../../src/ui/sandbox/scenes/priestWave';
import { priestProjectile } from '../../src/ui/sandbox/scenes/priestProjectile';
import { catalog } from '../../src/ui/game/catalog';
import { characterNumbers } from '../../src/ui/game/feedback';
vi.mock('../../src/ui/discharge/draw', () => ({ drawDischarge: vi.fn() }));
vi.mock('../../src/ui/game/drawPriestCanvas', () => ({ drawPriestCanvas: vi.fn() }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
function fixture(viewport = [1920, 1080]) {
  vi.useFakeTimers();
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (name: string) =>
    ({ '--hero-x': '900', '--table-y': '120', '--seam-y': '420' })[name] ?? '' }));
  const rafs = new Map<number, FrameRequestCallback>(); let id = 0;
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { rafs.set(++id, fn); return id; });
  vi.stubGlobal('cancelAnimationFrame', (key: number) => rafs.delete(key));
  const ctx = { setTransform: vi.fn(), clearRect: vi.fn() };
  const clocks: ReturnType<typeof timedAnimation>[] = [];
  const canvas = { tagName: 'CANVAS', width: 0, height: 0,
    dataset: { player: '0', target: 'minion-1-target', phase: 'flight', seed: '42' },
    getContext: () => ctx,
    animate: (_: unknown, options: { duration: number }) => {
      const clock = timedAnimation(options.duration);
      Object.assign(clock, { addEventListener: vi.fn(), removeEventListener: vi.fn() });
      clocks.push(clock); return clock;
    } };
  const scale = viewport[0]! / 1920;
  const scene = { clientWidth: 1920, clientHeight: viewport[1]! / scale,
    getBoundingClientRect: () => ({ left: 17, top: 23, width: viewport[0] }),
    querySelector: (s: string) => s === 'canvas.priest-canvas' ? canvas : {
      getBoundingClientRect: () => ({ left: 17 + (s.includes('hero-') ? 850 : 1200) * scale,
        top: 23 + (s.includes('hero-') ? 850 : 130) * scale, width: 100 * scale, height: 100 * scale }) } };
  const frame = () => { const callbacks = [...rafs.values()]; rafs.clear(); callbacks.forEach(fn => fn(0)); };
  return { scene: scene as unknown as HTMLElement, canvas, clocks, frame, rafs };
}
it('decode rejection resolves preparation and permits procedural fallback', async () => {
  const { scene } = fixture();
  const decode = vi.fn().mockRejectedValue(new Error('missing texture'));
  vi.stubGlobal('Image', class { src = ''; decode = decode; });
  await expect(preparePriestCanvas(scene)).resolves.toBeUndefined();
  expect(decode).toHaveBeenCalledOnce();
});
it.each([[1920, 1080], [840, 360]])('uses scene coordinates and the phase clock, with pause/resume at %s×%s', (width, height) => {
  const f = fixture([width, height]), animations: Animation[] = [];
  const cleanup = animatePriestCanvas(f.scene, { kind: 'projectile', items: [], duration: 3500 }, false, animations)!;
  const clock = f.clocks[0]!;
  expect(vi.mocked(drawPriestCanvas).mock.lastCall?.[2].preset).toEqual(DEFAULT_PROJECTILE_PRESET);
  vi.advanceTimersByTime(700); f.frame();
  expect(vi.mocked(drawPriestCanvas).mock.lastCall?.[2]).toMatchObject({ progress: .2, from: { x: 900, y: 900 }, to: { x: 1250, y: 180 } });
  clock.pause(); vi.advanceTimersByTime(5000); f.frame();
  expect(vi.mocked(drawPriestCanvas).mock.lastCall?.[2].progress).toBe(.2);
  clock.play(); vi.advanceTimersByTime(700); f.frame();
  expect(vi.mocked(drawPriestCanvas).mock.lastCall?.[2].progress).toBe(.4);
  expect(f.rafs.size).toBe(1);
  cleanup(); clock.cancel(); expect(f.rafs.size).toBe(0);
  expect(f.canvas.width * f.canvas.height).toBe(1);
});
it.each([0, 100, 250, 350])('disposal at %s ms releases resources and late RAF cannot revive them', elapsed => {
  const f = fixture(), animations: Animation[] = [], release = vi.fn();
  const cleanup = animatePriestCanvas(f.scene, { kind: 'projectile', items: [], duration: 350 }, false, animations)!;
  const stop = finishVisualPhase(animations, release, () => { cleanup(); animations.forEach(a => a.cancel()); }, ref(false));
  const late = [...f.rafs.values()][0]!;
  vi.advanceTimersByTime(elapsed);
  stop(); const count = vi.mocked(drawPriestCanvas).mock.calls.length;
  late(900); f.frame();
  expect(vi.mocked(drawPriestCanvas).mock.calls.length).toBe(count);
  expect(f.rafs.size).toBe(0); expect(vi.getTimerCount()).toBe(0);
});
it.each([1, 4, 10].flatMap(effects => [false, true].map(reduced => ({ effects, reduced }))))(
  'contact begins at actual consequences, effects=$effects reduced=$reduced', ({ effects, reduced }) => {
  const f = fixture(), { state, actions } = priestProjectile.create();
  const result = dispatch(state, actions[0]!, catalog);
  const p = createAnimationPlayback(state, () => ({ effects, combat: 10, choices: 10, service: 10 }));
  p.start(state, result.state, result.events, reduced);
  const projectile = p.step.value!, animations: Animation[] = [];
  const stop = animatePriestCanvas(f.scene, projectile, reduced, animations)!;
  vi.advanceTimersByTime(projectile.duration - 1); f.frame();
  expect(vi.mocked(drawPriestCanvas).mock.lastCall?.[2].contact).toBe(false);
  vi.advanceTimersByTime(1); stop(); animations.forEach(a => a.cancel());
  expect(p.step.value!.kind).toBe('impact');
  // Damage is presented by animationView during this exact phase, before shown commits.
  expect(getMinionHealth(p.shown.value.players[1].board[0]!)).toBe(6);
  const next: Animation[] = []; f.canvas.dataset.phase = 'contact';
  const stopImpact = animatePriestCanvas(f.scene, p.step.value!, reduced, next)!;
  expect(vi.mocked(drawPriestCanvas).mock.lastCall?.[2]).toMatchObject({ contact: true, progress: 0, reduced });
  const target = actions[0]!;
  expect(target.type).toBe('playCard');
  const hit = p.step.value!.items[0]!;
  if (hit.kind !== 'impact' || hit.event.type !== 'minionDamaged') throw new Error('expected damage');
  expect(characterNumbers(p.visibleItems.value.filter(i => i.kind === 'impact').map(i => i.event),
    hit.event.target)).toMatchObject([{ text: '−2' }]);
  stopImpact(); next.forEach(a => a.cancel()); p.reset(state);
});

it.each([[1920, 1080], [840, 360]])('wave shares one bounded Canvas clock at %s×%s and cancels late frames', (width, height) => {
  const f = fixture([width, height]); f.canvas.dataset.phase = 'wave';
  const { state, actions } = priestWave.create(), result = dispatch(state, actions[0]!, catalog);
  const step = { ...buildAnimationQueue(result.events).find(s => s.kind === 'wave')!, duration: 5000 };
  const animations: Animation[] = [], cleanup = animatePriestCanvas(f.scene, step, false, animations)!;
  const clock = f.clocks[0]!;
  vi.advanceTimersByTime(2999); f.frame();
  expect(vi.mocked(drawDischarge).mock.lastCall?.[1].progress).toBe(dischargeProgress(.5998));
  clock.pause(); vi.advanceTimersByTime(5000); f.frame();
  expect(vi.mocked(drawDischarge).mock.lastCall?.[1].progress).toBe(dischargeProgress(.5998));
  clock.play(); vi.advanceTimersByTime(1); f.frame();
  expect(vi.mocked(drawDischarge).mock.lastCall?.[1].progress).toBe(.58);
  expect(animations).toHaveLength(1); expect(f.rafs.size).toBe(1);
  expect(Math.max(f.canvas.width, f.canvas.height)).toBeLessThanOrEqual(2048);
  const late = [...f.rafs.values()][0]!;
  cleanup(); clock.cancel(); const calls = vi.mocked(drawDischarge).mock.calls.length;
  late(0); expect(vi.mocked(drawDischarge).mock.calls).toHaveLength(calls);
  expect(f.rafs.size).toBe(0); expect(f.canvas.width * f.canvas.height).toBe(1);
  expect(vi.getTimerCount()).toBe(0);
});

it('holds one preset snapshot despite a mutable/replaced Canvas property and cancels late RAF', () => {
  const f = fixture(), animations: Animation[] = [];
  const canvas = f.canvas as typeof f.canvas & { projectilePreset: typeof DEFAULT_PROJECTILE_PRESET };
  const source = { ...DEFAULT_PROJECTILE_PRESET, trailCount: 144, ribbons: 1 };
  canvas.projectilePreset = source;
  const cleanup = animatePriestCanvas(f.scene, { kind: 'projectile', items: [], duration: 350 }, false, animations)!;
  source.trailCount = 256; canvas.projectilePreset = { ...source, ribbons: 5 };
  vi.advanceTimersByTime(200); f.frame();
  expect(vi.mocked(drawPriestCanvas).mock.lastCall?.[2].preset).toMatchObject({ trailCount: 144, ribbons: 1 });
  const late = [...f.rafs.values()][0]!;
  cleanup(); animations.forEach(a => a.cancel());
  const count = vi.mocked(drawPriestCanvas).mock.calls.length; late(300);
  expect(vi.mocked(drawPriestCanvas).mock.calls).toHaveLength(count); expect(f.rafs.size).toBe(0);
});

it('healing snapshots Canvas parameters once; pause, disposal and late callbacks preserve the lease', async () => {
  const { DEFAULT_HEALING_PRESET } = await import('../../src/ui/discharge/healingPreset');
  const { priestHealing } = await import('../../src/ui/sandbox/scenes/priestHealing');
  const f = fixture(); f.canvas.dataset.phase = 'wave';
  const canvas = f.canvas as typeof f.canvas & { healingPreset: typeof DEFAULT_HEALING_PRESET };
  const source = { ...DEFAULT_HEALING_PRESET, count: 128 };
  canvas.healingPreset = source;
  const { state, actions } = priestHealing.create(), result = dispatch(state, actions[0]!, catalog);
  const step = { ...buildAnimationQueue(result.events).find(s => s.kind === 'wave')!, duration: 5000 };
  const animations: Animation[] = [], cleanup = animatePriestCanvas(f.scene, step, false, animations)!;
  source.count = 0; canvas.healingPreset = { ...source, width: 0 };
  vi.advanceTimersByTime(3500); f.frame();
  const frame = vi.mocked(drawDischarge).mock.lastCall![1];
  expect(frame.healingPreset).toMatchObject({ count: 128, width: 72 });
  expect(frame.targets).toHaveLength(0); expect(frame.healing).toHaveLength(1);
  f.clocks[0]!.pause(); vi.advanceTimersByTime(5000); f.frame();
  expect(vi.mocked(drawDischarge).mock.lastCall![1]).toEqual(frame);
  const late = [...f.rafs.values()][0]!;
  cleanup(); animations.forEach(a => a.cancel());
  const calls = vi.mocked(drawDischarge).mock.calls.length; late(9000);
  expect(vi.mocked(drawDischarge).mock.calls).toHaveLength(calls);
  expect(f.rafs.size).toBe(0); expect(f.canvas.width * f.canvas.height).toBe(1); expect(vi.getTimerCount()).toBe(0);
});
