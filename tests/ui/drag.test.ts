import { expect, it } from 'vitest';
import { createCardInstance, createMatchState, createMinion, createStat, dispatch, legalActions,
  type Action, type MatchState, type PlayerId } from '../../src/engine/index';
import { getDeck, getHero } from '../../src/content/index';
import { catalog } from '../../src/ui/game/catalog';
import { watchingPlayer } from '../../src/ui/game/selectors';
import { beginDrag, crossedDragThreshold, dropDrag, insertionPosition, noDrag, scenePoint, type DropZone } from '../../src/ui/game/drag';
import { click, idle, type Click } from '../../src/ui/game/interaction';

function fixture() {
  const decks = [getDeck('starter-virgil')!, getDeck('starter-soladris')!] as const;
  let state = dispatch(createMatchState(), { type: 'startMatch', seed: 123,
    decks: [decks[0].cards, decks[1].cards],
    heroPowers: [getHero(decks[0].hero)!.powerCardId, getHero(decks[1].hero)!.powerCardId] }, catalog).state;
  while (state.pendingChoices.length) state = dispatch(state,
    { type: 'mulligan', player: watchingPlayer(state), replace: [] }, catalog).state;
  const player = state.activePlayer, enemy = (1 - player) as PlayerId;
  state.players[player].manaCrystals = 10;
  state.players[player].manaSpent = 0;
  state.players[player].hand = [];
  return { state, player, enemy };
}
function hand(state: MatchState, player: PlayerId, cardId: string) {
  const card = createCardInstance(state.nextInstanceId++, cardId);
  state.players[player].hand.push(card);
  return { kind: 'card' as const, instanceId: card.instanceId };
}
function unit(state: MatchState, player: PlayerId, cardId = 'neutral-09') {
  const minion = createMinion(state.nextInstanceId++, catalog.get(cardId)!, player, state.turn - 1);
  state.players[player].board.push(minion);
  return { kind: 'minion' as const, player, instanceId: minion.instanceId, zone: 'board' as const };
}
function drop(state: MatchState, input: Click, zone: DropZone) {
  const actions = legalActions(state, catalog, state.activePlayer);
  return dropDrag(beginDrag(input, actions), zone, actions);
}
function execute(state: MatchState, action: Action | undefined) {
  expect(action).toBeDefined();
  expect(legalActions(state, catalog, state.activePlayer)).toContainEqual(action);
  const result = dispatch(state, action!, catalog);
  expect(result.error).toBeUndefined();
  return result.state;
}

