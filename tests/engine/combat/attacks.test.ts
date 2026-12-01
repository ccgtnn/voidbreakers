import { expect, test } from 'vitest';
import { createStat, dispatch, getStat } from '../../../src/engine/index';
import { catalog, end, fixture, hero } from './fixture';

test('minions exchange damage and emit declaration/completion around both hits', () => {
  const { state, fight } = fixture();
  const before = structuredClone(state);
  const result = fight();
  expect(result.error).toBeUndefined();
  expect(state).toEqual(before);
  expect(result.state.players.map((p) => p.board[0]!.damage)).toEqual([3, 3]);
  expect(result.events.map((e) => e.type)).toEqual(['attackDeclared', 'minionDamaged', 'minionDamaged', 'attackCompleted']);
  expect(result.state.players[0].board[0]!.attacksThisTurn).toBe(1);
});

test('lethal defenders still retaliate; both deaths occur after completion', () => {
  const { own, enemy, fight } = fixture();
  own.stats.health.base = enemy.stats.health.base = 3;
  const result = fight();
  expect(result.state.players.map((p) => p.board.length)).toEqual([0, 0]);
  expect(result.state.players.map((p) => p.graveyard.length)).toEqual([1, 1]);
  expect(result.events.map((e) => e.type)).toEqual(['attackDeclared', 'minionDamaged', 'minionDamaged',
    'attackCompleted', 'minionDied', 'minionDied']);
});

test('defending hero never retaliates and lethal hero damage ends match after completion', () => {
  const { state, fight } = fixture();
  state.players[1].hero.stats.attack.base = 20;
  state.players[1].hero.damage = 28;
  const result = fight({ defender: hero(1) });
  expect(result.state.players[0].board[0]!.damage).toBe(0);
  expect(result.state.winner).toBe(0);
  expect(result.events.map((e) => e.type)).toEqual(['attackDeclared', 'heroDamaged', 'attackCompleted', 'matchEnded']);
});

test.each(['inactive', 'zero', 'repeat', 'frozen', 'dormant', 'friendly', 'foreign', 'card', 'zone', 'dead', 'stealth'])(
  '%s attack fails with identical state and empty events', (reason) => {
    const { state, own, enemy, attacker, defender, fight, api } = fixture();
    if (reason === 'inactive') state.activePlayer = 1;
    if (reason === 'zero') own.stats.attack.base = 0;
    if (reason === 'repeat') own.attacksThisTurn = 1;
    if (reason === 'frozen' || reason === 'dormant') api.addStatus(attacker, reason, 'permanent', attacker);
    if (reason === 'stealth') api.addStatus(defender, 'stealth', 'permanent', defender);
    if (reason === 'dead') enemy.damage = 5;
    const before = structuredClone(state);
    const result = fight(reason === 'friendly' ? { defender: attacker } : reason === 'foreign' ? { attacker: defender }
      : reason === 'card' ? { attacker: { ...attacker, kind: 'card' } }
      : reason === 'zone' ? { defender: { ...defender, zone: 'hand' } } : {});
    expect(result.error).toBeTruthy();
    expect(result.state).toBe(state);
    expect(state).toEqual(before);
    expect(result.events).toEqual([]);
  });

test('taunt is mandatory, but a stealthed taunt does not protect the hero', () => {
  const { enemy, defender, api, fight } = fixture();
  enemy.keywords.push('taunt');
  expect(fight({ defender: hero(1) }).error).toBeTruthy();
  expect(fight().error).toBeUndefined();
  api.addStatus(defender, 'stealth', 'permanent', defender);
  expect(fight({ defender: hero(1) }).error).toBeUndefined();
  expect(fight().error).toBeTruthy();
});

test('attacking removes stealth', () => {
  const { api, attacker, fight } = fixture();
  api.addStatus(attacker, 'stealth', 'permanent', attacker);
  expect(fight().state.players[0].board[0]!.statuses).toEqual([]);
});

test.each(['none', 'charge', 'rush'] as const)('summoning sickness: %s', (keyword) => {
  const { state, own, fight } = fixture();
  own.summonedOnTurn = state.turn;
  if (keyword !== 'none') own.keywords.push(keyword);
  expect(Boolean(fight().error)).toBe(keyword === 'none');
  expect(Boolean(fight({ defender: hero(1) }).error)).toBe(keyword !== 'charge');
});

test('windfury permits exactly two attacks and own turn resets attack counters', () => {
  const { own, fight } = fixture();
  own.keywords.push('windfury');
  const first = fight({ defender: hero(1) });
  const second = fight({ defender: hero(1) }, first.state);
  expect(second.error).toBeUndefined();
  expect(second.state.players[0].board[0]!.attacksThisTurn).toBe(2);
  const third = fight({ defender: hero(1) }, second.state);
  expect(third.error).toBeTruthy();
  expect(third.state).toBe(second.state);
  expect(third.events).toEqual([]);
  const next = end(end(second.state).state);
  expect(next.state.players[0].board[0]!.attacksThisTurn).toBe(0);
});

test('hero uses its attack plus weapon, spends durability modifier, and weapon breaks at zero', () => {
  const { state, fight } = fixture();
  state.players[0].hero.stats.attack.base = 2;
  state.players[0].weapon = { instanceId: 99, cardId: 'blade',
    stats: { attack: createStat(4), durability: createStat(2) } };
  const first = fight({ attacker: hero(0), defender: hero(1) });
  expect(first.state.players[1].hero.damage).toBe(6);
  expect(first.state.players[0].weapon!.stats.durability.modifiers[0]).toMatchObject({ op: 'add', value: -1, duration: 'permanent' });
  expect(getStat(first.state.players[0].weapon!.stats.durability)).toBe(1);
  const repeat = fight({ attacker: hero(0), defender: hero(1) }, first.state);
  expect(repeat.error).toBeTruthy();
  expect(repeat.state).toBe(first.state);
  const next = end(end(first.state).state).state;
  expect(next.players[0].hero.attacksThisTurn).toBe(0);
  const second = fight({ attacker: hero(0), defender: hero(1) }, next);
  expect(second.state.players[0].weapon).toBeNull();
  expect(second.state.players[0].graveyard.at(-1)?.cardId).toBe('blade');
  expect(second.events.at(-1)?.type).toBe('weaponDestroyed');
});

test('hero without a weapon attacks minion, receives retaliation, and cannot attack with zero attack', () => {
  const { state, fight } = fixture();
  expect(fight({ attacker: hero(0) }).error).toBeTruthy();
  state.players[0].hero.stats.attack.base = 2;
  const result = fight({ attacker: hero(0) });
  expect(result.state.players[0].hero.damage).toBe(3);
  expect(result.state.players[1].board[0]!.damage).toBe(2);
  const invalid = dispatch(result.state, { type: 'attack', player: 2 as 0, attacker: hero(0), defender: hero(1) }, catalog);
  expect(invalid.state).toBe(result.state);
  expect(invalid.error).toBeTruthy();
});
