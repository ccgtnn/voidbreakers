import { expect, test } from 'vitest';
import { getHeroHealth, getStat } from '../../src/engine/index';
import type { Ability } from '../../src/effects/index';
import { definition } from './catalog';
import { ability, fixture, hero, weapon } from './weapon-attack-fixture';

const heal = ability('beforeAttack', [{ type: 'heal', target: 'friendlyHero', amount: 2 }]);
test.each([true, false])('weapon heals before retaliation, enabled=%s', (enabled) => {
  const f = fixture([weapon('healer', enabled ? [heal] : [])]);
  f.api.equipWeapon(0, 'healer');
  f.state.players[0].hero.damage = 27;
  const result = f.run({ type: 'attack', player: 0, attacker: hero(0), defender: f.summon('guard', 1) });
  expect(result.error).toBeUndefined();
  expect(getHeroHealth(result.state.players[0].hero)).toBe(enabled ? 1 : -1);
  expect(result.state.winner).toBe(enabled ? null : 1);
  if (enabled) {
    const healed = result.events.findIndex((e) => e.type === 'healed');
    const hit = result.events.findIndex((e) => e.type === 'heroDamaged');
    expect(healed).toBeGreaterThanOrEqual(0);
    expect(hit).toBeGreaterThan(healed);
  }
});

test.each(['defender', 'attacker'] as const)('death of %s cancels combat after spending attack, without weapon wear', (victim) => {
  const effects: Ability['effects'] = [{ type: 'destroy', target: victim === 'defender' ? 'eventTarget' : 'friendlyHero' }];
  const f = fixture([weapon('killer', [ability('beforeAttack', effects)])]);
  f.api.equipWeapon(0, 'killer');
  const result = f.run({ type: 'attack', player: 0, attacker: hero(0), defender: f.summon('guard', 1) });
  expect(result.error).toBeUndefined();
  expect(result.events.some((e) => e.type === 'attackDeclared')).toBe(true);
  expect(result.events.some((e) => e.type === 'attackCompleted')).toBe(false);
  expect(result.events.some((e) => e.type === 'heroDamaged' || e.type === 'minionDamaged')).toBe(false);
  expect(result.state.players[0].hero.damage).toBe(0);
  expect(result.state.players[0].hero.attacksThisTurn).toBe(1);
  expect(getStat(result.state.players[0].weapon!.stats.durability)).toBe(4);
});

test('beforeAttack settles deaths and deathrattles, then computes attack of both sides', () => {
  const f = fixture([
    weapon('executioner', [ability('beforeAttack', [{ type: 'destroy', target: {
      type: 'all', filter: { kind: 'minion', side: 'friendly' },
    } }])]),
    definition('buffer', { abilities: [ability('deathrattle', [
      { type: 'modifyStat', target: 'friendlyHero', stat: 'attack', op: 'add', value: 2, duration: 'permanent' },
      { type: 'modifyStat', target: { type: 'all', filter: { kind: 'minion', side: 'enemy' } },
        stat: 'attack', op: 'add', value: 1, duration: 'permanent' },
    ])] }),
  ]);
  f.api.equipWeapon(0, 'executioner');
  f.summon('buffer');
  const result = f.run({ type: 'attack', player: 0, attacker: hero(0), defender: f.summon('guard', 1) });
  expect(result.state.players[0].board).toHaveLength(0);
  expect(result.state.players[0].hero.damage).toBe(5);
  expect(result.state.players[1].board[0]!.damage).toBe(3);
  expect(result.events.findIndex((e) => e.type === 'minionDied'))
    .toBeLessThan(result.events.findIndex((e) => e.type === 'minionDamaged'));
});

test('minion beforeAttack runs after stealth consumption; weapon default who ignores minion attacks', () => {
  const f = fixture([definition('striker', { abilities: [ability('beforeAttack', [
    { type: 'modifyStat', target: 'source', stat: 'attack', op: 'add', value: 2, duration: 'permanent' },
  ])] }), weapon('healer', [heal])]);
  const attacker = f.summon('striker');
  f.api.addStatus(attacker, 'stealth', 'permanent', attacker);
  f.api.equipWeapon(0, 'healer');
  f.state.players[0].hero.damage = 10;
  const result = f.run({ type: 'attack', player: 0, attacker, defender: hero(1) });
  expect(result.state.players[1].hero.damage).toBe(5);
  expect(result.state.players[0].hero.damage).toBe(10);
  expect(result.state.players[0].board[0]!.statuses).toEqual([]);
});

test('beforeAttack shares the action budget of 200 with afterAttack', () => {
  const gain = ability('beforeAttack', [{ type: 'gainArmor', amount: 1 }]);
  const f = fixture([weapon('many', [...Array.from({ length: 201 }, () => gain),
    ability('afterAttack', [{ type: 'gainArmor', amount: 1000 }])])]);
  f.api.equipWeapon(0, 'many');
  const result = f.run({ type: 'attack', player: 0, attacker: hero(0), defender: hero(1) });
  expect(result.state.players[0].hero.armor).toBe(200);
  expect(result.events.filter((e) => e.type === 'triggerLimitReached')).toHaveLength(1);
  expect(result.events.some((e) => e.type === 'attackCompleted')).toBe(true);
});
