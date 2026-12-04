import { expect, test } from 'vitest';
import { createEffectApi, dispatch, getStat } from '../../src/engine/index';
import { definition } from './catalog';
import { chosen, fixture, hero, take } from './take-control-fixture';

test('native auras and triggers follow the new side and external auras follow the new position', () => {
  const f = fixture();
  f.catalog.set('aura', definition('aura', { auras: [
    { scope: { kind: 'minion', side: 'friendly', excludeSource: true }, stat: 'attack', op: 'add', value: 2 },
  ], abilities: [{ trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [{ type: 'gainArmor', amount: 3 }] }] }));
  f.catalog.set('neighbor', definition('neighbor', { auras: [
    { scope: { kind: 'minion', adjacentToSource: true }, stat: 'attack', op: 'add', value: 4 },
  ] }));
  const own = f.summon(0), neighbor = f.summon(0, 'neighbor'), target = f.summon(1, 'aura'), enemy = f.summon(1);
  const result = f.play(target);
  expect(getStat(result.state.players[0].board[0]!.stats.attack)).toBe(8); // native +2 and neighbor +4
  expect(getStat(result.state.players[0].board[2]!.stats.attack)).toBe(7); // base 3, adjacent external +4
  expect(getStat(result.state.players[1].board[0]!.stats.attack)).toBe(2);
  const end = dispatch(result.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(end.state.players.map(owner => owner.hero.armor)).toEqual([3, 0]);
  expect(end.state.players[0].board.map(m => m.instanceId)).toEqual([own.instanceId, neighbor.instanceId, target.instanceId]);
  expect(end.state.players[1].board[0]!.instanceId).toBe(enemy.instanceId);
});
test('whileSourceAlive follows stable ID, historical provenance stays unchanged and expires on physical death', () => {
  const f = fixture(); const source = f.summon(1), recipient = f.summon(1);
  f.api.addModifier(recipient, 'attack', 'add', 3, 'whileSourceAlive', source);
  f.api.addKeyword(recipient, 'taunt', 'whileSourceAlive', source);
  const before = structuredClone(f.state.players[1].board[1]!), result = f.play(source);
  expect(result.state.players[1].board[0]!.stats.attack.modifiers).toEqual(before.stats.attack.modifiers);
  expect(result.state.players[1].board[0]!.grantedKeywords).toEqual(before.grantedKeywords);
  f.catalog.set('kill', definition('kill', { type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'destroy', target: { ...chosen, filter: { kind: 'minion' } } },
  ] }] }));
  const killed = f.play({ ...source, player: 0 }, 0, result.state, 'kill');
  expect(killed.state.players[1].board[0]!.stats.attack.modifiers).toEqual([]);
  expect(killed.state.players[1].board[0]!.grantedKeywords).toEqual([]);
});
test('stored absolute expiry is not extended by changing the target controller', () => {
  const f = fixture(); const target = f.summon(1);
  f.api.addModifier(target, 'attack', 'add', 3, 'nextTurn', hero(1));
  const deadline = f.state.players[1].board[0]!.stats.attack.modifiers[0]!.expiresOnTurn;
  const result = f.play(target);
  expect(result.state.players[0].board[0]!.stats.attack.modifiers[0]!.expiresOnTurn).toBe(deadline);
  const a = dispatch(result.state, { type: 'endTurn', player: 0 }, f.catalog);
  const b = dispatch(a.state, { type: 'endTurn', player: 1 }, f.catalog);
  expect(b.state.players[0].board[0]!.stats.attack.modifiers).toEqual([]);
});
test('attached registrations move with the carrier, player registrations stay and historical sources are not rewritten', () => {
  const f = fixture(); const target = f.summon(1);
  f.api.addTrigger(target, { trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [
    { type: 'modifyStat', target: 'source', stat: 'attack', op: 'add', value: 1, duration: 'permanent' },
  ] }, true, target);
  f.api.addTrigger({ kind: 'player', player: 1 }, { trigger: { on: 'turnEnd', whose: 'friendly' },
    effects: [{ type: 'gainArmor', amount: 4 }] }, false, target);
  const registrations = structuredClone(f.state.players[1].triggers), result = f.play(target);
  expect(result.state.players[0].board[0]!.triggers[0]!.source).toEqual(target);
  expect(result.state.players[1].triggers).toEqual(registrations);
  let end = dispatch(result.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(getStat(end.state.players[0].board[0]!.stats.attack)).toBe(3);
  expect(end.state.players[0].board[0]!.triggers).toEqual([]);
  end = dispatch(end.state, { type: 'endTurn', player: 1 }, f.catalog);
  expect(end.state.players.map(owner => owner.hero.armor)).toEqual([0, 4]);
  expect(end.state.players[1].triggers[0]!.source).toEqual(target);
});
test('a later effect can target the same chosen identity while stale public action references are rejected', () => {
  const f = fixture(); const target = f.summon(1);
  f.catalog.set('chain', definition('chain', { type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects: [take,
    { type: 'modifyStat', target: { ...chosen, filter: { kind: 'minion' } }, stat: 'attack', op: 'add', value: 3, duration: 'permanent' },
  ] }] }));
  const result = f.play(target, 0, f.state, 'chain');
  expect(result.error).toBeUndefined(); expect(getStat(result.state.players[0].board[0]!.stats.attack)).toBe(5);
  expect(createEffectApi(result.state, f.catalog, []).currentRef!(target)).toEqual({ ...target, player: 0 });
});
test('historical minion source keeps provenance while Lifesteal and its own damage triggers use current identity', () => {
  const f = fixture();
  f.catalog.set('leech', definition('leech', { keywords: ['lifesteal'], abilities: [
    { trigger: { on: 'dealtDamage', who: 'source' }, effects: [{ type: 'gainArmor', amount: 1 }] },
  ] }));
  const target = f.summon(1, 'leech'); f.state.players[0].hero.damage = 5;
  f.api.addTrigger(target, { trigger: { on: 'turnEnd', whose: 'friendly' },
    effects: [{ type: 'damage', target: 'enemyHero', amount: 2 }] }, true, target);
  const stolen = f.play(target), end = dispatch(stolen.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(end.error).toBeUndefined();
  expect(end.events.find(event => event.type === 'heroDamaged')).toMatchObject({ player: 1, source: target, amount: 2 });
  expect(end.state.players[0].hero.damage).toBe(3);
  expect(end.state.players[0].hero.armor).toBe(1);
  expect(end.state.players[1].hero.armor).toBe(0);
});
test('transfer and subsequent independent branches preserve nested data and input state', () => {
  const f = fixture(); const target = f.summon(1);
  f.api.addModifier(target, 'attack', 'add', 2, { turns: 2 }, target);
  const result = f.play(target), before = structuredClone(result.state);
  const a = dispatch(result.state, { type: 'endTurn', player: 0 }, f.catalog);
  const b = dispatch(result.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(a).toEqual(b); expect(result.state).toEqual(before);
  a.state.players[0].board[0]!.stats.attack.modifiers[0]!.source.player = 0;
  expect(b.state.players[0].board[0]!.stats.attack.modifiers[0]!.source.player).toBe(1);
  expect(f.state.players[1].board[0]!.stats.attack.modifiers[0]!.source.player).toBe(1);
});

test('a condition after control checks the chosen minion on its current side and status', () => {
  const f = fixture(); const target = f.summon(1);
  f.api.addStatus(target, 'frozen', 'permanent', hero(1));
  f.catalog.set('conditional-control', definition('conditional-control', { type: 'spell', cost: 0,
    abilities: [{ trigger: { on: 'spell' }, effects: [take,
      { type: 'if', condition: { type: 'targetMatches',
        filter: { kind: 'minion', side: 'friendly', status: 'frozen' } },
      then: [{ type: 'gainArmor', amount: 4 }], else: [{ type: 'gainArmor', amount: 9 }] },
    ] }] }));
  const result = f.play(target, 0, f.state, 'conditional-control');
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].board[0]!.instanceId).toBe(target.instanceId);
  expect(result.state.players[0].hero.armor).toBe(4);
  expect(target.player).toBe(1);
});
