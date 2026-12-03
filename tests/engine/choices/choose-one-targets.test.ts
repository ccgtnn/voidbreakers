import { expect, test } from 'vitest';
import { dispatch, legalActions } from '../../../src/engine/index';
import { fixture, choiceCard, wrath } from './choose-one-fixture';

for (const id of ['wrath', 'spellChoice']) test(`${id}: no available spell branch rejects play without mutation`, () => {
  const f = fixture([choiceCard('spellChoice', wrath)]); const instanceId = f.put(id);
  const snapshot = structuredClone(f.state);
  const action = { type: 'playCard' as const, player: 0 as const, instanceId };
  expect(legalActions(f.state, f.catalog, 0)).not.toContainEqual(action);
  const result = dispatch(f.state, action, f.catalog);
  expect(result.error).toBeDefined(); expect(result.state).toBe(f.state); expect(result.events).toEqual([]);
  expect(f.state).toEqual(snapshot);
});

test('a branch without a target stays available when the other branch has no legal target', () => {
  const effect = structuredClone(wrath);
  if (effect.type !== 'chooseOne') throw new Error('Expected choice');
  effect.options[1]!.effects = [{ type: 'draw', count: 1 }];
  const f = fixture([choiceCard('mixed', effect)]); const pending = f.play('mixed').state;
  expect(legalActions(pending, f.catalog, 0)).toEqual([{ type: 'choose', player: 0, index: 1 }]);
  const invalid = dispatch(pending, { type: 'choose', player: 0, index: 0 }, f.catalog);
  expect(invalid.error).toBeDefined(); expect(invalid.state).toBe(pending);
  expect(dispatch(pending, { type: 'choose', player: 0, index: 1 }, f.catalog).state.players[0].hand).toHaveLength(1);
});

test('battlecry without matching targets still chooses a branch and performs its non-targeted effects', () => {
  const effect = structuredClone(wrath);
  if (effect.type !== 'chooseOne') throw new Error('Expected choice');
  for (const branch of effect.options) for (const item of branch.effects) {
    if (item.type === 'damage') item.target = { type: 'chosen', filter: { kind: 'minion', side: 'enemy' } };
  }
  const f = fixture([choiceCard('cry', effect, 'minion')]); const pending = f.play('cry').state;
  expect(legalActions(pending, f.catalog, 0)).toEqual([0, 1].map(index => ({ type: 'choose', player: 0, index })));
  const result = dispatch(pending, { type: 'choose', player: 0, index: 1 }, f.catalog);
  expect(result.error).toBeUndefined(); expect(result.state.players[0].hand).toHaveLength(1);
  expect(result.state.players[0].board[0]!.damage).toBe(0);
});

test('branch target enumeration agrees with dispatch for heroes, minions, stealth and zones', () => {
  const f = fixture(); const enemy = f.summon(); const friend = f.summon(0);
  f.api.addKeyword(enemy, 'stealth', 'permanent', enemy);
  const pending = f.play().state;
  const actions = legalActions(pending, f.catalog, 0);
  expect(actions).toEqual([0, 1].map(index => ({ type: 'choose', player: 0, index, target: friend })));
  const targets = [undefined, enemy, friend, { ...friend, zone: 'hand' as const },
    { kind: 'hero' as const, player: 1 as const }];
  for (const index of [-1, 0, 1, 2]) for (const target of targets) {
    const action = { type: 'choose' as const, player: 0 as const, index, ...(target ? { target } : {}) };
    expect(!dispatch(pending, action, f.catalog).error).toBe(actions.some(a => JSON.stringify(a) === JSON.stringify(action)));
  }
});

test('targets disappearing before the choice point skip unavailable choices and still finish the spell', () => {
  const card = choiceCard('clear', wrath);
  card.abilities[0]!.effects.unshift({ type: 'destroy', target: { type: 'all', filter: { kind: 'minion' } } });
  const f = fixture([card]); f.summon(); const result = f.play('clear');
  expect(result.error).toBeUndefined(); expect(result.state.pendingChoices).toEqual([]);
  expect(result.events.filter(e => e.type === 'spellResolved')).toHaveLength(1);
});

test('settling cardPlayed may remove the last choice target without stranding the paid spell', () => {
  const card = choiceCard('watched', wrath); card.abilities[0]!.effects.push({ type: 'gainArmor', amount: 3 });
  const f = fixture([card]); f.summon();
  f.api.addTrigger({ kind: 'player', player: 0 }, { trigger: { on: 'cardPlayed', who: 'friendly' }, effects: [
    { type: 'destroy', target: { type: 'all', filter: { kind: 'minion' } } },
  ] }, true, { kind: 'hero', player: 0 });
  const result = f.play('watched');
  expect(result.error).toBeUndefined(); expect(result.state.pendingChoices).toEqual([]);
  expect(result.state.players[0].hero.armor).toBe(3);
  expect(result.events.filter(e => e.type === 'spellResolved')).toHaveLength(1);
  expect(result.state.playContinuation).toBeUndefined();
});
