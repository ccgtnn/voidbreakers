import { expect, test } from 'vitest';
import { createCardInstance, dispatch, getMinionHealth, getStat, hasProperty } from '../../src/engine/index';
import { ability } from './weapon-attack-fixture';
import { rebornFixture } from './reborn-fixture';

function playAgain(f: ReturnType<typeof rebornFixture>, state: typeof f.state, id: string) {
  const card = createCardInstance(state.nextInstanceId++, id);
  state.players[0].hand.push(card);
  return dispatch(state, { type: 'playCard', player: 0, instanceId: card.instanceId }, f.catalog);
}

test('dispatch returns a fresh 1-health instance once; each death rattles once, battlecry never runs', () => {
  const f = rebornFixture();
  const old = f.summon('reborn');
  const first = f.play('kill');
  expect(first.error).toBeUndefined();
  const unit = first.state.players[0].board[0]!;
  expect(unit.instanceId).not.toBe(old.instanceId);
  expect(getMinionHealth(unit)).toBe(1);
  expect(unit.stats.health.base).toBe(5);
  expect(hasProperty(unit, 'reborn')).toBe(false);
  expect(hasProperty(unit, 'taunt')).toBe(true);
  expect(unit.summonedOnTurn).toBe(first.state.turn);
  expect(unit.attacksThisTurn).toBe(0);
  expect(first.events.flatMap(e => e.type === 'armorGained' ? [e.amount] : [])).toEqual([2]);
  expect(first.events.filter(e => e.type === 'minionSummoned')).toHaveLength(1);
  expect(first.state.players[0].graveyard.some(c => c.instanceId === old.instanceId)).toBe(true);
  expect(f.state.players[0].board[0]!.instanceId).toBe(old.instanceId);
  const second = playAgain(f, first.state, 'kill');
  expect(second.error).toBeUndefined();
  expect(second.state.players[0].board).toEqual([]);
  expect(second.events.filter(e => e.type === 'minionSummoned')).toEqual([]);
  expect(second.events.flatMap(e => e.type === 'armorGained' ? [e.amount] : [])).toEqual([2]);
});

test('dispatch restores the position between living neighbours', () => {
  const f = rebornFixture();
  f.summon('guard'); f.summon('reborn'); f.summon('token');
  f.state.players[0].board[1]!.destroyed = true;
  const result = f.play('noop');
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].board.map(unit => unit.cardId)).toEqual(['guard', 'reborn', 'token']);
});

test('silence before death removes reborn and deathrattle', () => {
  const f = rebornFixture();
  f.summon('reborn');
  const silence = f.play('silence');
  expect(silence.events).toContainEqual(expect.objectContaining({ type: 'statusLost', status: 'reborn', reason: 'silenced' }));
  const result = playAgain(f, silence.state, 'kill');
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].board).toEqual([]);
  expect(result.events.filter(e => e.type === 'minionSummoned' || e.type === 'armorGained')).toEqual([]);
});

test('old buffs, granted keywords, statuses and registered rattles do not transfer; live auras reapply', () => {
  const f = rebornFixture();
  const target = f.summon('reborn'); f.summon('banner');
  f.api.addModifier(target, 'attack', 'add', 10, 'permanent', target);
  f.api.addModifier(target, 'health', 'add', 10, 'permanent', target);
  f.api.addKeyword(target, 'windfury', 'permanent', target);
  f.api.addStatus(target, 'frozen', 'permanent', target);
  f.api.addTrigger(target, ability('deathrattle', [{ type: 'gainArmor', amount: 3 }]), false, target);
  f.state.players[0].board[0]!.destroyed = true;
  const result = f.play('noop');
  expect(result.error).toBeUndefined();
  const unit = result.state.players[0].board[0]!;
  expect(unit.cardId).toBe('reborn');
  expect(getStat(unit.stats.attack)).toBe(5);
  expect(getMinionHealth(unit)).toBe(3); // 1 base remaining health + the current +2 health aura.
  expect(unit.stats.attack.modifiers.every(m => m.aura)).toBe(true);
  expect(unit.grantedKeywords ?? []).toEqual([]);
  expect(unit.statuses).toEqual([]);
  expect(unit.triggers).toEqual([]);
  expect(result.events.flatMap(e => e.type === 'armorGained' ? [e.amount] : [])).toEqual([2, 3]);
});

test('simultaneous deaths keep original neighbours even when play order differs from board order', () => {
  const f = rebornFixture();
  f.summon('other'); f.summon('guard'); f.summon('reborn'); f.summon('token');
  const board = f.state.players[0].board;
  [board[0], board[2]] = [board[2]!, board[0]!];
  board[0]!.destroyed = board[2]!.destroyed = true;
  const result = f.play('noop');
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].board.map(unit => unit.cardId)).toEqual(['reborn', 'guard', 'other', 'token']);
  expect(result.events.filter(e => e.type === 'minionDied')).toHaveLength(2);
  expect(result.events.flatMap(e => e.type === 'minionSummoned' ? [e.cardId] : [])).toEqual(['other', 'reborn']);
});

test('all rattles precede all returns across both players', () => {
  const f = rebornFixture();
  f.summon('reborn'); f.summon('reborn', 1);
  const result = f.play('kill');
  expect(result.error).toBeUndefined();
  const types = result.events.map(e => e.type);
  expect(types.lastIndexOf('armorGained')).toBeLessThan(types.indexOf('minionSummoned'));
  expect(result.state.players.map(p => p.board.length)).toEqual([1, 1]);
  expect(result.state.players.map(p => getMinionHealth(p.board[0]!))).toEqual([1, 1]);
});

test('rattle summons can fill all slots before reborn; a failed return does not allocate an id', () => {
  const f = rebornFixture();
  f.summon('reborn'); f.summon('filler');
  const result = f.play('kill');
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].board.map(unit => unit.cardId)).toEqual(Array(7).fill('token'));
  expect(result.state.nextInstanceId).toBe(f.state.nextInstanceId + 7);
  expect(result.events.filter(e => e.type === 'minionSummoned')).toHaveLength(7);
});

test('only the first eligible return fits the remaining slot', () => {
  const f = rebornFixture();
  f.summon('other'); f.summon('reborn');
  f.state.players[0].stats.boardSlots.base = 1;
  const result = f.play('kill');
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].board.map(unit => unit.cardId)).toEqual(['other']);
  expect(result.events.filter(e => e.type === 'minionSummoned')).toHaveLength(1);
});

test('returned instances emit normal summon events and refresh their own auras', () => {
  const f = rebornFixture();
  const banner = f.summon('banner');
  f.api.addKeyword(banner, 'reborn', 'permanent', banner);
  const observer = f.summon('guard');
  f.api.addTrigger(observer, { trigger: { on: 'minionSummoned', who: 'friendly' },
    effects: [{ type: 'gainArmor', amount: 7 }] }, false, observer);
  f.state.players[0].board[0]!.destroyed = true;
  const result = f.play('noop');
  expect(result.error).toBeUndefined();
  const [fresh, guard] = result.state.players[0].board;
  expect(fresh!.cardId).toBe('banner');
  expect(getStat(guard!.stats.attack)).toBe(6);
  expect(getMinionHealth(fresh!)).toBe(3);
  expect(result.events.flatMap(e => e.type === 'armorGained' ? [e.amount] : [])).toEqual([7]);
});
