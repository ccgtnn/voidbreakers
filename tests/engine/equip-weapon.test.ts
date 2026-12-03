import { expect, test } from 'vitest';
import { createEffectApi, getStat } from '../../src/engine/index';
import type { MatchEvent } from '../../src/engine/index';
import { definition } from './catalog';
import { ability, fixture, weapon } from './weapon-attack-fixture';

const oath = definition('oath', { type: 'spell', abilities: [ability('spell', [
  { type: 'summon', cardId: 'token', count: 2 }, { type: 'equipWeapon', cardId: 'blade' },
])] });

test('spell summons two 1/1 minions and equips a new 1/4 weapon', () => {
  const f = fixture([oath]);
  const result = f.play('oath');
  expect(result.error).toBeUndefined();
  const owner = result.state.players[0];
  expect(owner.board.map((m) => [getStat(m.stats.attack), getStat(m.stats.health)])).toEqual([[1, 1], [1, 1]]);
  expect(owner.weapon?.cardId).toBe('blade');
  expect(getStat(owner.weapon!.stats.attack)).toBe(1);
  expect(getStat(owner.weapon!.stats.durability)).toBe(4);
  expect(result.events.filter((e) => e.type === 'minionSummoned')).toHaveLength(2);
  expect(result.events.filter((e) => e.type === 'weaponEquipped')).toHaveLength(1);
  expect(owner.weapon!.instanceId).toBe(result.state.nextInstanceId - 1);
});

test.each(['oath', 'blade'])('replacement via %s destroys old weapon and resolves intrinsic and registered deathrattles', (id) => {
  const old = weapon('old', [ability('deathrattle', [{ type: 'gainArmor', amount: 2 }])]);
  const f = fixture([oath, old]);
  f.api.equipWeapon(0, 'old');
  const instanceId = f.state.players[0].weapon!.instanceId;
  const source = { kind: 'weapon' as const, player: 0 as const, instanceId };
  f.api.addTrigger(source, ability('deathrattle', [{ type: 'gainArmor', amount: 3 }]), false, source);
  const result = f.play(id);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hero.armor).toBe(5);
  expect(result.state.players[0].weapon?.cardId).toBe('blade');
  expect(result.state.players[0].graveyard.some((c) => c.instanceId === instanceId)).toBe(true);
  const destroyed = result.events.findIndex((e) => e.type === 'weaponDestroyed');
  const equipped = result.events.findIndex((e) => e.type === 'weaponEquipped');
  expect(destroyed).toBeGreaterThanOrEqual(0);
  expect(equipped).toBeGreaterThan(destroyed);
});

test('minion deathrattle equips a 4/3 weapon for its owner during the opponent turn', () => {
  const f = fixture([weapon('greatblade', [], { attack: 4, durability: 3 }),
    definition('aurelian', { health: 1, abilities: [ability('deathrattle', [{ type: 'equipWeapon', cardId: 'greatblade' }])] })]);
  const defender = f.summon('aurelian');
  const attacker = f.summon('guard', 1);
  f.state.activePlayer = 1;
  const result = f.run({ type: 'attack', player: 1, attacker, defender });
  expect(result.error).toBeUndefined();
  expect(result.state.players[1].weapon).toBeNull();
  const equipped = result.state.players[0].weapon!;
  expect(equipped.cardId).toBe('greatblade');
  expect([getStat(equipped.stats.attack), getStat(equipped.stats.durability)]).toEqual([4, 3]);
});

test('unknown and non-weapon ids are silent no-ops and do not replace or consume ids', () => {
  const f = fixture();
  f.api.equipWeapon(0, 'blade');
  const before = structuredClone(f.state);
  const events: MatchEvent[] = [];
  const api = createEffectApi(f.state, f.catalog, events);
  api.equipWeapon(0, 'missing');
  api.equipWeapon(0, 'token');
  expect(f.state).toEqual(before);
  expect(events).toEqual([]);
});
