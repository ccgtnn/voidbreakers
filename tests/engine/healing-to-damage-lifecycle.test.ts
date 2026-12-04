import { expect, test } from 'vitest';
import type { Effect } from '../../src/effects/index';
import { dispatch, getStat } from '../../src/engine/index';
import { definition } from './catalog';
import { fixture, hero } from './healing-to-damage-fixture';

const chosen = { type: 'chosen', filter: { kind: 'minion' } } as const;
test.each(['silence', 'destroy', 'lethal', 'transform'] as const)('%s removes only the affected conversion source', (operation) => {
  const f = fixture(); const first = f.summon('converter'); f.summon('converter');
  const remove: Effect = operation === 'silence'
    ? { type: 'addStatus', target: chosen, status: 'silenced', duration: 'permanent' }
    : operation === 'destroy' ? { type: 'destroy', target: chosen }
    : operation === 'lethal' ? { type: 'damage', target: chosen, amount: 4 }
    : { type: 'transform', target: chosen, cardId: 'unit' };
  expect(getStat(f.state.players[0].stats.healingToDamage!)).toBe(2);
  const result = f.act([remove, { type: 'heal', target: 'friendlyHero', amount: 3 },
    { type: 'destroy', target: { type: 'all', filter: { kind: 'minion' } } },
    { type: 'heal', target: 'friendlyHero', amount: 3 }], 'spell', 0, first);
  expect(result.events.filter(event => event.type === 'heroDamaged').map(event => event.amount)).toEqual([3]);
  expect(result.events.filter(event => event.type === 'healed')).toEqual([{ type: 'healed', target: hero(0), amount: 3 }]);
  expect(result.state.players[0].hero.damage).toBe(0);
  expect(getStat(result.state.players[0].stats.healingToDamage!)).toBe(0);
});

test('one removed source restores ordinary healing immediately in the same list', () => {
  const f = fixture(); const source = f.summon('converter');
  f.state.players[0].hero.damage = 6;
  const result = f.act([{ type: 'addStatus', target: chosen, status: 'silenced', duration: 'permanent' },
    { type: 'heal', target: 'friendlyHero', amount: 3 }], 'spell', 0, source);
  expect(result.state.players[0].hero.damage).toBe(3);
  expect(result.events.some(event => event.type === 'heroDamaged')).toBe(false);
});

test.each([false, true])('deathrattle after a death wave sees remaining source = %s', (remaining) => {
  const f = fixture();
  f.catalog.set('rattle', definition('rattle', { health: 1,
    abilities: [{ trigger: { on: 'deathrattle' }, effects: [{ type: 'heal', target: 'friendlyHero', amount: 3 }] }] }));
  f.summon('converter'); const rattle = f.summon('rattle');
  if (remaining) f.summon('converter', 1); // Enemy aura does not affect owner 0.
  if (remaining) {
    f.summon('converter');
    f.state.players[0].board.at(-1)!.stats.health.base = 10;
  }
  f.state.players[0].hero.damage = 5;
  const result = f.act([{ type: 'damage', target: { type: 'all', filter: { kind: 'minion', side: 'friendly' } }, amount: 4 }]);
  expect(result.state.players[0].hero.damage).toBe(remaining ? 8 : 2);
  const healEvent = result.events.findIndex(event => event.type === (remaining ? 'heroDamaged' : 'healed'));
  const death = result.events.findIndex(event => event.type === 'minionDied' && event.instanceId === rattle.instanceId);
  expect(healEvent).toBeGreaterThan(death);
  if (remaining) expect(result.events[healEvent]).toMatchObject({ sourceType: 'minion', source: rattle, amount: 3 });
});

test('registered healing uses effect owner independently of historical source ownership', () => {
  const f = fixture(); f.summon('converter', 0);
  const foreign = f.summon('unit', 1);
  f.api.addTrigger({ kind: 'player', player: 0 }, { trigger: { on: 'turnEnd', whose: 'friendly' },
    effects: [{ type: 'heal', target: 'enemyHero', amount: 3 }] }, true, foreign);
  const result = dispatch(f.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(result.error).toBeUndefined();
  expect(result.events.filter(event => event.type === 'heroDamaged')).toEqual([
    { type: 'heroDamaged', player: 1, amount: 3, armorAbsorbed: 0, healthDamage: 3, source: foreign, sourceType: 'minion' },
  ]);
  expect(result.events.some(event => event.type === 'healed')).toBe(false);
});

test('health set is unaffected by conversion and normal healing is still capped', () => {
  const f = fixture(); f.summon('converter'); const target = f.summon('unit');
  f.state.players[0].board[1]!.damage = 3;
  const result = f.act([{ type: 'modifyStat', target: chosen, stat: 'health', op: 'set', value: 10, duration: 'permanent' }], 'spell', 0, target);
  expect(result.state.players[0].board[1]!.damage).toBe(0);
  expect(result.events.some(event => event.type === 'minionDamaged' || event.type === 'healed')).toBe(false);
  const normal = fixture(); normal.state.players[0].hero.damage = 1;
  const healed = normal.act([{ type: 'heal', target: 'friendlyHero', amount: 99 }]);
  expect(healed.events.filter(event => event.type === 'healed').map(event => event.amount)).toEqual([1]);
});