it('insertion uses logical scene coordinates and inserts after an exactly centered token', () => {
  expect(insertionPosition(100, [])).toBe(0);
  expect(insertionPosition(50, [100, 200, 300])).toBe(0);
  expect(insertionPosition(150, [100, 200, 300])).toBe(1);
  expect(insertionPosition(350, [100, 200, 300])).toBe(3);
  expect(insertionPosition(200, [100, 200, 300])).toBe(2);
  const point = scenePoint(175, 125, 100, 50, .5);
  expect(point).toEqual({ x: 150, y: 150 });
  expect(insertionPosition(point.x, [100, 200, 300])).toBe(1);
});
it('drags a minion between two minions and dispatches the original legal action', () => {
  const { state, player } = fixture();
  const left = unit(state, player), right = unit(state, player);
  const card = hand(state, player, 'neutral-05');
  const before = structuredClone(state);
  const result = drop(state, card, { kind: 'board', position: insertionPosition(150, [100, 200]) });
  expect(state).toEqual(before);
  const after = execute(state, result.action);
  expect(after.players[player].board.map(m => m.instanceId)).toEqual([left.instanceId, card.instanceId, right.instanceId]);
});
it('keeps the positioned battlecry selection for a subsequent click or drag', () => {
  const { state, player, enemy } = fixture();
  const target = unit(state, enemy);
  const card = hand(state, player, 'neutral-01');
  const result = drop(state, card, { kind: 'board', position: 0 });
  expect(result.action).toBeUndefined();
  expect(result.selection).toEqual({ ...card, position: 0 });
  const actions = legalActions(state, catalog, player);
  const dragged = dropDrag({ kind: 'dragging', selection: result.selection }, { kind: 'above', target }, actions);
  const clicked = click(result.selection, { kind: 'character', ref: target }, actions);
  expect(dragged).toEqual(clicked);
  expect(execute(state, dragged.action).players[player].board).toHaveLength(1);
});
it('plays a targeted spell on a legal target and cancels an invalid target', () => {
  const { state, player, enemy } = fixture();
  const card = hand(state, player, 'mage-06');
  const target = { kind: 'hero' as const, player: enemy };
  const result = drop(state, card, { kind: 'above', target });
  expect(execute(state, result.action).players[enemy].hero.damage).toBe(3);
  expect(drop(state, card, { kind: 'above', target: { kind: 'minion', player: enemy, instanceId: -1 } }))
    .toEqual({ selection: idle });
  expect(drop(state, card, { kind: 'above' })).toEqual({ selection: idle });
});
it('allows attacking the taunt and cancels dropping on other defenders', () => {
  const { state, player, enemy } = fixture();
  const attacker = unit(state, player), taunt = unit(state, enemy, 'neutral-13');
  const other = unit(state, enemy);
  const input = { kind: 'character' as const, ref: attacker };
  expect(drop(state, input, { kind: 'above', target: other })).toEqual({ selection: idle });
  expect(drop(state, input, { kind: 'above', target: { kind: 'hero', player: enemy } })).toEqual({ selection: idle });
  expect(drop(state, input, { kind: 'above' })).toEqual({ selection: idle });
  execute(state, drop(state, input, { kind: 'above', target: taunt }).action);
});
it.each(['warrior-08', 'warrior-07'])('plays targetless %s above the hand, cancels over the hand', cardId => {
  const { state, player } = fixture();
  const card = hand(state, player, cardId);
  expect(drop(state, card, { kind: 'hand' })).toEqual({ selection: idle });
  expect(drop(state, card, { kind: 'outside' })).toEqual({ selection: idle });
  expect(execute(state, drop(state, card, { kind: 'above' }).action).players[player].hand).toHaveLength(0);
});
it('rejects unplayable cards, stale positions and minion drops outside the friendly board', () => {
  const { state, player } = fixture();
  const card = hand(state, player, 'neutral-05');
  expect(drop(state, card, { kind: 'above' })).toEqual({ selection: idle });
  expect(drop(state, card, { kind: 'hand' })).toEqual({ selection: idle });
  expect(drop(state, card, { kind: 'board', position: 99 })).toEqual({ selection: idle });
  state.players[player].manaCrystals = 0;
  expect(beginDrag(card, legalActions(state, catalog, player))).toEqual(noDrag);
  expect(dropDrag(noDrag, { kind: 'above' }, [])).toEqual({ selection: idle });
});
it('drags a targeted hero power and an armed hero onto legal targets', () => {
  const { state, player, enemy } = fixture();
  state.players[player].heroPower = { cardId: 'power-soladris', usedThisTurn: false };
  state.players[player].stats.heroPowerCost = createStat(2);
  const target = { kind: 'hero' as const, player: enemy };
  const powered = execute(state, drop(state, { kind: 'heroPower' }, { kind: 'above', target }).action);
  expect(powered.players[enemy].hero.damage).toBe(1);
  const weapon = hand(state, player, 'warrior-07');
  const armed = execute(state, drop(state, weapon, { kind: 'above' }).action);
  const attacked = execute(armed, drop(armed, { kind: 'character', ref: { kind: 'hero', player } },
    { kind: 'above', target }).action);
  expect(attacked.players[enemy].hero.damage).toBeGreaterThan(0);
});

it('requires movement strictly above ten screen pixels to start dragging', () => {
  const start = { x: 20, y: 30 };
  expect(crossedDragThreshold(start, { x: 26, y: 38 })).toBe(false);
  expect(crossedDragThreshold(start, { x: 26, y: 39 })).toBe(true);
});
