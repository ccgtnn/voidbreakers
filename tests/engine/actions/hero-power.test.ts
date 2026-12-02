import { expect, test } from 'vitest';
import { createEffectApi, createMatchState, dispatch, getStat, legalActions } from '../../../src/engine/index';
import type { Action } from '../../../src/engine/index';
import { refreshAuras } from '../../../src/engine/auras/index';
import { catalog, ready, start } from './fixture';

const use = { type: 'heroPower', player: 0 } as const;
const enemy = { kind: 'hero', player: 1 } as const;

test('startMatch initializes optional powers and base costs; invalid ids/types reject atomically', () => {
  const result = start();
  expect(result.error).toBeUndefined();
  expect(result.state.players.map((p) => p.heroPower)).toEqual([
    { cardId: 'armorPower', usedThisTurn: false }, { cardId: 'damagePower', usedThisTurn: false },
  ]);
  expect(result.state.players.map((p) => getStat(p.stats.heroPowerCost))).toEqual([2, 2]);
  for (const id of ['missing', 'unit']) {
    const state = createMatchState();
    const bad = dispatch(state, { type: 'startMatch', seed: 1, decks: [[], []], heroPowers: [id, null] }, catalog);
    expect(bad.error).toBeTruthy();
    expect(bad.state).toBe(state);
    expect(bad.events).toEqual([]);
  }
  const without = dispatch(createMatchState(), { type: 'startMatch', seed: 1, decks: [[], []] }, catalog);
  expect(without.state.players.map((p) => p.heroPower)).toEqual([null, null]);
});

test('armor power pays once, emits its event, resets only on the owner turn', () => {
  const state = ready();
  const before = structuredClone(state);
  const result = dispatch(state, use, catalog);
  expect(result.error).toBeUndefined();
  expect(state).toEqual(before);
  expect(result.state.players[0].hero.armor).toBe(2);
  expect(result.state.players[0].manaSpent).toBe(2);
  expect(result.state.players[0].counters.manaSpentThisTurn).toBe(2);
  expect(result.events).toEqual([{ type: 'armorGained', player: 0, amount: 2 },
    { type: 'heroPowerUsed', player: 0, cardId: 'armorPower' }]);
  expect(dispatch(result.state, use, catalog).error).toBeTruthy();
  const other = dispatch(result.state, { type: 'endTurn', player: 0 }, catalog);
  expect(other.state.players[0].heroPower?.usedThisTurn).toBe(true);
  const own = dispatch(other.state, { type: 'endTurn', player: 1 }, catalog);
  expect(own.state.players[0].heroPower?.usedThisTurn).toBe(false);
  expect(dispatch(own.state, use, catalog).error).toBeUndefined();
});

test.each(['inactive', 'absent', 'mana', 'used', 'missingTarget', 'invalidTarget', 'noTargets'])(
  '%s rejection preserves state, events, mana and usage', (reason) => {
    const state = ready(reason === 'noTargets' ? 'minionPower' : 'damagePower');
    const action: Action = { ...use, target: enemy };
    if (reason === 'inactive') state.activePlayer = 1;
    if (reason === 'absent') state.players[0].heroPower = null;
    if (reason === 'mana') state.players[0].manaSpent = 9;
    if (reason === 'used') state.players[0].heroPower!.usedThisTurn = true;
    if (reason === 'missingTarget' || reason === 'noTargets') delete action.target;
    if (reason === 'invalidTarget') action.target = { kind: 'hero', player: 1, zone: 'hand' };
    const before = structuredClone(state);
    const result = dispatch(state, action, catalog);
    expect(result.error).toBeTruthy();
    expect(result.state).toBe(state);
    expect(result.events).toEqual([]);
    expect(state).toEqual(before);
  },
);

test('chosen damage is attributed to the hero, ignores spellDamage and processes deaths/triggers', () => {
  const state = ready('damagePower');
  const api = createEffectApi(state, catalog, []);
  api.summon(0, 'unit');
  api.addModifier({ kind: 'player', player: 0 }, 'spellDamage', 'add', 9, 'permanent', enemy);
  const target = { kind: 'minion', player: 0, instanceId: state.players[0].board[0]!.instanceId } as const;
  state.players[0].board[0]!.damage = 1;
  api.addTrigger({ kind: 'player', player: 0 }, { trigger: { on: 'dealtDamage', who: 'friendly' },
    effects: [{ type: 'gainArmor', amount: 3 }] }, true, enemy);
  const result = dispatch(state, { ...use, target }, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].board).toEqual([]);
  expect(result.state.players[0].hero.armor).toBe(3);
  expect(result.events.find((e) => e.type === 'minionDamaged')).toMatchObject({
    source: { kind: 'hero', player: 0 }, amount: 1, target,
  });
  expect(result.events.find((e) => e.type === 'heroPowerUsed')).toEqual({ ...use, type: 'heroPowerUsed', cardId: 'damagePower', target });
  expect(result.events.some((e) => e.type === 'spellResolved' || e.type === 'cardPlayed')).toBe(false);
  expect(result.events.some((e) => e.type === 'minionDied')).toBe(true);
  const hitHero = dispatch(state, { ...use, target: enemy }, catalog);
  expect(hitHero.state.players[1].hero.damage).toBe(1);
});

test('cost modifiers/auras and temporary mana apply; enemy stealth cannot be targeted', () => {
  const state = ready('damagePower');
  state.players[0].manaCrystals = 0;
  const api = createEffectApi(state, catalog, []);
  api.summon(0, 'powerAura');
  api.addModifier({ kind: 'player', player: 0 }, 'tempMana', 'add', 1, 'thisTurn', enemy);
  refreshAuras(state, catalog);
  expect(legalActions(state, catalog, 0)).toContainEqual({ ...use, target: enemy });
  expect(dispatch(state, { ...use, target: enemy }, catalog).state.players[0].manaSpent).toBe(1);
  api.summon(1, 'rush');
  const target = { kind: 'minion', player: 1, instanceId: state.players[1].board[0]!.instanceId } as const;
  expect(dispatch(state, { ...use, target }, catalog).error).toBeTruthy();
});
