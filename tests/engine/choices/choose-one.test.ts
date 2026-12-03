import { expect, test } from 'vitest';
import { dispatch, legalActions, getStat } from '../../../src/engine/index';
import type { Action } from '../../../src/engine/index';
import { cloneState } from '../../../src/engine/clone';
import { choiceCard, fixture, wrath } from './choose-one-fixture';

for (const index of [0, 1]) test(`Wrath branch ${index}: choice and target are one atomic action`, () => {
  const f = fixture(); const target = f.summon();
  const offered = f.play();
  expect(offered.error).toBeUndefined();
  expect(offered.state.players[1].board[0]!.damage).toBe(0);
  expect(offered.state.players[0].manaSpent).toBe(0);
  expect(offered.events.some(e => e.type === 'spellResolved')).toBe(false);
  const actions = legalActions(offered.state, f.catalog, 0);
  expect(actions).toEqual([0, 1].map(index => ({ type: 'choose', player: 0, index, target })));
  expect(legalActions(offered.state, f.catalog, 1)).toEqual([]);
  for (const action of actions) expect(dispatch(offered.state, action, f.catalog).error).toBeUndefined();
  const result = dispatch(offered.state, { type: 'choose', player: 0, index, target }, f.catalog);
  expect(result.state.pendingChoices).toEqual([]);
  expect(result.state.playContinuation).toBeUndefined();
  expect(result.state.players[1].board[0]!.damage).toBe(index === 0 ? 3 : 1);
  expect(result.state.players[0].hand).toHaveLength(index);
  expect(result.state.players[0].graveyard.map(c => c.cardId)).toEqual(['wrath']);
  expect(result.events.filter(e => e.type === 'spellResolved')).toHaveLength(1);
});

test('invalid index, target, owner and interleaved actions retain identity, RNG and events', () => {
  const f = fixture(); const target = f.summon(); const state = f.play().state;
  const snapshot = structuredClone(state);
  const invalid: Action[] = [
    ...[-1, 2, 0.5, NaN, Infinity].map(index => ({ type: 'choose' as const, player: 0 as const, index, target })),
    { type: 'choose', player: 0, index: 0 },
    { type: 'choose', player: 1, index: 0, target },
    { type: 'choose', player: 0, index: 0, target: { kind: 'hero', player: 1 } },
    { type: 'choose', player: 0, index: 0, target: { ...target, zone: 'hand' } },
    { type: 'choose', player: 0, index: 0, target: { ...target, instanceId: 9999 } },
    { type: 'endTurn', player: 0 }, { type: 'mulligan', player: 0, replace: [] },
  ];
  for (const action of invalid) {
    const result = dispatch(state, action, f.catalog);
    expect(result.error).toBeDefined(); expect(result.state).toBe(state); expect(result.events).toEqual([]);
  }
  expect(state).toEqual(snapshot);
  expect(dispatch(state, { type: 'concede', player: 1 }, f.catalog).state.winner).toBe(0);
});

for (const index of [0, 1]) test(`Lore branch ${index}: target-free draw or chosen healing`, () => {
  const f = fixture(); f.state.players[0].hero.damage = 10;
  const pending = f.play('lore').state;
  const target = { kind: 'hero' as const, player: 0 as const };
  const result = dispatch(pending, { type: 'choose', player: 0, index, ...(index ? { target } : {}) }, f.catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hand).toHaveLength(index ? 0 : 2);
  expect(result.state.players[0].hero.damage).toBe(index ? 5 : 10);
  expect(dispatch(pending, { type: 'choose', player: 0, index: 0, target }, f.catalog).error).toBeDefined();
});

for (const index of [0, 1]) test(`Claw branch ${index} retains the played minion as source`, () => {
  const f = fixture(); const pending = f.play('claw').state;
  const result = dispatch(pending, { type: 'choose', player: 0, index }, f.catalog);
  expect(result.error).toBeUndefined();
  const minion = result.state.players[0].board[0]!;
  expect(getStat(minion.stats.health!)).toBe(index ? 7 : 5);
  expect(minion.grantedKeywords?.map(k => k.keyword)).toEqual([index ? 'taunt' : 'charge']);
});

test('cloneState and JSON preserve independent nested branches, targets and play continuation', () => {
  const f = fixture(); f.summon(); const state = f.play().state;
  const clone = cloneState(state); const restored = JSON.parse(JSON.stringify(state)) as typeof state;
  expect(clone).toEqual(state); expect(restored).toEqual(state);
  const choice = clone.pendingChoices[0]!;
  if (choice.kind !== 'chooseOne') throw new Error('Expected effect choice');
  choice.branches[0]!.label = 'changed'; choice.then.push({ effects: [{ type: 'gainArmor', amount: 99 }] });
  choice.source.instanceId = 999;
  clone.playContinuation!.card.cardId = 'changed';
  expect(clone).not.toEqual(state);
  const action = legalActions(state, f.catalog, 0)[0]!;
  expect(dispatch(restored, action, f.catalog)).toEqual(dispatch(state, action, f.catalog));
  expect(f.catalog.get('wrath')).toEqual(choiceCard('wrath', wrath));
});
