import { expect, test } from 'vitest';
import type { Aura } from '../../src/effects/index';
import { getMinionHealth } from '../../src/engine/index';
import { definition, fixture } from './audit2/fixture';

const coil = definition('aura-test-coil', {
  type: 'spell', cost: 1, abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'damage', amount: 1, target: { type: 'chosen', filter: { kind: 'minion' } } },
    { type: 'if', condition: { type: 'targetDied' }, then: [{ type: 'draw', count: 1 }] },
  ] }],
});
const adjacentHealth: Aura = {
  scope: { kind: 'minion', adjacentToSource: true }, stat: 'health', op: 'add', value: 1,
};

test.each([
  { on: 'damaged', react: false, sourceBound: false },
  { on: 'cardPlayed', react: false, sourceBound: false },
  { on: 'cardPlayed', react: true, sourceBound: false },
  { on: 'damaged', react: false, sourceBound: true },
] as const)('attributes aura deaths to $on (extra reaction $react, source-bound $sourceBound)', ({ on, react, sourceBound }) => {
  const targetCard = definition('target', { health: 1, abilities: [
    { trigger: on === 'damaged' ? { on } : { on, who: 'enemy' }, effects: [
      { type: 'destroy', target: { type: 'all', filter: { kind: 'minion', tribe: 'mech' } } },
    ] },
    ...(react ? [{ trigger: { on: 'damaged' as const }, effects: [{ type: 'gainArmor' as const, amount: 2 }] }] : []),
    { trigger: { on: 'deathrattle' }, effects: [{ type: 'gainArmor', amount: 1 }] },
  ] });
  const middleCard = definition('middle', { health: 1, auras: sourceBound ? [] : [adjacentHealth], abilities: [
    { trigger: { on: 'deathrattle' }, effects: [{ type: 'gainArmor', amount: 3 }] },
  ] });
  const outerCard = definition('outer', { health: 1, tribes: ['mech'], auras: [adjacentHealth], abilities: [
    { trigger: { on: 'deathrattle' }, effects: [{ type: 'gainArmor', amount: 4 }] },
  ] });
  const f = fixture([coil, targetCard, middleCard, outerCard]);
  const target = f.summon(targetCard.id, 1);
  const middle = f.summon(middleCard.id, 1);
  const outer = f.summon(outerCard.id, 1);
  if (sourceBound) {
    f.api.addModifier(target, 'health', 'add', 1, 'whileSourceAlive', middle);
  }
  f.end();
  f.end();
  f.state.players[1].board[1]!.damage = 1;
  expect(f.state.players[1].board.map(getMinionHealth)).toEqual([2, 1, sourceBound ? 1 : 2]);
  const drawnId = f.put('unit', 0, 'deck');
  const { events, state } = f.play(coil.id, target);

  expect(events.filter(event => event.type === 'minionDied').map(event => event.instanceId))
    .toEqual(sourceBound ? [middle.instanceId, outer.instanceId, target.instanceId]
      : [target.instanceId, middle.instanceId, outer.instanceId]);
  const drawEvents = on === 'damaged' ? ['cardDrawn'] : [];
  const deathEvents = sourceBound
    ? ['minionDied', 'minionDied', 'armorGained', 'armorGained', 'minionDied', 'armorGained']
    : ['minionDied', 'minionDied', 'minionDied', 'armorGained', 'armorGained', 'armorGained'];
  expect(events.map(event => event.type)).toEqual([
    'cardPlayed', 'minionDamaged', ...(react ? ['armorGained'] : []), ...deathEvents, ...drawEvents, 'spellResolved',
  ]);
  expect(events.flatMap(event => event.type === 'armorGained' ? [event.amount] : []))
    .toEqual([...(react ? [2] : []), ...(sourceBound ? [3, 4, 1] : [1, 3, 4])]);
  expect(state.players[0].hand.map(({ instanceId }) => instanceId)).toEqual(on === 'damaged' ? [drawnId] : []);
});
