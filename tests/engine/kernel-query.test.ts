import { expect, test } from 'vitest';
import type { Filter } from '../../src/effects/index';
import { createStat } from '../../src/engine/index';
import { hero, setup } from './kernel-fixture';

function populated() {
  const fixture = setup();
  const { api, state, summon, context } = fixture;
  const left = summon(0), center = summon(0, 'shield'), right = summon(0, 'mage'), enemy = summon(1);
  context.source = left;
  api.damage(hero, enemy, 2);
  api.addStatus(enemy, 'frozen', 'permanent', hero);
  api.addStatus(hero, 'immune', 'permanent', hero);
  api.addModifier(left, 'attack', 'set', 8, 'permanent', hero);
  api.createCard(0, 'mage', 'hand');
  api.createCard(0, 'blade', 'deck');
  api.createCard(0, 'frost', 'hand');
  state.players[0].graveyard.push(state.players[0].hand.pop()!);
  state.players[0].weapon = { instanceId: state.nextInstanceId++, cardId: 'blade', stats: {
    attack: createStat(4), durability: createStat(3),
  } };
  return { ...fixture, left, center, right, enemy };
}

test('query applies side relative to context and character includes heroes plus minions', () => {
  const { api, context, left, center, right, enemy } = populated();
  expect(api.query({ kind: 'minion', side: 'friendly' }, context)).toEqual([left, center, right]);
  expect(api.query({ kind: 'minion', side: 'enemy' }, context)).toEqual([enemy]);
  expect(api.query({ kind: 'minion', side: 'any' }, context)).toHaveLength(4);
  expect(api.query({ kind: 'character' }, context)).toHaveLength(6);
  expect(api.query({ kind: 'hero' }, context)).toHaveLength(2);
  expect(api.query({ kind: 'player' }, context)).toHaveLength(2);
  expect(api.query({ kind: 'weapon' }, context)).toHaveLength(1);
  context.player = 1;
  expect(api.query({ kind: 'minion', side: 'friendly' }, context)).toEqual([enemy]);
});

test('card queries cover hand/deck/graveyard, catalog class/type and preserve lazy stats', () => {
  const { api, state, context } = populated();
  const snapshot = structuredClone(state);
  expect(api.query({ kind: 'card' }, context)).toEqual([]);
  expect(api.query({}, context).some((ref) => ref.kind === 'card')).toBe(false);
  for (const zone of ['hand', 'deck', 'graveyard'] as const) {
    expect(api.query({ kind: 'card', zone }, context)).toEqual([
      { kind: 'card', player: 0, instanceId: state.players[0][zone][0]!.instanceId, zone },
    ]);
  }
  expect(api.query({ kind: 'card', zone: 'graveyard', cardType: 'spell', class: 'mage' }, context)).toEqual([
    { kind: 'card', player: 0, instanceId: state.players[0].graveyard[0]!.instanceId, zone: 'graveyard' },
  ]);
  expect(api.query({ kind: 'card', zone: 'board' }, context)).toEqual([]);
  expect(api.query({ kind: 'minion', zone: 'hand' }, context)).toEqual([]);
  expect(api.query({ kind: 'card', zone: 'deck', attackAtLeast: 4 }, context)).toHaveLength(1);
  expect(api.query({ kind: 'card', zone: 'hand', keyword: 'spellDamage' }, context)).toHaveLength(1);
  expect(state).toEqual(snapshot);
});

test('query ANDs keyword/status/damaged/attack/exclusion and catalog predicates', () => {
  const { api, context, left, center, right, enemy } = populated();
  const cases: [Filter, unknown[]][] = [
    [{ kind: 'minion', keyword: 'taunt' }, [center]],
    [{ kind: 'minion', keyword: 'spellDamage' }, [right]],
    [{ kind: 'minion', status: 'frozen' }, [enemy]],
    [{ kind: 'hero', status: 'immune' }, [hero]],
    [{ kind: 'minion', damaged: true }, [enemy]],
    [{ kind: 'minion', damaged: false }, [left, center, right]],
    [{ kind: 'minion', attackAtLeast: 8 }, [left]],
    [{ kind: 'minion', side: 'friendly', excludeSource: true }, [center, right]],
    [{ kind: 'minion', cardType: 'minion', class: 'warrior', keyword: 'taunt' }, [center]],
    [{ kind: 'minion', damaged: true, side: 'friendly' }, []],
  ];
  for (const [filter, expected] of cases) expect(api.query(filter, context)).toEqual(expected);
});

test('adjacency follows array order, respects sides and excludes the center', () => {
  const { api, state, context, left, center, right, enemy } = populated();
  expect(api.query({ kind: 'minion', adjacentTo: center }, context)).toEqual([left, right]);
  expect(api.query({ kind: 'minion', adjacentTo: left }, context)).toEqual([center]);
  expect(api.query({ kind: 'minion', side: 'enemy', adjacentTo: center }, context)).toEqual([]);
  expect(api.query({ kind: 'minion', adjacentTo: enemy }, context)).toEqual([]);
  state.players[0].board.reverse();
  expect(api.query({ kind: 'minion', adjacentTo: center }, context)).toEqual([right, left]);
  state.players[0].board.splice(1, 1);
  expect(api.query({ adjacentTo: center }, context)).toEqual([]);
});
