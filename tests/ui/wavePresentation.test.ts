import { afterEach, expect, it, vi } from 'vitest';
import { createSSRApp, h, shallowRef } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { animationStep, match } from '../../src/ui/game/store';
import { impactClasses, impactDisplay } from '../../src/ui/game/animationView';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import CharacterNumbers from '../../src/ui/components/CharacterNumbers.vue';
import MechanicEffects from '../../src/ui/components/MechanicEffects.vue';
import { catalog } from '../../src/ui/game/catalog';
import { boardMinion } from '../../src/ui/game/selectors';
import { projectBoardTokens } from '../../src/ui/game/boardTokens';
import { ready, summon, play } from './animationFixture';
import { waveMatch } from './waveFixture';
import { getMinionHealth } from '../../src/engine/index';

vi.mock('../../src/ui/game/store', async () => {
  const { createAnimationPlayback } = await import('../../src/ui/game/animationPlayback');
  const { createMatchState } = await import('../../src/engine/index');
  const { getHero } = await import('../../src/content/index');
  const playback = createAnimationPlayback(createMatchState(), () => ({ combat: 10, effects: 10, choices: 10, service: 10 }));
  return { testPlayback: playback, retainBoardMotion: playback.retainMotion, startVisualPhase: playback.startVisual,
    arriveAnimationItem: playback.arrive, animationArrived: playback.arrived, match: shallowRef(), shown: playback.shown, animationAfter: playback.after,
    animationStep: playback.step, animationItems: playback.visibleItems,
    animationCompleted: playback.completed, animationCompletedSteps: playback.completedSteps,
    shownViewer: shallowRef(0), heroes: [getHero('virgil'), getHero('soladris')] };
});
afterEach(() => vi.useRealTimers());
async function playbackFixture() {
  vi.useFakeTimers();
  return (await vi.importMock<{ testPlayback: ReturnType<typeof createAnimationPlayback> }>('../../src/ui/game/store')).testPlayback;
}
it('real freeze wave reveals numbers and health together, with no early damage', async () => {
  const playback = await playbackFixture(), result = waveMatch(), target = result.targets[0]!;
  Object.assign(match, { value: result.state });
  playback.start(result.before, result.state, result.events);
  const render = () => renderToString(createSSRApp({ render: () => h(CharacterNumbers, { character: target }) }));
  expect(impactDisplay(target)).toBeUndefined();
  expect(impactClasses(target)['impact-playing']).toBe(false);
  expect(await render()).not.toContain('damage-splat');
  vi.advanceTimersByTime(299); expect(impactDisplay(target)).toBeUndefined();
  vi.advanceTimersByTime(1);
  expect(impactDisplay(target)?.health).toBe(getMinionHealth(result.before.players[1].board[0]!) - 2);
  expect(impactClasses(target)).toMatchObject({ 'impact-playing': true, 'impact-wave': true });
  expect(await render()).toContain('−2');
  expect(playback.visibleItems.value.filter(i => i.kind === 'freeze')).toHaveLength(3);
  playback.skip(); expect(vi.getTimerCount()).toBe(0);
});
it('successive real waves show cumulative health only when each contact occurs', async () => {
  const playback = await playbackFixture(), { before, targets } = waveMatch();
  const base = getMinionHealth(before.players[1].board[0]!);
  const first = play(before, 'warrior-03'), second = play(first.state, 'warrior-03');
  Object.assign(match, { value: second.state });
  playback.start(before, second.state, [...first.events, ...second.events]);
  vi.advanceTimersByTime(300);
  expect(impactDisplay(targets[0]!)?.health).toBe(base - 1);
  vi.advanceTimersByTime(200 + 299);
  expect(impactDisplay(targets[0]!)?.health).toBe(base - 1);
  vi.advanceTimersByTime(1); expect(impactDisplay(targets[0]!)?.health).toBe(base - 2);
  playback.skip(); expect(vi.getTimerCount()).toBe(0);
});
it.each([3, 7])('fixed scenery at %i minions per half has twelve particles and source class', async count => {
  const playback = await playbackFixture(), result = waveMatch([0, 1], count);
  const queue = buildAnimationQueue(result.events), step = queue.find(s => s.kind === 'wave')!;
  playback.startSteps(result.before, result.state, [step]);
  const markup = await renderToString(createSSRApp({ render: () => h(MechanicEffects) }));
  expect(markup.match(/class="wave-particle"/g)).toHaveLength(12);
  expect(markup.match(/data-wave-player=/g)).toHaveLength(2);
  expect(markup.match(/<(?:div|span|i)(?=[\s>])/g)).toHaveLength(21);
  expect(markup).not.toContain('mechanic-shard');
  expect(markup).toContain('class-warrior');
  expect(step.items.filter(i => i.kind === 'impact')).toHaveLength(count * 2);
  playback.skip(); expect(vi.getTimerCount()).toBe(0);
});
it('each single half uses six particles; changing target count does not grow status shards', async () => {
  const playback = await playbackFixture();
  for (const count of [3, 7]) {
    const result = waveMatch([1], count), step = buildAnimationQueue(result.events).find(s => s.kind === 'wave')!;
    playback.startSteps(result.before, result.state, [step]);
    const markup = await renderToString(createSSRApp({ render: () => h(MechanicEffects) }));
    expect(markup.match(/class="wave-particle"/g)).toHaveLength(6);
    expect(markup).not.toContain('mechanic-shard');
    expect(markup.match(/mechanic-freeze/g)).toHaveLength(count);
    playback.skip();
  }
  expect(vi.getTimerCount()).toBe(0);
});

it('shield loss and freeze share contact without phantom damage numbers', async () => {
  const playback = await playbackFixture(), before = ready();
  const shield = [...catalog.values()].find(c => c.type === 'minion' && c.keywords.includes('divineShield'))!;
  const targets = Array.from({ length: 3 }, () => summon(before, 1, shield.id));
  const result = play(before, 'mage-14');
  const tokens = before.players[1].board.map(m => boardMinion(m, []));
  playback.start(before, result.state, result.events);
  const rows = () => projectBoardTokens(tokens, 1, result.state, playback.completed.value, playback.visibleItems.value);
  expect(rows().every(r => r.entry.divineShield)).toBe(true);
  vi.advanceTimersByTime(299); expect(rows().every(r => r.entry.divineShield)).toBe(true);
  vi.advanceTimersByTime(1); expect(rows().every(r => !r.entry.divineShield)).toBe(true);
  expect(playback.visibleItems.value.filter(i => i.kind === 'shieldPop')).toHaveLength(3);
  expect(playback.visibleItems.value.filter(i => i.kind === 'freeze')).toHaveLength(3);
  const markup = await renderToString(createSSRApp({ render: () => h(CharacterNumbers, { character: targets[0]! }) }));
  expect(markup).not.toContain('damage-splat');
  playback.skip(); expect(vi.getTimerCount()).toBe(0);
});
