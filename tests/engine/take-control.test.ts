import { expect, test } from 'vitest';
import { dispatch, getStat, legalActions } from '../../src/engine/index';
import { definition } from './catalog';
import { chosen, fixture, hero, take } from './take-control-fixture';

test.each([0, 1] as const)('player %i receives the same instance at the rightmost slot without summon/death', player => {
  const f = fixture(); f.summon(player); const from = player === 0 ? 1 : 0;
  const target = f.summon(from), minion = f.state.players[from].board[0]!;
  minion.damage = 2; minion.keywords.push('windfury');
  f.api.addModifier(target, 'attack', 'add', 3, 'permanent', hero(from));
  f.api.addStatus(target, 'frozen', 'permanent', hero(from));
  const before = structuredClone(minion), result = f.play(target, player);
  expect(result.error).toBeUndefined();
  expect(result.state.players[from].board).toEqual([]);
  expect(result.state.players[player].board.at(-1)).toEqual({ ...before, owner: player, summonedOnTurn: 3 });
  expect(result.state.players.flatMap(owner => owner.board).filter(m => m.instanceId === target.instanceId)).toHaveLength(1);
  expect(result.events.filter(event => event.type === 'minionControlChanged')).toEqual([
    { type: 'minionControlChanged', fromPlayer: from, player, target: { ...target, player } },
  ]);
  expect(result.events.some(event => event.type === 'minionSummoned' || event.type === 'minionDied')).toBe(false);
});
test.each([1, 2, 4])('current boardSlots=%i controls legality and full-board rejection is atomic', slots => {
  const f = fixture(); const target = f.summon(1);
  f.state.players[0].stats.boardSlots.base = slots;
  for (let i = 0; i < slots; i++) f.summon(0);
  const instanceId = f.put(), action = { type: 'playCard', player: 0, instanceId, target } as const;
  const before = structuredClone(f.state);
  expect(legalActions(f.state, f.catalog, 0).some(a => a.type === 'playCard' && a.instanceId === instanceId)).toBe(false);
  const result = dispatch(f.state, action, f.catalog);
  expect(result.error).toBeDefined(); expect(result.state).toBe(f.state); expect(result.events).toEqual([]);
  expect(f.state).toEqual(before);
  f.state.players[0].board.pop();
  expect(legalActions(f.state, f.catalog, 0)).toContainEqual(action);
  expect(dispatch(f.state, action, f.catalog).error).toBeUndefined();
});
test.each(['stealth', 'elusive'] as const)('%s forbids selecting the enemy minion', keyword => {
  const f = fixture(); const target = f.summon(1); f.state.players[1].board[0]!.keywords.push(keyword);
  const instanceId = f.put(), action = { type: 'playCard', player: 0, instanceId, target } as const;
  expect(legalActions(f.state, f.catalog, 0)).not.toContainEqual(action);
  const result = dispatch(f.state, action, f.catalog);
  expect(result.error).toBeDefined(); expect(result.state).toBe(f.state); expect(result.events).toEqual([]);
});
test('resolution-time full board destroys on the old side, with old-side deathrattle and no transfer event', () => {
  const f = fixture(); f.state.players[0].stats.boardSlots.base = 1;
  f.catalog.set('rattle', definition('rattle', { abilities: [{ trigger: { on: 'deathrattle' }, effects: [{ type: 'gainArmor', amount: 2 }] }] }));
  const target = f.summon(1, 'rattle');
  f.catalog.set('crowded', definition('crowded', { type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'summon', cardId: 'unit', count: 1 }, take,
  ] }] }));
  const result = f.play(target, 0, f.state, 'crowded');
  expect(result.error).toBeUndefined(); expect(result.state.players[0].board).toHaveLength(1);
  expect(result.state.players[1].board).toEqual([]); expect(result.state.players[1].hero.armor).toBe(2);
  expect(result.events.some(event => event.type === 'minionControlChanged')).toBe(false);
  expect(result.events.find(event => event.type === 'minionDied')).toMatchObject({ player: 1, instanceId: target.instanceId });
});
test('no recursive future-state preflight: an earlier destruction can make room before control', () => {
  const f = fixture(); f.state.players[0].stats.boardSlots.base = 1;
  f.summon(0); const target = f.summon(1);
  f.catalog.set('room', definition('room', { type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'destroy', target: { type: 'all', filter: { kind: 'minion', side: 'friendly' } } },
    // Physical death removal is deferred: a slot increase makes room at this actual checkpoint.
    { type: 'modifyStat', target: 'friendlyPlayer', stat: 'boardSlots', op: 'add', value: 1, duration: 'thisTurn' }, take,
  ] }] }));
  const result = f.play(target, 0, f.state, 'room');
  expect(result.error).toBeUndefined(); expect(result.events.some(event => event.type === 'minionControlChanged')).toBe(true);
  expect(result.state.players[0].board[0]!.instanceId).toBe(target.instanceId);
});
test('battlecry does not run on transfer; silence keeps control and death belongs to current owner', () => {
  const f = fixture();
  f.catalog.set('loud', definition('loud', { abilities: [
    { trigger: { on: 'battlecry' }, effects: [{ type: 'gainArmor', amount: 9 }] },
    { trigger: { on: 'deathrattle' }, effects: [{ type: 'gainArmor', amount: 3 }] },
  ] }));
  const target = f.summon(1, 'loud'), result = f.play(target);
  expect(result.state.players.map(owner => owner.hero.armor)).toEqual([0, 0]);
  f.catalog.set('silence', definition('silence', { type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'addStatus', target: { ...chosen, filter: { kind: 'minion' } }, status: 'silenced', duration: 'permanent' },
  ] }] }));
  const silenced = f.play({ ...target, player: 0 }, 0, result.state, 'silence');
  expect(silenced.state.players[0].board[0]!.owner).toBe(0);
  f.catalog.set('kill', definition('kill', { type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'destroy', target: { ...chosen, filter: { kind: 'minion' } } },
  ] }] }));
  const killed = f.play({ ...target, player: 0 }, 0, silenced.state, 'kill');
  expect(killed.events.find(event => event.type === 'minionDied')).toMatchObject({ player: 0, instanceId: target.instanceId });
  expect(killed.state.players[0].hero.armor).toBe(0);
  const again = fixture(); again.catalog.set('loud', f.catalog.get('loud')!);
  const other = again.summon(1, 'loud'), stolen = again.play(other); again.catalog.set('kill', f.catalog.get('kill')!);
  expect(again.play({ ...other, player: 0 }, 0, stolen.state, 'kill').state.players[0].hero.armor).toBe(3);
});
