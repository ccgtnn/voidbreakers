import { expect, test } from 'vitest';
import { validateCard } from '../../../src/effects/index';
import type { Effect, EntityRef } from '../../../src/effects/index';
import { dispatch, legalActions } from '../../../src/engine/index';
import { choiceCard, fixture, wrath } from './choose-one-fixture';

const armor: Effect = { type: 'gainArmor', amount: 4 };
const summon: Effect = { type: 'summon', cardId: 'unit', count: 1 };
const condition = { type: 'countAtLeast', filter: { kind: 'minion' }, value: 1 } as const;
const gated: Effect = { type: 'if', condition, then: [wrath], else: [armor] };

function setup(effects: Effect[]) {
  const card = choiceCard('preflight', effects[0]!);
  card.cost = 2; card.abilities[0]!.effects = effects;
  expect(validateCard(card)).toEqual([]);
  const f = fixture([card]);
  const action = { type: 'playCard' as const, player: 0 as const, instanceId: f.put(card.id) };
  return { ...f, action };
}

test('false if does not reject its unreachable targeted choice and executes only else', () => {
  const f = setup([gated]); const snapshot = structuredClone(f.state);
  expect(legalActions(f.state, f.catalog, 0)).toContainEqual(f.action);
  expect(f.state).toEqual(snapshot);
  const result = dispatch(f.state, f.action, f.catalog);
  expect(result.error).toBeUndefined(); expect(result.state.pendingChoices).toEqual([]);
  expect(result.state.players[0].hero.armor).toBe(4);
  expect(result.state.players[0].manaSpent).toBe(2);
  expect(result.events.filter(e => e.type === 'spellResolved')).toHaveLength(1);
  expect(f.state).toEqual(snapshot);
});

for (const effects of [[summon, wrath], [summon, gated]]) {
  test(`summon creates the target before ${effects[1]!.type}; legality uses execution-time state`, () => {
    const f = setup(effects); const snapshot = structuredClone(f.state);
    expect(legalActions(f.state, f.catalog, 0)).toContainEqual(f.action);
    expect(f.state).toEqual(snapshot);
    const offered = dispatch(f.state, f.action, f.catalog);
    expect(offered.error).toBeUndefined(); expect(offered.state.pendingChoices[0]?.kind).toBe('chooseOne');
    expect(offered.state.players[0].hero.armor).toBe(0);
    expect(offered.state.players[0].manaSpent).toBe(2);
    expect(offered.events.some(e => e.type === 'spellResolved')).toBe(false);
    const minion = offered.state.players[0].board[0]!;
    const target: EntityRef = { kind: 'minion', player: 0, instanceId: minion.instanceId, zone: 'board' };
    const answers = legalActions(offered.state, f.catalog, 0);
    expect(answers).toEqual([0, 1].map(index => ({ type: 'choose', player: 0, index, target })));
    for (const answer of answers) expect(dispatch(offered.state, answer, f.catalog).error).toBeUndefined();
    const pendingSnapshot = structuredClone(offered.state);
    const invalid = dispatch(offered.state, { type: 'choose', player: 0, index: 0,
      target: { kind: 'hero', player: 0 } }, f.catalog);
    expect(invalid.error).toBeDefined(); expect(invalid.state).toBe(offered.state); expect(invalid.events).toEqual([]);
    expect(offered.state).toEqual(pendingSnapshot);
    const result = dispatch(offered.state, answers[1]!, f.catalog);
    expect(result.state.players[0].board[0]!.damage).toBe(1);
    expect(result.state.players[0].hand).toHaveLength(1);
    expect(result.state.pendingChoices).toEqual([]);
    expect(result.state.players[0].manaSpent).toBe(2);
    expect(result.events.filter(e => e.type === 'spellResolved')).toHaveLength(1);
    expect(f.state).toEqual(snapshot);
  });
}

test('an earlier choice may create targets for a later choice', () => {
  const effects: Effect[] = [{ type: 'chooseOne', options: [
    { label: 'Призыв', effects: [summon] }, { label: 'Броня', effects: [armor] },
  ] }, wrath];
  const f = setup(effects);
  expect(legalActions(f.state, f.catalog, 0)).toContainEqual(f.action);
  const offered = dispatch(f.state, f.action, f.catalog);
  expect(offered.error).toBeUndefined();
  const middle = dispatch(offered.state, { type: 'choose', player: 0, index: 0 }, f.catalog);
  expect(middle.error).toBeUndefined(); expect(middle.state.pendingChoices[0]?.kind).toBe('chooseOne');
  expect(legalActions(middle.state, f.catalog, 0)).toHaveLength(2);
});

test('a direct initial choice without targets still rejects atomically before payment', () => {
  const f = setup([wrath]); const snapshot = structuredClone(f.state);
  expect(legalActions(f.state, f.catalog, 0)).not.toContainEqual(f.action);
  const result = dispatch(f.state, f.action, f.catalog);
  expect(result.error).toBe('No available chooseOne options');
  expect(result.state).toBe(f.state); expect(result.events).toEqual([]);
  expect(f.state).toEqual(snapshot); expect(f.state.players[0].manaSpent).toBe(0);
});

test('nested choices use the state after settling the outer choice, not speculative preflight', () => {
  const outer: Effect = { type: 'chooseOne', options: [
    { label: 'A', effects: [wrath] }, { label: 'Б', effects: [wrath] },
  ] };
  const f = setup([outer]);
  f.api.addTrigger({ kind: 'player', player: 0 }, { trigger: { on: 'cardPlayed', who: 'friendly' },
    effects: [summon] }, true, { kind: 'hero', player: 0 });
  expect(legalActions(f.state, f.catalog, 0)).toContainEqual(f.action);
  const offered = dispatch(f.state, f.action, f.catalog);
  expect(offered.error).toBeUndefined(); expect(offered.state.players[0].board).toHaveLength(1);
  const middle = dispatch(offered.state, { type: 'choose', player: 0, index: 0 }, f.catalog);
  expect(middle.error).toBeUndefined(); expect(middle.state.pendingChoices[0]?.kind).toBe('chooseOne');
  expect(legalActions(middle.state, f.catalog, 0)).toHaveLength(2);
});
