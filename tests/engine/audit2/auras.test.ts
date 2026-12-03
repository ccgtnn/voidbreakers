import { runEffects } from '../../../src/effects/index';
import { processDeaths } from '../../../src/engine/deaths';
import type { MatchEvent } from '../../../src/engine/index';
import { expect, test } from 'vitest';
import { getHeroHealth, getMinionHealth, createEffectApi } from '../../../src/engine/index';
import { refreshAuras } from '../../../src/engine/auras/index';
import { definition, fixture } from './fixture';

const health = definition('health', { auras: [
  { scope: { kind: 'character', side: 'friendly', excludeSource: true }, stat: 'health', op: 'add', value: 1 },
] });
const small = definition('small', { attack: 1, health: 1 });

test('1: damaged 1/1 survives repeated refresh under another health aura', () => {
  const f = fixture([health, small]);
  f.summon('health');
  f.summon('small');
  refreshAuras(f.state, f.catalog);
  f.state.players[0].board[1]!.damage = 1;
  const result = f.end();
  expect(result.state.players[0].board.map(getMinionHealth)).toEqual([5, 1]);
  expect(result.events.some((e) => e.type === 'minionDied')).toBe(false);
});

test('1: aura source sustained by another aura survives and keeps its attack bonus', () => {
  const banner = definition('banner', { health: 1, auras: [
    { scope: { kind: 'minion', side: 'friendly', excludeSource: true }, stat: 'attack', op: 'add', value: 2 },
  ] });
  const f = fixture([health, banner]);
  f.summon('health');
  f.summon('banner');
  refreshAuras(f.state, f.catalog);
  f.state.players[0].board[1]!.damage = 1;
  f.end();
  expect(f.state.players[0].board).toHaveLength(2);
  expect(f.state.players[0].board[0]!.stats.attack.modifiers).toEqual([
    expect.objectContaining({ aura: true, value: 2 }),
  ]);
});

test('1: hero sustained by maxHealth aura survives refresh', () => {
  const f = fixture([health]);
  f.summon('health');
  refreshAuras(f.state, f.catalog);
  f.state.players[0].hero.damage = 30;
  f.end();
  expect(getHeroHealth(f.state.players[0].hero)).toBe(1);
  expect(f.state.winner).toBeNull();
});

test.each(['death phase', 'dispatch'] as const)('2: %s refreshes removed aura sources before stat-reading deathrattle', (mode) => {
  const banner = definition('banner', { auras: [
    { scope: { kind: 'minion', side: 'friendly' }, stat: 'attack', op: 'add', value: 2 },
  ] });
  const reader = definition('reader', { abilities: [{ trigger: { on: 'deathrattle' }, effects: [
    { type: 'damage', target: 'enemyHero', amount: { type: 'count',
      filter: { kind: 'minion', side: 'friendly', attackAtLeast: 5 } } },
  ] }] });
  const f = fixture([banner, reader]);
  const source = f.summon('banner');
  f.summon('reader');
  const survivor = f.summon();
  // A source-linked buff expires at physical removal, alongside aura recalculation.
  if (mode === 'dispatch') f.api.addModifier(survivor, 'attack', 'add', 2, 'whileSourceAlive', source);
  refreshAuras(f.state, f.catalog);
  f.state.players[0].board[0]!.destroyed = true;
  f.state.players[0].board[1]!.destroyed = true;
  if (mode === 'dispatch') f.end();
  else {
    const events: MatchEvent[] = [];
    const api = createEffectApi(f.state, f.catalog, events, true);
    // Exercise the death phase itself; this fixture has no ordinary event listeners.
    processDeaths(f.state, events, f.catalog, (ability, context) => {
      runEffects(ability.effects, { ...context, api });
      return true;
    }, () => {}, () => {});
  }
  expect(f.state.players[1].hero.damage).toBe(0);
  expect(f.state.players[0].board).toHaveLength(1);
});
