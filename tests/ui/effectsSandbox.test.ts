import { afterEach, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { dispatch, getHeroHealth, getMinionHealth, type MatchEvent } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { scenes } from '../../src/ui/sandbox/scenes';
import { createSandboxSession } from '../../src/ui/sandbox/session';
import { act, actions, animationBusy, animationStep, botBusy, goToMenu, lastEvents,
  match, mode, newMatch, shown, skipAnimations, viewer } from '../../src/ui/game/store';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';

function resolve(scene: typeof scenes[number]) {
  const position = scene.create(), original = structuredClone(position);
  let state = position.state;
  const events: MatchEvent[] = [];
  for (const action of position.actions) {
    const before = structuredClone(state);
    const result = dispatch(state, action, catalog);
    expect(result.error).toBeUndefined();
    expect(state).toEqual(before);
    state = result.state; events.push(...result.events);
  }
  expect(position).toEqual(original);
  return { state, events };
}
let session: ReturnType<typeof createSandboxSession> | undefined;
afterEach(() => { session?.close(); session = undefined; goToMenu(); vi.useRealTimers(); });

it.each(scenes)('$title dispatches without mutating inputs and repeats identical results/events', scene => {
  expect(resolve(scene)).toEqual(resolve(scene));
  const first = scene.create(), second = scene.create();
  expect(first).toEqual(second);
  expect(first.state).not.toBe(second.state);
  expect(first.state.players[0].hand).not.toBe(second.state.players[0].hand);
});
it('scenes exercise the promised real effects', () => {
  const results = scenes.map(resolve);
  const queue = (index: number) => buildAnimationQueue(results[index]!.events);
  expect(queue(0).some(s => s.kind === 'projectile')).toBe(true);
  expect(queue(1).find(s => s.kind === 'wave')?.items[0]).toMatchObject({ players: [1] });
  expect(queue(2).find(s => s.kind === 'wave')?.items[0]).toMatchObject({ players: [0, 1] });
  expect(queue(3).some(s => s.kind === 'armorHit')).toBe(true);
  expect(getHeroHealth(results[3]!.state.players[1].hero)).toBe(28);
  expect(results[3]!.state.players[1].hero.armor).toBe(0);
  expect(queue(4).map(s => s.kind)).toEqual(expect.arrayContaining(['shieldPop', 'freeze']));
  expect(results[5]!.events.filter(e => e.type === 'minionDied')).toHaveLength(3);
  expect(results[5]!.state.players[1].board.map(m => [m.cardId, getMinionHealth(m)]))
    .toEqual(Array.from({ length: 3 }, () => ['neutral-09', 1]));
});
it('selection stays idle; natural playback runs the sequence once, with no bot or player input', async () => {
  vi.useFakeTimers();
  session = createSandboxSession(scenes[4]!);
  expect(mode.value).toBeNull(); expect(actions.value).toEqual([]); expect(botBusy.value).toBe(false);
  expect(vi.getTimerCount()).toBe(0); expect(animationBusy.value).toBe(false);
  expect(act({ type: 'endTurn', player: 0 })).toBe(false);
  session.play();
  await vi.runAllTimersAsync();
  expect(session.phase.value).toBe('done'); expect(session.error.value).toBe('');
  expect(match.value).toEqual(resolve(scenes[4]!).state);
  expect(vi.getTimerCount()).toBe(0);
  const final = match.value; session.play(); expect(match.value).toBe(final);
  session.select(scenes[0]!);
  expect(match.value).toEqual(scenes[0]!.create().state);
  expect(vi.getTimerCount()).toBe(0);
});
it.each(['repeat', 'reset', 'select', 'skip', 'close'] as const)(
  '%s during wave preparation/front/contact clears old timers and retained motions', async operation => {
    vi.useFakeTimers();
    for (const fraction of [.1, .4, .8]) {
      session?.close(); session = createSandboxSession(scenes[1]!); session.play();
      vi.advanceTimersByTime(animationStep.value!.duration);
      expect(animationStep.value!.kind).toBe('wave');
      vi.advanceTimersByTime(animationStep.value!.duration * fraction);
      if (operation === 'select') session.select(scenes[4]!); else session[operation]();
      await nextTick();
      if (operation === 'repeat') {
        expect(animationBusy.value).toBe(true);
        expect(shown.value).toEqual(scenes[1]!.create().state);
        expect(lastEvents.value).toEqual(resolve(scenes[1]!).events);
        session.reset();
      }
      expect(animationBusy.value).toBe(false); expect(vi.getTimerCount()).toBe(0);
      if (operation === 'skip') expect(match.value).toEqual(resolve(scenes[1]!).state);
      if (operation === 'reset') expect(match.value).toEqual(scenes[1]!.create().state);
      if (operation === 'close') expect(match.value.turn).toBe(0);
    }
  },
);
it('repeat/reset/skip interrupt a multi-action scene without a stale continuation', async () => {
  vi.useFakeTimers(); session = createSandboxSession(scenes[4]!);
  session.play(); session.repeat(); session.reset();
  await vi.runAllTimersAsync();
  expect(match.value).toEqual(scenes[4]!.create().state);
  session.play(); session.skip(); await nextTick();
  expect(match.value).toEqual(resolve(scenes[4]!).state);
  expect(vi.getTimerCount()).toBe(0);
});
it('exit restores the menu; normal hot-seat still starts and dispatches normally', () => {
  vi.useFakeTimers(); session = createSandboxSession(scenes[1]!); session.play(); session.close();
  expect(vi.getTimerCount()).toBe(0);
  newMatch('hot-seat'); skipAnimations();
  while (match.value.pendingChoices.length) {
    expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
    skipAnimations();
  }
  expect(match.value.turn).toBe(1); expect(match.value.players[1].board).toEqual([]);
  expect(act({ type: 'endTurn', player: match.value.activePlayer })).toBe(true);
  skipAnimations(); expect(match.value.turn).toBe(2);
});
it('runs the presentation adapter in production without enabling gameplay', () => {
  vi.useFakeTimers(); vi.stubEnv('DEV', false); vi.stubEnv('PROD', true);
  try {
    session = createSandboxSession(scenes[0]!); session.play(); session.skip();
    expect(match.value).toEqual(resolve(scenes[0]!).state);
    expect(mode.value).toBeNull(); expect(actions.value).toEqual([]); expect(botBusy.value).toBe(false);
    session.close(); expect(vi.getTimerCount()).toBe(0);
  } finally { vi.unstubAllEnvs(); }
});
