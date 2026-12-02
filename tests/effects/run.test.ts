import { expect, test } from 'vitest';
import { runEffects } from '../../src/effects/index';
import type { Effect, StatOp } from '../../src/effects/index';
import { context, enemy, FakeApi, friend, source } from './fake';

test('combat, resources, summons, cards and weapons call the API in data order', () => {
  const api = new FakeApi();
  runEffects([
    { type: 'damage', target: 'enemyHero', amount: 3 },
    { type: 'heal', target: 'friendlyHero', amount: 4 },
    { type: 'gainArmor', amount: 5 }, { type: 'loseArmor', amount: 2 },
    { type: 'draw', count: 1 }, { type: 'destroy', target: 'eventTarget' },
    { type: 'summon', cardId: 'token', count: 2 },
    { type: 'createCard', cardId: 'token', zone: 'hand' },
    { type: 'createCard', cardId: 'token', zone: 'deck', position: 'bottom' },
    { type: 'destroyWeapon', side: 'enemy' }, { type: 'destroyWeapon', side: 'friendly' },
  ], context(api, { eventTarget: enemy }));
  expect(api.writes()).toEqual([
    ['damage', source, { kind: 'hero', player: 1 }, 3],
    ['heal', { kind: 'hero', player: 0 }, 4], ['gainArmor', 0, 5], ['loseArmor', 0, 2],
    ['draw', 0, 1], ['destroy', enemy], ['summon', 0, 'token'], ['summon', 0, 'token'],
    ['createCard', 0, 'token', 'hand', undefined], ['createCard', 0, 'token', 'deck', 'bottom'],
    ['destroyWeapon', 1], ['destroyWeapon', 0],
  ]);
});

test.each(['minion', 'spell', 'weapon', 'heroPower'] as const)('%s damage applies spell bonus only to spells', (sourceType) => {
  const api = new FakeApi();
  runEffects([{ type: 'damage', target: 'source', amount: 3 }], context(api, { sourceType }));
  expect(api.writes()).toEqual([['damage', source, source, sourceType === 'spell' ? 5 : 3]]);
  expect(api.calls.some(([name]) => name === 'spellDamage')).toBe(sourceType === 'spell');
});

test('modifiers preserve arbitrary target, operation, negative value, duration and source', () => {
  const api = new FakeApi();
  const hand = { kind: 'card', player: 0, instanceId: 9, zone: 'hand' } as const;
  api.entities.push({ ref: hand });
  runEffects([
    { type: 'modifyStat', target: 'friendlyPlayer', stat: 'maxMana', op: 'add', value: 1, duration: 'nextTurn' },
    { type: 'modifyStat', target: { type: 'chosen', filter: { kind: 'card', zone: 'hand' } },
      stat: 'cost', op: 'add', value: -1, duration: 'permanent' },
    { type: 'addStatus', target: 'eventTarget', status: 'frozen', duration: 'thisTurn' },
    { type: 'removeStatus', target: 'eventTarget', status: 'frozen' },
  ], context(api, { chosenTarget: hand, eventTarget: enemy }));
  expect(api.writes()).toEqual([
    ['addModifier', { kind: 'player', player: 0 }, 'maxMana', 'add', 1, 'nextTurn', source],
    ['addModifier', hand, 'cost', 'add', -1, 'permanent', source],
    ['addStatus', enemy, 'frozen', 'thisTurn', source], ['removeStatus', enemy, 'frozen'],
  ]);
});

test.each(['add', 'set', 'multiply', 'min', 'max'] as StatOp[])('forwards %s without interpreting engine stat math', (op) => {
  const api = new FakeApi();
  runEffects([{ type: 'modifyStat', target: 'enemyPlayer', stat: 'turnTime', op, value: 30,
    duration: { turns: 2 } }], context(api));
  expect(api.writes()).toEqual([['addModifier', { kind: 'player', player: 1 }, 'turnTime', op, 30, { turns: 2 }, source]]);
});

test.each([true, false])('Ледяная игла: frozen=%s selects exactly one branch', (frozen) => {
  const api = new FakeApi();
  api.entities[1]!.statuses = frozen ? ['frozen'] : [];
  runEffects([{ type: 'if', condition: { type: 'targetMatches', filter: { status: 'frozen' } },
    then: [{ type: 'damage', target: 'eventTarget', amount: 3 }],
    else: [{ type: 'addStatus', target: 'eventTarget', status: 'frozen', duration: 'permanent' }],
  }], context(api, { eventTarget: enemy }));
  expect(api.writes()).toEqual([frozen ? ['damage', source, enemy, 3]
    : ['addStatus', enemy, 'frozen', 'permanent', source]]);
});

test('counter condition, nested if, omitted else and sequential reads', () => {
  const api = new FakeApi();
  const effects: Effect[] = [{ type: 'if', condition: { type: 'counterAtLeast', name: 'played', value: 3 },
    then: [{ type: 'if', condition: { type: 'counterAtLeast', name: 'played', value: 4 }, then: [],
      else: [{ type: 'draw', count: 1 }] }] }];
  runEffects(effects, context(api));
  runEffects([{ type: 'if', condition: { type: 'counterAtLeast', name: 'played', value: 99 }, then: [] }], context(api));
  expect(api.writes()).toEqual([['draw', 0, 1]]);
});

test('discover forwards an empty continuation when then is omitted', () => {
  const api = new FakeApi();
  const ctx = context(api);
  const pool = { class: 'mage' } as const;
  runEffects([{ type: 'discover', pool }], ctx);
  expect(api.writes()).toEqual([['discover', 0, pool, [], ctx]]);
});

test('all targets are deduplicated; unsupported or absent targets skip cleanly', () => {
  const api = new FakeApi();
  api.entities.push({ ref: friend });
  runEffects([
    { type: 'heal', target: { type: 'all', filter: { side: 'friendly', kind: 'minion' } }, amount: 1 },
    { type: 'destroy', target: 'eventTarget' },
    { type: 'destroy', target: { type: 'chosen', filter: { side: 'enemy' } } },
    { type: 'damage', target: { type: 'random', filter: { kind: 'weapon' }, count: 3 }, amount: 2 },
  ], context(api));
  expect(api.writes()).toEqual([['heal', source, 1], ['heal', friend, 1]]);
});
