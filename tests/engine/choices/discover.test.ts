import { expect, test } from 'vitest';
import type { Action } from '../../../src/engine/index';
import { createEffectApi, dispatch, getStat } from '../../../src/engine/index';
import { catalog, fixture } from './fixture';

test('offers three distinct filtered non-token cards, deterministic across identical actions', () => {
  const a = fixture().play(), b = fixture().play();
  expect(a).toEqual(b);
  const choice = a.state.pendingChoices[0]!;
  expect(choice.kind).toBe('discover');
  if (choice.kind !== 'discover') throw new Error('Expected discover');
  expect(new Set(choice.options).size).toBe(3);
  for (const id of choice.options) expect(['a', 'b', 'c', 'd']).toContain(id);
  expect(a.events).toContainEqual({ type: 'discoverOffered', player: 0, options: choice.options });
  expect(JSON.parse(JSON.stringify(a.state))).toEqual(a.state);
});

test('blocks other actions and wrong choices without mutation, while either player can concede', () => {
  const pending = fixture().play().state;
  const snapshot = structuredClone(pending);
  const actions: Action[] = [{ type: 'endTurn', player: 0 }, { type: 'playCard', player: 0, instanceId: 99 },
    { type: 'attack', player: 0, attacker: { kind: 'hero', player: 0 }, defender: { kind: 'hero', player: 1 } },
    { type: 'choose', player: 1, index: 0 }, { type: 'choose', player: 0, index: -1 },
    { type: 'choose', player: 0, index: 3 }, { type: 'choose', player: 0, index: 0.5 },
    { type: 'mulligan', player: 0, replace: [] }];
  for (const action of actions) {
    const result = dispatch(pending, action, catalog);
    expect(result.error).toBeDefined(); expect(result.state).toBe(pending); expect(result.events).toEqual([]);
  }
  expect(pending).toEqual(snapshot);
  for (const player of [0, 1] as const) expect(dispatch(pending, { type: 'concede', player }, catalog).state.winner).toBe(player === 0 ? 1 : 0);
});

test('choose creates the chosen hand card, applies then and consumes the queue head', () => {
  const pending = fixture().play().state;
  const choice = pending.pendingChoices[0]!;
  if (choice.kind !== 'discover') throw new Error('Expected discover');
  const result = dispatch(pending, { type: 'choose', player: 0, index: 1 }, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.pendingChoices).toEqual([]);
  const card = result.state.players[0].hand[0]!;
  expect(card.cardId).toBe(choice.options[1]);
  expect(getStat(card.stats.cost!)).toBe(2);
  expect(result.events).toContainEqual({ type: 'discoverChosen', player: 0, index: 1, cardId: card.cardId });
  expect(dispatch(result.state, { type: 'choose', player: 0, index: 0 }, catalog).error).toBeDefined();
});

test('a full hand burns the chosen card and skips hand-targeted continuation effects', () => {
  const pending = fixture().play().state;
  pending.players[0].stats.handLimit.base = 0;
  const choice = pending.pendingChoices[0]!;
  if (choice.kind === 'discover') choice.then.push({ type: 'gainArmor', amount: 2 });
  const result = dispatch(pending, { type: 'choose', player: 0, index: 0 }, catalog);
  expect(result.state.players[0].hand).toEqual([]);
  expect(result.state.players[0].hero.armor).toBe(2);
  expect(result.events.some((event) => event.type === 'cardBurned')).toBe(true);
  expect(result.state.players[0].graveyard.at(-1)!.stats).toEqual({});
  expect(result.state.pendingChoices).toEqual([]);
});

test('two discovers queue FIFO and the second continuation keeps its source snapshot', () => {
  const pending = fixture().play('double').state;
  expect(pending.pendingChoices).toHaveLength(2);
  const second = pending.pendingChoices[1];
  const first = dispatch(pending, { type: 'choose', player: 0, index: 0 }, catalog);
  expect(first.state.pendingChoices).toEqual([second]);
  const result = dispatch(first.state, { type: 'choose', player: 0, index: 1 }, catalog);
  expect(result.state.pendingChoices).toEqual([]);
  expect(result.state.players[0].hand.map((card) => getStat(card.stats.cost!))).toEqual([2, 2]);
});

test('no candidates do nothing; pools with fewer than three offer every eligible card', () => {
  const f = fixture();
  const events: Parameters<typeof createEffectApi>[2] = [];
  const small = new Map([['a', catalog.get('a')!]]);
  const api = createEffectApi(f.state, small, events);
  const context = { api, player: 0 as const, source: { kind: 'hero' as const, player: 0 as const }, sourceType: 'spell' as const };
  const rng = structuredClone(f.state.rng);
  api.discover!(0, { class: 'warrior' }, [], context);
  expect(f.state.pendingChoices).toEqual([]); expect(events).toEqual([]); expect(f.state.rng).toEqual(rng);
  api.discover!(0, {}, [], context);
  expect(events).toEqual([{ type: 'discoverOffered', player: 0, options: ['a'] }]);
});

test('deathrattle offers discover after removal, leaves a settled board and retains the dead source', () => {
  const f = fixture();
  f.api.summon(0, 'lastDig');
  const source = { kind: 'minion' as const, player: 0 as const, instanceId: f.state.players[0].board[0]!.instanceId };
  f.api.destroy(source);
  const offered = f.play('coin');
  expect(offered.state.players[0].board).toEqual([]);
  expect(offered.events.findIndex((event) => event.type === 'minionDied'))
    .toBeLessThan(offered.events.findIndex((event) => event.type === 'discoverOffered'));
  const choice = offered.state.pendingChoices[0]!;
  expect(choice).toMatchObject({ source, sourceType: 'minion' });
  expect(dispatch(offered.state, { type: 'choose', player: 0, index: 0 }, catalog).error).toBeUndefined();
});


test('a discover offered mid-death-phase does not interrupt later deathrattles or death waves', () => {
  const f = fixture();
  f.api.summon(0, 'lastDig'); f.api.summon(0, 'unit');
  const source = { kind: 'minion' as const, player: 0 as const, instanceId: f.state.players[0].board[0]!.instanceId };
  f.api.addTrigger(source, { trigger: { on: 'deathrattle' }, effects: [
    { type: 'damage', target: { type: 'all', filter: { kind: 'minion' } }, amount: 5 },
  ] }, true, source);
  f.api.destroy(source);
  const result = f.play('coin');
  expect(result.state.players[0].board).toEqual([]);
  expect(result.state.pendingChoices).toHaveLength(1);
  expect(result.events.filter((event) => event.type === 'minionDied')).toHaveLength(2);
  expect(result.events.findIndex((event) => event.type === 'discoverOffered'))
    .toBeLessThan(result.events.map((event) => event.type).lastIndexOf('minionDied'));
});
