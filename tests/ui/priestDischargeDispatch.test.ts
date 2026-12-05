import { expect, it } from 'vitest';
import { createCardInstance, dispatch } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { buildAnimationQueue, characterKey } from '../../src/ui/game/animationQueue';
import { waveTargets } from '../../src/ui/game/priestWaveModel';
import { characterNumbers } from '../../src/ui/game/feedback';
import { setup } from '../../src/ui/sandbox/scenes/setup';
import { WAVE_APPEARANCES } from '../../src/ui/game/vfx';

it.each([0, 1] as const)('real priest-11 follows actual consequences for caster %s', player => {
  const f = setup(), enemy = player === 0 ? 1 : 0;
  const full = f.summon(player), hurt = f.summon(player);
  f.api.damage({ kind: 'hero', player: enemy }, hurt, 1);
  const shield = f.summon(enemy, 'neutral-02'), immune = f.summon(enemy), hit = f.summon(enemy);
  f.api.addStatus(immune, 'immune', 'permanent', { kind: 'hero', player: enemy });
  f.state.activePlayer = player;
  const card = createCardInstance(f.state.nextInstanceId++, 'priest-11');
  f.state.players[player].hand.push(card);
  const result = dispatch(f.state, { type: 'playCard', player, instanceId: card.instanceId }, catalog);
  expect(result.error).toBeUndefined();
  const wave = buildAnimationQueue(result.events).find(s => s.kind === 'wave')!;
  const targets = waveTargets(wave);
  expect(targets).toEqual(expect.arrayContaining([
    { key: characterKey(hurt), player, healing: true },
    { key: characterKey(shield), player: enemy, healing: false },
    { key: characterKey(hit), player: enemy, healing: false },
  ]));
  expect(targets).toHaveLength(3);
  expect(characterNumbers(result.events, hurt)).toMatchObject([{ text: '+1' }]);
  for (const ref of [full, immune, shield]) expect(characterNumbers(result.events, ref)).toEqual([]);
  expect(WAVE_APPEARANCES).toEqual({ 'priest-11': 'priest-discharge' });
});
it('converted healing is damage, even at full health; two targets still use the authored wave', () => {
  const f = setup(), target = f.summon(0);
  f.state.players[0].stats.healingToDamage = { base: 1, modifiers: [] };
  const result = dispatch(f.state, f.spell('priest-11'), catalog);
  expect(result.error).toBeUndefined();
  expect(result.events.some(e => e.type === 'healed')).toBe(false);
  const wave = buildAnimationQueue(result.events).find(s => s.kind === 'wave')!;
  expect(waveTargets(wave)).toEqual([
    { key: 'hero-0-', player: 0, healing: false },
    { key: characterKey(target), player: 0, healing: false },
  ]);
  expect(characterNumbers(result.events, target)).toMatchObject([{ text: '−2' }]);
});
it('full health and immune targets produce no invented contacts', () => {
  const f = setup(); f.summon(0);
  const immune = f.summon(1);
  f.api.addStatus(immune, 'immune', 'permanent', { kind: 'hero', player: 1 });
  const result = dispatch(f.state, f.spell('priest-11'), catalog);
  expect(buildAnimationQueue(result.events).some(s => s.kind === 'wave')).toBe(false);
});

it('one actual heal uses the same authored contact without changing other cards', () => {
  const f = setup(), target = f.summon(0);
  f.api.damage({ kind: 'hero', player: 1 }, target, 2);
  const result = dispatch(f.state, f.spell('priest-11'), catalog);
  const wave = buildAnimationQueue(result.events).find(s => s.kind === 'wave')!;
  expect(waveTargets(wave)).toEqual([{ key: characterKey(target), player: 0, healing: true }]);
});
