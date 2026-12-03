import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { animateCast } from '../../src/ui/game/animateCast';
import { botRevealPosition } from '../../src/ui/game/botCardReveal';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { playedHandIds } from '../../src/ui/game/handPresentation';
import { play, ready } from './animationFixture';

const css = readFileSync('src/ui/styles/cast-vfx.css', 'utf8');
const cards = readFileSync('src/ui/styles/card-vars.css', 'utf8');
const value = (name: string) => parseFloat((css + cards).match(new RegExp(`${name}:\\s*([^;]+)`))![1]!);
function fixture(player: 0 | 1 = 0, card = 'mage-06') {
  const before = ready(); before.activePlayer = player;
  const result = play(before, card, card === 'mage-06' ? { target: { kind: 'hero', player: player === 0 ? 1 : 0 } } : {});
  return { before, ...result, context: { bot: player, viewer: (player === 0 ? 1 : 0) as 0 | 1 } };
}
function sceneFixture(player: 0 | 1, sceneWidth = 1920, zoom = .5) {
  const calls: { frames: Keyframe[]; options: KeyframeAnimationOptions }[] = [];
  const cancelled = vi.fn();
  const effect = { style: {}, animate: (frames: Keyframe[], options: KeyframeAnimationOptions) => {
    calls.push({ frames, options }); return { cancel: cancelled };
  } };
  const hero = { x: sceneWidth === 1920 ? 900 : 1200, y: 215, width: 140, height: 160 };
  const scene = { clientWidth: sceneWidth, clientHeight: 1080,
    getBoundingClientRect: () => ({ left: 70, top: 40, width: sceneWidth * zoom, height: 1080 * zoom }),
    querySelector: vi.fn((selector: string) => selector === '[data-cast="0"]' ? effect
      : selector === `[data-character="hero-${player}-"]` ? { getBoundingClientRect: () => ({
        left: 70 + (hero.x - hero.width / 2) * zoom, top: 40 + (hero.y - hero.height / 2) * zoom,
        width: hero.width * zoom, height: hero.height * zoom,
      }) } : null),
  };
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (name: string) => String(value(name)) }));
  return { scene: scene as unknown as HTMLElement, effect, calls, cancelled, hero };
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it.each([0, 1] as const)('anchors to the opponent of viewer %i at scale 1.25 on PC and phone', viewer => {
  const player = viewer === 0 ? 1 : 0, f = fixture(player);
  for (const width of [1920, 2520]) {
    const s = sceneFixture(player, width), step = buildAnimationQueue(f.events, false, f.context)[0]!;
    const stop = animateCast(s.scene, step, false);
    const left = s.hero.x + s.hero.width / 2 + 32 + 187.5 - 150;
    expect(s.effect.style).toEqual({ left: `${left}px`, top: '88.25px', width: '300px', height: '450px' });
    expect(s.calls[0]!.frames[1]!.transform).toBe('translateY(0) scale(1.25)');
    expect(value('--cast-bot-scale')).toBe(1.25);
    expect(s.scene.querySelector).toHaveBeenCalledWith(`[data-character="hero-${player}-"]`);
    stop(); expect(s.cancelled).toHaveBeenCalledOnce();
  }
});
it.each([1920, 2520])('clamps the whole scaled card and entrance inside scene %i', sceneWidth => {
  for (const x of [0, sceneWidth / 2, sceneWidth]) for (const y of [0, 1080]) {
    const p = botRevealPosition({ x, y, width: 160, height: 180 }, {
      sceneWidth, sceneHeight: 1080, width: 300, height: 450, scale: 1.25,
      gap: 32, offsetX: 10, offsetY: -20, margin: 32, shift: 24,
    });
    expect(p.x - 187.5).toBeGreaterThanOrEqual(32);
    expect(p.x + 187.5).toBeLessThanOrEqual(sceneWidth - 32);
    expect(p.y - 281.25).toBeGreaterThanOrEqual(32);
    expect(p.y + 281.25 + 24).toBeLessThanOrEqual(1080 - 32);
  }
});
it.each([false, true])('queue and WAAPI preserve full reading time, reduced=%s', reduced => {
  for (const speed of [1, .4]) {
    const f = fixture(), s = sceneFixture(0);
    const playback = createAnimationPlayback(f.before, () => ({ combat: 1, effects: speed * 10, choices: 1, service: 1 }));
    playback.start(f.before, f.state, f.events, reduced, f.context);
    const step = playback.step.value!, stop = animateCast(s.scene, step, reduced);
    const { frames, options } = s.calls[0]!;
    expect(options.duration).toBe(step.duration);
    expect(options.easing).toBe('linear'); // Global easing must not warp the reading interval.
    expect((Number(frames[2]!.offset) - Number(frames[1]!.offset)) * step.duration).toBeCloseTo(speed === 1 ? 2000 : 5000);
    expect(frames.slice(1, 3).map(f => f.opacity)).toEqual([1, 1]);
    expect(Number(frames[1]!.offset) * step.duration).toBeCloseTo((reduced ? 32 : 160) / speed);
    expect((1 - Number(frames[2]!.offset)) * step.duration).toBeCloseTo((reduced ? 32 : 160) / speed);
    if (reduced) expect(frames.every(f => /^translateY\(0(?:px)?\) scale\(1.25\)$/.test(String(f.transform)))).toBe(true);
    vi.advanceTimersByTime(step.duration - 1);
    expect(playback.step.value?.kind).toBe('castShow');
    vi.advanceTimersByTime(1);
    expect(playback.step.value?.kind).toBe('projectile');
    stop(); playback.skip(); expect(vi.getTimerCount()).toBe(0);
  }
});
it.each(['skip', 'reset'] as const)('%s during each phase clears timers and cancels WAAPI', action => {
  for (const elapsed of [50, 1000, 2250]) {
    const f = fixture(), s = sceneFixture(0), playback = createAnimationPlayback(f.before, () => ({ combat: 10, effects: 10, choices: 10, service: 10 }));
    playback.start(f.before, f.state, f.events, false, f.context);
    const stop = animateCast(s.scene, playback.step.value!, false);
    vi.advanceTimersByTime(elapsed);
    if (action === 'skip') playback.skip(); else playback.reset(f.before);
    stop();
    expect(s.cancelled).toHaveBeenCalledOnce();
    expect(playback.busy.value).toBe(false);
    expect(playback.shown.value).toBe(action === 'skip' ? f.state : f.before);
    expect(vi.getTimerCount()).toBe(0);
  }
});
it('reveals only the publicly played bot weapon, preserving the own weapon rule', () => {
  const f = fixture(0, 'warrior-07');
  expect(buildAnimationQueue(f.events, false, f.context)[0]).toMatchObject({ kind: 'castShow', duration: 2320 });
  expect(buildAnimationQueue(f.events, false, { viewer: 0, bot: 1 })).toEqual([]);
});
it('keeps own spell timing, central position and hand privacy; own minions have no reveal', () => {
  const f = fixture(), context = { viewer: 0 as const, bot: 1 as const };
  for (const reduced of [false, true]) {
    const step = buildAnimationQueue(f.events, reduced, context)[0]!, s = sceneFixture(1);
    const stop = animateCast(s.scene, step, reduced);
    expect(step.duration).toBe(reduced ? 80 : 400);
    expect(s.effect.style).toMatchObject({ left: '810px', top: '315px' });
    expect(playedHandIds(0, step.items)).toEqual(new Set([f.before.players[0].hand[0]!.instanceId]));
    expect(playedHandIds(1, step.items)).toEqual(new Set());
    stop();
  }
  const minion = fixture(0, 'neutral-01');
  expect(buildAnimationQueue(minion.events, false, context).map(s => s.kind)).toEqual(['summon']);
  expect(buildAnimationQueue(minion.events, false, minion.context).map(s => [s.kind, s.duration])).toEqual([['castShow', 2320], ['summon', 450]]);
  expect(buildAnimationQueue(f.events, false, { viewer: 1 })[0]!.duration).toBe(400);
});
