import { describe, expect, it } from 'vitest';
import { createCardInstance, createMatchState, createMinion, createStat, dispatch, legalActions,
  type Action, type MatchState, type PlayerId } from '../../src/engine/index';
import type { EntityRef } from '../../src/effects/index';
import { getDeck, getHero } from '../../src/content/index';
import { catalog } from '../../src/ui/game/catalog';
import { watchingPlayer } from '../../src/ui/game/selectors';
import { click, highlights, idle, type Click, type Selection } from '../../src/ui/game/interaction';
import { characterNumbers, deathSnapshots } from '../../src/ui/game/feedback';

function fixture() {
  const decks = [getDeck('starter-virgil')!, getDeck('starter-soladris')!] as const;
  let state = dispatch(createMatchState(), { type: 'startMatch', seed: 123,
    decks: [decks[0].cards, decks[1].cards],
    heroPowers: decks.map(d => getHero(d.hero)!.powerCardId) as [string, string] }, catalog).state;
  while (state.pendingChoices.length) state = dispatch(state,
    { type: 'mulligan', player: watchingPlayer(state), replace: [] }, catalog).state;
  const player = state.activePlayer;
  state.players[player].manaCrystals = 10;
  state.players[player].manaSpent = 0;
  state.players[player].hand = [];
  return { state, player, enemy: (1 - player) as PlayerId };
}
function hand(state: MatchState, player: PlayerId, cardId: string) {
  const card = createCardInstance(state.nextInstanceId++, cardId);
  state.players[player].hand.push(card);
  return card.instanceId;
}
function minion(state: MatchState, player: PlayerId, cardId = 'neutral-09') {
  const minion = createMinion(state.nextInstanceId++, catalog.get(cardId)!, player, state.turn - 1);
  state.players[player].board.push(minion);
  return { kind: 'minion' as const, player, instanceId: minion.instanceId, zone: 'board' as const };
}
function execute(state: MatchState, action: Action | undefined) {
  expect(action).toBeDefined();
  expect(legalActions(state, catalog, watchingPlayer(state))).toContainEqual(action);
  const result = dispatch(state, action!, catalog);
  expect(result.error).toBeUndefined();
  return result;
}
function input(state: MatchState, selection: Selection, value: Click) {
  return click(selection, value, legalActions(state, catalog, watchingPlayer(state)));
}

