import { expect, test } from 'vitest';
import { definition } from '../catalog';
import { ability, fixture, weapon } from '../weapon-attack-fixture';

const rattle = (amount: number) => ability('deathrattle', [{ type: 'gainArmor', amount }]);

test.each([false, true])('minion and weapon deathrattles share instanceId order (weapon first: %s)', first => {
  const f = fixture([definition('wave', { type: 'spell' }), weapon('old', [rattle(2)]), definition('doomed', { abilities: [rattle(3)] })]);
  if (first) f.api.equipWeapon(0, 'old');
  const unit = f.summon('doomed', 1);
  if (!first) f.api.equipWeapon(0, 'old');
  const blade = f.state.players[0].weapon!;
  const source = { kind: 'weapon' as const, player: 0 as const, instanceId: blade.instanceId };
  f.api.addTrigger(source, rattle(5), false, source);
  blade.destroyed = true;
  f.state.players[1].board[0]!.destroyed = true;
  const result = f.play('wave');
  expect(result.error).toBeUndefined();
  const gains = result.events.flatMap(event => event.type === 'armorGained' ? [event.amount] : []);
  expect(gains).toEqual(first ? [2, 5, 3] : [3, 2, 5]);
  expect(result.state.players[0].hero.armor).toBe(7);
  expect(result.state.players[1].hero.armor).toBe(3);
  expect(result.events.filter(event => event.type === 'weaponDestroyed')).toHaveLength(1);
  expect(result.state.players[1].graveyard.some(card => card.instanceId === unit.instanceId)).toBe(true);
});
