import { expect, test } from 'vitest';
import type { Effect } from '../../src/effects/index';
import { createEffectApi, createStat, dispatch } from '../../src/engine/index';
import type { MatchEvent } from '../../src/engine/index';
import { definition } from './catalog';
import { hero } from './healing-to-damage-fixture';
import { fixture, stat } from './spell-power-multiplier-fixture';

const chosen = { type: 'chosen', filter: { kind: 'minion' } } as const;
test.each(['silence', 'destroy', 'lethal', 'transform'] as const)('%s changes two multipliers from x4 to x2 to x1', operation => {
  const f = fixture(); const first = f.summon('amplifier'); f.summon('amplifier');
  const remove: Effect = operation === 'silence' ? { type: 'addStatus', target: chosen, status: 'silenced', duration: 'permanent' }
    : operation === 'destroy' ? { type: 'destroy', target: chosen }
    : operation === 'lethal' ? { type: 'damage', target: chosen, amount: 1 }
    : { type: 'transform', target: chosen, cardId: 'unit' };
  const result = f.act([{ type: 'damage', target: 'enemyHero', amount: 3 }, remove,
    { type: 'damage', target: 'enemyHero', amount: 3 },
    { type: 'destroy', target: { type: 'all', filter: { kind: 'minion' } } },
    { type: 'damage', target: 'enemyHero', amount: 3 }], 'spell', 0, first);
  expect(result.events.filter(event => event.type === 'heroDamaged').map(event => event.amount)).toEqual([12, 6, 3]);
  expect(result.state.players[0].stats[stat]!.base).toBe(1);
});
test.each(['spell', 'heroPower', 'minion'] as const)('healingToDamage from %s converts then adds damage bonuses then multiplies once', type => {
  const f = fixture(); f.summon('amplifier'); f.summon('converter'); f.summon('bonus');
  const result = f.act([{ type: 'heal', target: 'enemyHero', amount: 3 }], type);
  expect(result.state.players[1].hero.damage).toBe(type === 'spell' ? 10 : type === 'heroPower' ? 6 : 3);
  expect(result.events.some(event => event.type === 'healed')).toBe(false);
});
test('mass converted healing snapshots the multiplier before the first lethal hit', () => {
  const f = fixture(); f.summon('amplifier'); f.summon('converter'); f.summon('bonus'); f.summon('unit', 1);
  const result = f.act([{ type: 'heal', target: { type: 'all', filter: { kind: 'minion' } }, amount: 3 }]);
  expect(result.events.filter(event => event.type === 'minionDamaged').map(event => event.amount)).toEqual([10, 10, 10, 10]);
  expect(result.events.some(event => event.type === 'healed')).toBe(false);
});
test.each([false, true])('fractional Value is rounded only after applicable bonuses and multiplier, conversion=%s', convert => {
  const f = fixture(); f.summon('amplifier'); f.summon('bonus'); if (convert) f.summon('converter');
  f.state.players[0].counters.amount = 1.5; f.state.players[1].hero.damage = 10;
  const result = f.act([{ type: 'heal', target: 'enemyHero', amount: { type: 'counter', name: 'amount', of: 'friendly' } }]);
  expect(result.state.players[1].hero.damage).toBe(convert ? 17 : 7);
});
test('only the effect owner receives its multiplier, independently of target ownership', () => {
  const f = fixture(); f.summon('amplifier', 1);
  expect(f.act([{ type: 'damage', target: 'enemyHero', amount: 3 }]).state.players[1].hero.damage).toBe(3);
  expect(f.act([{ type: 'damage', target: 'enemyHero', amount: 3 }], 'spell', 1).state.players[0].hero.damage).toBe(6);
});
test('deathrattle and ordinary minion triggers do not receive the spell multiplier', () => {
  const f = fixture(); f.summon('amplifier');
  f.catalog.set('rattle', definition('rattle', { health: 1, abilities: [
    { trigger: { on: 'deathrattle' }, effects: [{ type: 'damage', target: 'enemyHero', amount: 3 }] },
  ] }));
  const target = f.summon('rattle');
  const result = f.act([{ type: 'destroy', target: chosen }], 'spell', 0, target);
  expect(result.state.players[1].hero.damage).toBe(3);
});