describe('interaction with real engine and catalog', () => {
  it.each(['warrior-08', 'warrior-07'])('plays %s without target or position in one click', cardId => {
    const { state, player } = fixture();
    const instanceId = hand(state, player, cardId);
    const result = input(state, idle, { kind: 'card', instanceId });
    expect(result.selection).toEqual(idle);
    const after = execute(state, result.action).state;
    expect(after.players[player].hand).toHaveLength(0);
  });
  it('selects a targeted spell, cancels it, then resolves only a legal target', () => {
    const { state, player, enemy } = fixture();
    const instanceId = hand(state, player, 'mage-06');
    const target: EntityRef = { kind: 'hero', player: enemy };
    const selected = input(state, idle, { kind: 'card', instanceId });
    expect(selected.action).toBeUndefined();
    expect(highlights(selected.selection, legalActions(state, catalog, player)).targets).toContainEqual(target);
    expect(input(state, selected.selection, { kind: 'cancel' }).selection).toEqual(idle);
    expect(input(state, selected.selection, { kind: 'card', instanceId }).selection).toEqual(idle);
    const result = input(state, selected.selection, { kind: 'character', ref: target });
    expect(execute(state, result.action).state.players[enemy].hero.damage).toBe(3);
  });
  it('plays a minion between two minions', () => {
    const { state, player } = fixture();
    const left = minion(state, player), right = minion(state, player);
    const instanceId = hand(state, player, 'neutral-05');
    const selected = input(state, idle, { kind: 'card', instanceId }).selection;
    expect(highlights(selected, legalActions(state, catalog, player)).positions).toEqual([0, 1, 2]);
    const result = input(state, selected, { kind: 'position', position: 1 });
    expect(execute(state, result.action).state.players[player].board.map(m => m.instanceId))
      .toEqual([left.instanceId, instanceId, right.instanceId]);
  });
  it('chooses position before a targeted battlecry', () => {
    const { state, player, enemy } = fixture();
    minion(state, player);
    const target = minion(state, enemy);
    const instanceId = hand(state, player, 'neutral-01');
    const selected = input(state, idle, { kind: 'card', instanceId }).selection;
    expect(highlights(selected, legalActions(state, catalog, player)).targets).toEqual([]);
    const position = input(state, selected, { kind: 'position', position: 1 });
    expect(position.action).toBeUndefined();
    expect(position.selection).toEqual({ kind: 'card', instanceId, position: 1 });
    expect(highlights(position.selection, legalActions(state, catalog, player)).targets).toContainEqual(target);
    const result = input(state, position.selection, { kind: 'character', ref: target });
    expect(result.action).toMatchObject({ position: 1, target });
    execute(state, result.action);
  });
  it('attacks with a minion and supports repeat-click cancellation', () => {
    const { state, player, enemy } = fixture();
    const attacker = minion(state, player);
    const selected = input(state, idle, { kind: 'character', ref: attacker }).selection;
    expect(selected).toEqual({ kind: 'attacker', ref: attacker });
    expect(input(state, selected, { kind: 'character', ref: attacker }).selection).toEqual(idle);
    const result = input(state, selected, { kind: 'character', ref: { kind: 'hero', player: enemy } });
    expect(execute(state, result.action).state.players[enemy].hero.damage).toBeGreaterThan(0);
  });
  it('attacks with a hero after equipping a real weapon', () => {
    const f = fixture();
    const instanceId = hand(f.state, f.player, 'warrior-07');
    const state = execute(f.state, input(f.state, idle, { kind: 'card', instanceId }).action).state;
    const attacker: EntityRef = { kind: 'hero', player: f.player };
    const selected = input(state, idle, { kind: 'character', ref: attacker }).selection;
    const result = input(state, selected, { kind: 'character', ref: { kind: 'hero', player: f.enemy } });
    expect(execute(state, result.action).state.players[f.enemy].hero.damage).toBeGreaterThan(0);
  });
  it('highlights only the taunt defender and rejects other targets', () => {
    const { state, player, enemy } = fixture();
    const attacker = minion(state, player);
    const taunt = minion(state, enemy, 'neutral-13');
    const other = minion(state, enemy);
    const selected = input(state, idle, { kind: 'character', ref: attacker }).selection;
    expect(highlights(selected, legalActions(state, catalog, player)).targets).toEqual([taunt]);
    expect(input(state, selected, { kind: 'character', ref: other })).toEqual({ selection: selected });
    execute(state, input(state, selected, { kind: 'character', ref: taunt }).action);
  });
  it.each(['power-virgil', 'power-soladris'])('uses %s with the required number of clicks', cardId => {
    const { state, player, enemy } = fixture();
    state.players[player].heroPower = { cardId, usedThisTurn: false };
    state.players[player].stats.heroPowerCost = createStat(catalog.get(cardId)!.cost);
    const selected = input(state, idle, { kind: 'heroPower' });
    if (cardId === 'power-virgil') {
      expect(execute(state, selected.action).state.players[player].hero.armor).toBe(2);
    } else {
      expect(selected.action).toBeUndefined();
      expect(input(state, selected.selection, { kind: 'heroPower' }).selection).toEqual(idle);
      const result = input(state, selected.selection, { kind: 'character', ref: { kind: 'hero', player: enemy } });
      expect(execute(state, result.action).state.players[enemy].hero.damage).toBe(1);
    }
  });
  it('ignores unavailable cards, stale positions and unavailable powers', () => {
    const { state, player } = fixture();
    const instanceId = hand(state, player, 'warrior-08');
    state.players[player].manaCrystals = 0;
    expect(input(state, idle, { kind: 'card', instanceId })).toEqual({ selection: idle });
    expect(input(state, idle, { kind: 'position', position: 99 })).toEqual({ selection: idle });
    expect(input(state, idle, { kind: 'heroPower' })).toEqual({ selection: idle });
  });
  it('enumerates and dispatches discover choices for the watching player', () => {
    const { state, player } = fixture();
    const instanceId = hand(state, player, 'mage-08');
    const next = execute(state, input(state, idle, { kind: 'card', instanceId }).action).state;
    expect(next.pendingChoices[0]).toMatchObject({ kind: 'discover', player });
    const choices = legalActions(next, catalog, watchingPlayer(next));
    expect(choices).toHaveLength(3);
    expect(choices.every(a => a.type === 'choose')).toBe(true);
    expect(execute(next, choices[1]).state.pendingChoices).toHaveLength(0);
  });
  it('projects real damage events onto the matching character only', () => {
    const { state, player, enemy } = fixture();
    const instanceId = hand(state, player, 'mage-06');
    const selected = input(state, idle, { kind: 'card', instanceId }).selection;
    const ref: EntityRef = { kind: 'hero', player: enemy };
    const { events } = execute(state, input(state, selected, { kind: 'character', ref }).action);
    expect(characterNumbers(events, ref)).toEqual([expect.objectContaining({ text: '−3', healing: false })]);
    expect(characterNumbers(events, { kind: 'hero', player })).toEqual([]);
  });
});


it('keeps death snapshots for the last damage number, excluding unrelated removals', () => {
  const { state, player, enemy } = fixture();
  const target = minion(state, enemy);
  const instanceId = hand(state, player, 'mage-06');
  const selected = input(state, idle, { kind: 'card', instanceId }).selection;
  const result = execute(state, input(state, selected, { kind: 'character', ref: target }).action);
  const before = state.players[enemy].board;
  const after = result.state.players[enemy].board;
  expect(after).toHaveLength(0);
  expect(deathSnapshots(before, after, result.events)).toEqual([{ entry: before[0], index: 0 }]);
  expect(deathSnapshots(before, after, [])).toEqual([]);
  expect(characterNumbers(result.events, target)).toEqual([
    expect.objectContaining({ text: '−3', healing: false }),
  ]);
});

it('projects healing from a real targeted battlecry', () => {
  const { state, player } = fixture();
  state.players[player].hero.damage = 5;
  const instanceId = hand(state, player, 'neutral-12');
  const selected = input(state, idle, { kind: 'card', instanceId }).selection;
  const positioned = input(state, selected, { kind: 'position', position: 0 }).selection;
  const target: EntityRef = { kind: 'hero', player };
  const result = execute(state, input(state, positioned, { kind: 'character', ref: target }).action);
  expect(result.state.players[player].hero.damage).toBe(2);
  expect(characterNumbers(result.events, target)).toEqual([
    expect.objectContaining({ text: '+3', healing: true }),
  ]);
});
