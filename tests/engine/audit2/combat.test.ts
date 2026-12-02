import { expect, test } from 'vitest';
import { getHeroHealth, getMinionHealth } from '../../../src/engine/index';
import { definition, fixture } from './fixture';

const target = { type: 'chosen', filter: { kind: 'minion' } } as const;
const power = definition('power', { type: 'heroPower', abilities: [{ trigger: { on: 'spell' }, effects: [
  { type: 'damage', target, amount: 1 },
] }] });
const blade = definition('blade', { type: 'weapon', cost: 0, attack: 5, durability: 2,
  keywords: ['poisonous', 'lifesteal'], abilities: [{ trigger: { on: 'dealtDamage' }, effects: [
    { type: 'gainArmor', amount: 7 },
  ] }] });

test.each(['poisonous', 'lifesteal', 'trigger'] as const)('4: hero power does not inherit weapon %s', (property) => {
  const weapon = { ...blade, keywords: property === 'trigger' ? [] : [property],
    abilities: property === 'trigger' ? blade.abilities : [] };
  const f = fixture([power, weapon, definition('unit', { cost: 0, attack: 1, health: 5 })]);
  const enemy = f.summon('unit', 1);
  f.play('blade');
  f.state.players[0].hero.damage = 10;
  f.state.players[0].heroPower = { cardId: 'power', usedThisTurn: false };
  f.run({ type: 'heroPower', player: 0, target: enemy });
  expect(f.state.players[1].board.map(getMinionHealth)).toEqual([4]);
  expect(f.state.players[0].hero.damage).toBe(10);
  expect(f.state.players[0].hero.armor).toBe(0);
});

test.each(['destroyed', 'exhausted'] as const)('4: hero damage ignores %s weapon keywords', (condition) => {
  const f = fixture([blade]);
  const enemy = f.summon('unit', 1);
  f.play('blade');
  const weapon = f.state.players[0].weapon!;
  if (condition === 'destroyed') weapon.destroyed = true;
  else weapon.stats.durability.base = 0;
  f.state.players[0].hero.stats.attack.base = 1;
  f.state.players[0].hero.damage = 10;
  f.run({ type: 'attack', player: 0, attacker: { kind: 'hero', player: 0 }, defender: enemy });
  // A broken weapon must not poison the defender or heal the hero.
  expect(f.state.players[1].board.map(getMinionHealth)).toEqual([4]);
  expect(f.state.players[0].hero.damage).toBe(13);
});

test('5: hero combat applies both hits before lifesteal healing', () => {
  const f = fixture([definition('leech', { ...blade, id: 'leech', keywords: ['lifesteal'], abilities: [] }),
    definition('five', { attack: 5, health: 5 })]);
  const enemy = f.summon('five', 1);
  f.play('leech');
  const result = f.run({ type: 'attack', player: 0, attacker: { kind: 'hero', player: 0 }, defender: enemy });
  expect(getHeroHealth(f.state.players[0].hero)).toBe(30);
  const hits = result.events.filter((e) => ['minionDamaged', 'heroDamaged', 'healed'].includes(e.type));
  expect(hits.map((e) => e.type)).toEqual(['minionDamaged', 'heroDamaged', 'healed']);
});

test('6: lethal center still defines its neighbours for the following damage effect', () => {
  const f = fixture([definition('center', { attack: 2, health: 2 }), definition('splash', { type: 'spell', cost: 0,
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target, amount: 3 },
      { type: 'damage', target: { type: 'all', filter: { kind: 'minion', adjacentTo:
        { kind: 'minion', player: 1, instanceId: 2 } } }, amount: 1 },
    ] }] })]);
  f.summon('unit', 1);
  const center = f.summon('center', 1);
  f.summon('unit', 1);
  expect(center.instanceId).toBe(2);
  f.play('splash', center);
  expect(f.state.players[1].board.map(getMinionHealth)).toEqual([4, 4]);
});
