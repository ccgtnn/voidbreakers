import { expect, test } from 'vitest';
import { createCardInstance, createStat, dispatch } from '../../../src/engine/index';
import { playCard, playStages } from '../../../src/engine/play/index';
import { catalog, fixture } from './fixture';

test('minion enters chosen position, preserves id/stats and emits ordered snapshots', () => {
  const { state, card, play, summon } = fixture();
  const left = summon(), right = summon();
  card.stats.attack = createStat(9);
  const before = structuredClone(state);
  const result = play({ position: 1 });
  expect(result.error).toBeUndefined();
  expect(state).toEqual(before);
  expect(result.state.players[0].board.map((m) => m.instanceId)).toEqual([left.instanceId, card.instanceId, right.instanceId]);
  expect(result.state.players[0].board[1]).toMatchObject({ summonedOnTurn: state.turn, stats: { attack: { base: 9 } } });
  expect(result.state.players[0].hand).toEqual([]);
  expect(result.events.map((e) => e.type)).toEqual(['cardPlayed', 'minionSummoned']);
  result.state.players[0].board[1]!.stats.attack.base = 1;
  expect(result.events[0]).toMatchObject({ card: { stats: { attack: { base: 9 } } } });
});

test('default placement is rightmost', () => {
  const { card, play, summon } = fixture();
  const left = summon();
  expect(play().state.players[0].board.map((m) => m.instanceId)).toEqual([left.instanceId, card.instanceId]);
});

test.each(['full', 'mana', 'position', 'fraction', 'inactive', 'missing', 'unknown', 'destroyed'])(
  '%s rejection returns original state and no events', (reason) => {
    const { state, card, play, summon } = fixture();
    if (reason === 'full') { state.players[0].stats.boardSlots.base = 1; summon(); }
    if (reason === 'mana') state.players[0].manaSpent = 9;
    if (reason === 'inactive') state.activePlayer = 1;
    if (reason === 'missing') state.players[0].hand.length = 0;
    if (reason === 'unknown') card.cardId = 'unknown';
    if (reason === 'destroyed') card.destroyed = true;
    const snapshot = structuredClone(state);
    const result = play(reason === 'position' ? { position: 1 } : reason === 'fraction' ? { position: 0.5 } : {});
    expect(result.error).toBeTruthy();
    expect(result.state).toBe(state);
    expect(state).toEqual(snapshot);
    expect(result.events).toEqual([]);
  });

test('cost uses modified card stat and available mana; counters reset on next turn', () => {
  const { state, card, play } = fixture('armor');
  state.players[0].manaSpent = 2;
  card.stats.cost = createStat(7);
  const result = play();
  expect(result.state.players[0].manaSpent).toBe(9);
  expect(result.state.players[0].counters).toMatchObject({ cardsPlayedThisTurn: 1, cardsPlayedThisMatch: 1,
    spellsCastThisTurn: 1, spellsCastThisMatch: 1, manaSpentThisTurn: 7 });
  const second = createCardInstance(result.state.nextInstanceId++, 'armor');
  second.stats.cost = createStat(0);
  result.state.players[0].hand.push(second);
  const again = dispatch(result.state, { type: 'playCard', player: 0, instanceId: second.instanceId }, catalog);
  expect(again.state.players[0].counters.cardsPlayedThisMatch).toBe(2);
  const next = dispatch(again.state, { type: 'endTurn', player: 0 }, catalog);
  expect(next.state.players[0].counters.cardsPlayedThisTurn).toBe(2);
  const ownTurn = dispatch(next.state, { type: 'endTurn', player: 1 }, catalog);
  expect(ownTurn.state.players[0].counters).toMatchObject({ cardsPlayedThisTurn: 0, cardsPlayedThisMatch: 2,
    spellsCastThisTurn: 0, spellsCastThisMatch: 2, manaSpentThisTurn: 0 });
});

test('targeted spell damages chosen enemy and enters graveyard after resolution', () => {
  const { state, play, summon } = fixture('bolt');
  const enemy = summon(1);
  state.players[1].board[0]!.stats.health.base = 10;
  const result = play({ target: enemy });
  expect(result.error).toBeUndefined();
  expect(result.state.players[1].board[0]!.damage).toBe(5);
  expect(result.state.players[0].graveyard.map((c) => c.cardId)).toEqual(['bolt']);
  expect(result.events[0]).toMatchObject({ type: 'cardPlayed', target: enemy });
});

test.each(['missing', 'friendly', 'zone', 'none'])('target %s is rejected atomically', (reason) => {
  const { state, play, summon } = fixture('bolt');
  const target = reason === 'none' ? undefined : summon(reason === 'friendly' ? 0 : 1);
  const snapshot = structuredClone(state);
  const result = play(target && reason !== 'missing'
    ? { target: reason === 'zone' ? { ...target, zone: 'hand' } : target } : {});
  expect(result.error).toBeTruthy();
  expect(result.state).toBe(state);
  expect(state).toEqual(snapshot);
  expect(result.events).toEqual([]);
});

test('battlecry with no targets still plays minion and skips chosen damage', () => {
  const { play } = fixture('cry');
  const result = play();
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].board).toHaveLength(1);
  expect(result.events.map((e) => e.type)).toEqual(['cardPlayed', 'minionSummoned']);
  expect(result.state.players[0].counters.spellsCastThisMatch).toBeUndefined();
});

test('battlecry uses chosen target and board source', () => {
  const { card, play, summon } = fixture('cry');
  const target = summon(1);
  const result = play({ target });
  expect(result.events.find((e) => e.type === 'minionDamaged')).toMatchObject({
    source: { kind: 'minion', instanceId: card.instanceId, zone: 'board' }, target,
  });
});

test('weapon replacement destroys old weapon before equip and executes battlecry', () => {
  const { state, play } = fixture('bladeCry');
  state.players[0].weapon = { instanceId: 90, cardId: 'blade', stats: { attack: createStat(4), durability: createStat(3) } };
  const result = play();
  expect(result.state.players[0].weapon?.cardId).toBe('bladeCry');
  expect(result.state.players[0].graveyard.map((c) => c.cardId)).toEqual(['blade']);
  expect(result.state.players[0].hero.armor).toBe(2);
  expect(result.events.map((e) => e.type)).toEqual(['cardPlayed', 'weaponDestroyed', 'weaponEquipped', 'armorGained']);
});

test('spell is absent from graveyard during its effects', () => {
  const { state, play } = fixture('inspect');
  state.players[0].graveyard.push(createCardInstance(state.nextInstanceId++, 'unit'));
  const result = play();
  expect(result.state.players[0].hero.armor).toBe(1);
  expect(result.state.players[0].graveyard.map((c) => c.cardId)).toEqual(['unit', 'inspect']);
});

test('new interception stage cancels before payment without changing existing stages', () => {
  const { state, card } = fixture();
  const events: Parameters<typeof playCard>[3] = [];
  const stages = [...playStages];
  stages.splice(2, 0, () => 'Countered');
  expect(playCard(state, { type: 'playCard', player: 0, instanceId: card.instanceId }, catalog, events, stages)).toBe('Countered');
  expect(state.players[0].manaSpent).toBe(0);
  expect(state.players[0].hand).toHaveLength(1);
});