test.each([false, true])('spell provenance on an existing registered minion source gives separate secondary Lifesteal, convert=%s', convert => {
  const f = fixture(); f.summon('amplifier'); f.summon('bonus'); if (convert) f.summon('converter');
  const source = f.summon('leech'); f.state.players[0].hero.damage = convert ? 0 : 25;
  f.api.addTrigger({ kind: 'player', player: 0 }, { trigger: { on: 'turnEnd', whose: 'friendly' },
    effects: [{ type: 'damage', target: 'enemyHero', amount: 3 }] }, true, source);
  // RegisteredTrigger explicitly stores historical sourceType independently of EntityRef.kind.
  f.state.players[0].triggers[0]!.sourceType = 'spell';
  const before = structuredClone(f.state);
  const result = dispatch(f.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(result.error).toBeUndefined(); expect(f.state).toEqual(before);
  expect(result.state.players[1].hero.damage).toBe(10);
  expect(result.state.players[0].hero.damage).toBe(convert ? 20 : 5);
  const secondary = result.events.filter(event => event.type === (convert ? 'heroDamaged' : 'healed'));
  expect(secondary.at(-1)).toMatchObject({ amount: 20 });
  expect(result.events.some(event => event.type === 'triggerLimitReached')).toBe(false);
  expect(result.events.filter(event => event.type === 'heroDamaged')).toHaveLength(convert ? 2 : 1);
});
test.each(['minion', 'weapon'] as const)('combat %s Lifesteal and ordinary attacks are not multiplied', type => {
  const f = fixture(); f.summon('amplifier'); const defender = f.summon('unit', 1);
  f.state.players[0].hero.damage = 10;
  let attacker = hero(0);
  if (type === 'minion') attacker = f.summon('leech');
  else {
    f.catalog.set('blade', definition('blade', { type: 'weapon', attack: 3, durability: 2, keywords: ['lifesteal'] }));
    f.state.players[0].weapon = { cardId: 'blade', instanceId: f.state.nextInstanceId++,
      stats: { attack: createStat(3), durability: createStat(2) } };
  }
  const result = dispatch(f.state, { type: 'attack', player: 0, attacker, defender }, f.catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[1].board[0]!.damage).toBe(3);
  expect(result.state.players[0].hero.damage).toBe(type === 'minion' ? 7 : 9); // weapon owner also took retaliation 2
  expect(result.events.filter(event => event.type === 'healed').map(event => event.amount)).toEqual([3]);
});
test.each([false, true])('a historical foreign source retains its existing Lifesteal recipient, multiplier=%s', amplify => {
  const f = fixture(); if (amplify) f.summon('amplifier', 0);
  const source = f.summon('leech', 1); f.state.players[1].hero.damage = 10;
  f.api.addTrigger({ kind: 'player', player: 0 }, { trigger: { on: 'turnEnd', whose: 'friendly' },
    effects: [{ type: 'damage', target: 'friendlyHero', amount: 3 }] }, true, source);
  f.state.players[0].triggers[0]!.sourceType = 'spell';
  const result = dispatch(f.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hero.damage).toBe(amplify ? 6 : 3);
  expect(result.state.players[1].hero.damage).toBe(amplify ? 4 : 7);
});
test.each(['spell', 'heroPower', 'minion', 'weapon'] as const)('secondary heal contract for %s multiplies eligible origins and suppresses recursive Lifesteal', sourceType => {
  const f = fixture(); f.summon('amplifier'); f.summon('bonus'); f.summon('converter'); const source = f.summon('leech');
  const events: MatchEvent[] = [];
  // Public healing contract only: this does not add a new spell/hero-power Lifesteal detector.
  createEffectApi(f.state, f.catalog, events, true).heal(hero(0), 6, { player: 0, source, sourceType, lifesteal: true });
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({ type: 'heroDamaged', source, sourceType, amount: sourceType === 'spell' || sourceType === 'heroPower' ? 12 : 6 });
});
