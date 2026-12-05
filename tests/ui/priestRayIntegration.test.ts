import { afterEach, expect, it, vi } from 'vitest';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { createCardInstance, dispatch } from '../../src/engine/index';
import type { EntityRef, PlayerId } from '../../src/effects/index';
import { catalog } from '../../src/ui/game/catalog';
import { buildAnimationQueue, characterKey } from '../../src/ui/game/animationQueue';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { characterNumbers } from '../../src/ui/game/feedback';
import { priestProjectileSource } from '../../src/ui/game/priestProjectilePresentation';
import { PROJECTILE_APPEARANCES } from '../../src/ui/game/vfx';
import { DEFAULT_PROJECTILE_PRESET, PRIEST_RAY_PRESET } from '../../src/ui/game/priestProjectilePreset';
import { setup } from '../../src/ui/sandbox/scenes/setup';
import { createSandboxSession } from '../../src/ui/sandbox/session';
import MechanicEffects from '../../src/ui/components/MechanicEffects.vue';
import { goToMenu } from '../../src/ui/game/store';
afterEach(() => { goToMenu(); vi.useRealTimers(); });
const kinds = ['minion', 'hero', 'partialArmor', 'fullArmor', 'shield', 'immune', 'lethal'] as const;
function fixture(player: PlayerId, kind: typeof kinds[number], id = 'priest-02') {
  const f = setup(), enemy = player === 0 ? 1 : 0;
  const target: EntityRef = ['hero', 'partialArmor', 'fullArmor'].includes(kind)
    ? { kind: 'hero', player: enemy } : f.summon(enemy, kind === 'shield' ? 'neutral-02' : 'neutral-18');
  if (kind === 'partialArmor') f.state.players[enemy].hero.armor = 1;
  if (kind === 'fullArmor') f.state.players[enemy].hero.armor = 4;
  if (kind === 'immune') f.api.addStatus(target, 'immune', 'permanent', { kind: 'hero', player: enemy });
  if (kind === 'lethal') f.api.damage({ kind: 'hero', player }, target, 5);
  f.state.activePlayer = player;
  const card = createCardInstance(f.state.nextInstanceId++, id); f.state.players[player].hand.push(card);
  return { ...f, target, action: { type: 'playCard' as const, player, instanceId: card.instanceId, target } };
}
it('keeps one named approved preset and limits the registry to priest-02', () => {
  expect(DEFAULT_PROJECTILE_PRESET).toBe(PRIEST_RAY_PRESET);
  expect(Object.isFrozen(PRIEST_RAY_PRESET)).toBe(true);
  expect(PROJECTILE_APPEARANCES).toEqual({ 'priest-02': 'priest-ray' });
});
it.each(([0, 1] as const).flatMap(player => kinds.flatMap(kind => [1, 4, 10].flatMap(effects =>
  [false, true].map(reduced => ({ player, kind, effects, reduced }))))))(
  'dispatch/contact/FIFO: player=$player $kind speed=$effects reduced=$reduced', ({ player, kind, effects, reduced }) => {
    vi.useFakeTimers();
    const f = fixture(player, kind), result = dispatch(f.state, f.action, catalog);
    expect(result.error).toBeUndefined();
    const p = createAnimationPlayback(f.state, () => ({ effects, combat: 10, choices: 10, service: 10 }));
    p.start(f.state, result.state, result.events, reduced, { before: f.state, after: result.state });
    const flight = p.step.value!;
    expect(flight.kind).toBe('projectile');
    expect(priestProjectileSource(flight, [])?.event.player).toBe(player);
    expect(flight.duration).toBeCloseTo(3500 / effects * (reduced ? .2 : 1));
    p.enqueue(f.state, result.state, result.events, reduced);
    vi.advanceTimersByTime(flight.duration - 1);
    expect(characterNumbers(p.visibleItems.value.filter(i => i.kind === 'impact').map(i => i.event), f.target)).toEqual([]);
    p.pause(); vi.advanceTimersByTime(10000); expect(p.step.value).toBe(flight);
    p.resume(); vi.advanceTimersByTime(1);
    if (kind === 'immune') {
      // FIFO starts the next packet; there is no invented impact or contact for the immune target.
      expect(result.events.some(e => e.type === 'minionDamaged' || e.type === 'healed')).toBe(false);
      expect(p.step.value?.kind).toBe('projectile');
      expect(p.completedSteps.value).toHaveLength(0);
    } else {
      const hit = p.step.value!;
      expect(priestProjectileSource(hit, p.completedSteps.value)?.event.target).toEqual(f.target);
      expect(hit.kind).toBe(kind.includes('Armor') ? 'armorHit' : kind === 'shield' ? 'shieldPop' : 'impact');
      const numbers = characterNumbers(p.visibleItems.value.filter(i => i.kind === 'impact').map(i => i.event), f.target);
      expect(numbers).toHaveLength(['shield', 'partialArmor', 'fullArmor'].includes(kind) ? 0 : 1);
      if (numbers.length) expect(numbers[0]?.text).toBe('−2');
      if (kind === 'partialArmor') {
        vi.advanceTimersByTime(hit.duration);
        expect(p.step.value?.kind).toBe('impact');
        expect(characterNumbers(p.visibleItems.value.filter(i => i.kind === 'impact').map(i => i.event), f.target)[0]?.text).toBe('−1');
      }
      const queue = buildAnimationQueue(result.events, reduced, { before: f.state, after: result.state });
      if (kind === 'lethal') expect(queue.findIndex(s => s.kind === 'death')).toBeGreaterThan(queue.findIndex(s => s.kind === 'impact'));
    }
    vi.runAllTimers(); expect(p.busy.value).toBe(false);
    p.reset(f.state); expect(vi.getTimerCount()).toBe(0);
  });
it.each([0, 1] as const)('ordinary and sandbox render exactly one Canvas and no DOM flight for side %s', async player => {
  vi.useFakeTimers(); const f = fixture(player, 'minion');
  const session = createSandboxSession({ id: 'ray-test', title: 'ray-test', create: () => ({ state: f.state, actions: [f.action] }) });
  session.play();
  const html = await renderToString(createSSRApp({ render: () => h(MechanicEffects) }));
  expect(html.match(/<canvas/g)).toHaveLength(1);
  expect(html).toContain(`data-player="${player}"`); expect(html).toContain(`data-target="${characterKey(f.target)}"`);
  expect(html).not.toContain('projectile-flight');
  session.close(); expect(vi.getTimerCount()).toBe(0);
});
it('other cards keep their DOM projectile and an unrelated step cannot reuse the priest contact', async () => {
  vi.useFakeTimers(); const f = fixture(0, 'minion', 'mage-13');
  const session = createSandboxSession({ id: 'other-test', title: 'other-test', create: () => ({ state: f.state, actions: [f.action] }) });
  session.play(); const html = await renderToString(createSSRApp({ render: () => h(MechanicEffects) }));
  expect(html).not.toContain('priest-canvas'); expect(html).toContain('projectile-flight'); session.close();
  const ray = fixture(0, 'minion'), result = dispatch(ray.state, ray.action, catalog), queue = buildAnimationQueue(result.events);
  expect(priestProjectileSource({ kind: 'death', duration: 100, items: [] }, [queue[0]!])).toBeUndefined();
  expect(priestProjectileSource(undefined, [queue[0]!])).toBeUndefined();
});
