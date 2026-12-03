import { afterEach, expect, it, vi } from 'vitest';
import { createAnimationSpeed, groupSpeed } from '../../src/ui/game/animationSpeed';
import { STEP_GROUP } from '../../src/ui/game/animationGroups';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { play, ready, summon } from './animationFixture';

afterEach(() => vi.useRealTimers());
it('assigns every phase to the requested group', () => {
  const groups = {
    combat: 'attack impact death armorHit',
    effects: 'castShow summon projectile wave freeze thaw shieldPop shieldGain smoke taunt statusFlash transform power armor weaponBreak',
    choices: 'draw burn fatigue mulliganDeal mulliganReturn mulliganReplace mulliganSettle coinToss coinFly discoverEnter discoverPick discoverAuto discoverFly',
    service: 'move heroCrack heroShatter resultBanner resultButtons',
  };
  for (const [group, kinds] of Object.entries(groups)) {
    for (const kind of kinds.split(' ')) expect(STEP_GROUP[kind as keyof typeof STEP_GROUP]).toBe(group);
  }
});
it.each([false, true])('snapshots all groups and gives mixed wave children the primary speed, reduced=%s', reduced => {
  vi.useFakeTimers();
  const state = ready();
  for (let i = 0; i < 3; i++) summon(state, 1, 'neutral-18');
  const result = play(state, 'mage-14');
  const settings = createAnimationSpeed({ load: () => ({ combat: 1, effects: 10, choices: 4, service: 1 }), save: () => {} });
  const playback = createAnimationPlayback(state, () => settings.animationSpeeds.value);
  const source = buildAnimationQueue(result.events, reduced);
  playback.startSteps(state, result.state, source);
  const snapshot = playback.speeds.value;
  settings.setAnimationSpeed('effects', 1); settings.setAnimationSpeed('service', 10);
  vi.advanceTimersByTime(source[0]!.duration);
  expect(playback.step.value).toMatchObject({ kind: 'wave', speed: 1, duration: reduced ? 100 : 500 });
  expect(playback.step.value!.items.filter(i => i.kind === 'impact')).toHaveLength(3);
  expect(groupSpeed(snapshot, 'combat')).toBe(.1);
  expect(groupSpeed(snapshot, 'service')).toBe(.1);
  vi.advanceTimersByTime(source[1]!.duration);
  expect(playback.busy.value).toBe(false);
  playback.startSteps(state, result.state, source);
  expect(playback.step.value!.speed).toBe(.1);
  expect(groupSpeed(playback.speeds.value, 'service')).toBe(1);
  playback.skip();
  expect(vi.getTimerCount()).toBe(0);
});
