import { finishMulligans, startReady } from './start-fixture';
import { catalog } from './catalog';
import { expect, test } from 'vitest';
import { createMatchState, dispatch, getHeroHealth, getStat } from '../../src/engine/index';
import type { Action, MatchState, Modifier, Stat } from '../../src/engine/index';

function started(seed = 42): MatchState {
  const deck = Array.from({ length: 30 }, (_, index) => `card-${index}`);
  return startReady(seed, [deck, deck], catalog).state;
}
function freeze(value: unknown): void {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
}
function nextPlayer(state: MatchState): 0 | 1 {
  return state.activePlayer === 0 ? 1 : 0;
}
function modifier(op: Modifier['op'], value: number, duration: Modifier['duration'] = 'permanent'): Modifier {
  return { id: `${op}-${value}`, source: { kind: 'player', player: 0 }, op, value, duration };
}

test('same seed and actions produce identical states and ordered events', () => {
  function replay() {
    const deck = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const initial = startReady(73, [deck, deck], catalog);
    const second = dispatch(initial.state, { type: 'endTurn', player: initial.state.activePlayer }, catalog);
    const third = dispatch(second.state, { type: 'endTurn', player: second.state.activePlayer }, catalog);
    return [initial, second, third];
  }
  expect(replay()).toEqual(replay());
  const first = replay()[0]!;
  expect(first.events.map((event) => event.type)).toEqual([
    'matchStarted', ...Array(7).fill('cardDrawn'), 'mulliganOffered', 'mulliganOffered',
    'mulliganDone', 'mulliganDone', 'cardDrawn', 'turnStarted', 'manaGained', 'cardDrawn',
  ]);
  expect(JSON.parse(JSON.stringify(first.state))).toEqual(first.state);
});

test('dispatch does not mutate deeply frozen states or action decks', () => {
  const initial = createMatchState();
  const deck = ['a', 'b', 'c', 'd', 'e'];
  const action = { type: 'startMatch' as const, seed: 42, decks: [deck, deck] as [string[], string[]] };
  const snapshot = structuredClone(initial);
  freeze(initial);
  freeze(action);
  const start = dispatch(initial, action, catalog);
  expect(initial).toEqual(snapshot);
  const ready = finishMulligans(start);
  freeze(ready.state);
  expect(() => dispatch(ready.state, { type: 'endTurn', player: ready.state.activePlayer }, catalog)).not.toThrow();
  expect(() => dispatch(ready.state, { type: 'concede', player: ready.state.activePlayer }, catalog)).not.toThrow();
});

test('opening deal is 3 / 4 plus coin, followed by the first turn draw', () => {
  const deck = Array.from({ length: 30 }, (_, index) => `card-${index}`);
  const { state, events } = startReady(42, [deck, deck], catalog);
  const first = state.activePlayer;
  const second = nextPlayer(state);
  const turnStart = events.findIndex((event) => event.type === 'turnStarted');
  const opening = events.slice(0, turnStart).filter((event) => event.type === 'cardDrawn');
  expect(opening.filter((event) => event.player === first)).toHaveLength(3);
  expect(opening.filter((event) => event.player === second)).toHaveLength(5);
  expect(state.players[first].hand).toHaveLength(4);
  expect(state.players[second].hand).toHaveLength(5);
  expect(state.players[second].hand.filter((card) => card.cardId === 'coin')).toHaveLength(1);
  expect(state.players[first].manaCrystals).toBe(1);
  expect(state.players[second].manaCrystals).toBe(0);
  expect(state.turn).toBe(1);
  const cards = state.players.flatMap((player) => [...player.deck, ...player.hand]);
  expect(new Set(cards.map((card) => card.instanceId)).size).toBe(61);
  expect(state.nextInstanceId).toBe(62);
});

test('mana grows to ten, resets spending and never exceeds the cap', () => {
  let state = started();
  for (let index = 0; index < 24; index += 1) {
    state.players[state.activePlayer].manaSpent = 1;
    const result = dispatch(state, { type: 'endTurn', player: state.activePlayer }, catalog);
    state = result.state;
    expect(state.players[state.activePlayer].manaSpent).toBe(0);
    expect(state.players[state.activePlayer].manaCrystals).toBe(Math.min(10, Math.ceil(state.turn / 2)));
    expect(result.events.slice(0, 3).map((event) => event.type))
      .toEqual(['turnEnded', 'turnStarted', 'manaGained']);
  }
  expect(state.players.map((player) => player.manaCrystals)).toEqual([10, 10]);
});

test('last set overrides the base, all additions follow sets and the result is nonnegative', () => {
  const stat: Stat = { base: 30, modifiers: [modifier('add', 3), modifier('set', 10), modifier('set', 5)] };
  expect(getStat(stat)).toBe(8);
  stat.modifiers.push(modifier('add', -20));
  expect(getStat(stat)).toBe(0);
});

test('temporary maxMana applies for one turn and all temporary stats expire', () => {
  let state = started();
  const target = nextPlayer(state);
  const player = state.players[target];
  player.manaCrystals = 10;
  player.stats.maxMana.modifiers.push(modifier('set', 20), modifier('add', 5, 'thisTurn'));
  // Set up an in-progress turn with an already-applied temporary cap.
  state.activePlayer = target;
  player.manaCrystals = getStat(player.stats.maxMana);
  player.hero.maxHealth.modifiers.push(modifier('add', 5, 'thisTurn'));
  for (const stat of Object.values(player.stats)) stat.modifiers.push(modifier('add', 0, 'thisTurn'));
  expect(player.manaCrystals).toBe(25);
  state = dispatch(state, { type: 'endTurn', player: state.activePlayer }, catalog).state;
  expect(getStat(state.players[target].stats.maxMana)).toBe(20);
  expect(state.players[target].manaCrystals).toBe(20);
  for (const owner of state.players) {
    const stats: Stat[] = [owner.hero.maxHealth, ...Object.values(owner.stats)];
    for (const stat of stats) {
      expect(stat.modifiers.every((entry) => entry.duration === 'permanent')).toBe(true);
    }
  }
});

test('empty decks deal fatigue 1, 2, 3 in order and armor absorbs damage first', () => {
  const state = started();
  const target = nextPlayer(state);
  state.players[target].deck = [];
  state.players[target].stats.drawsPerTurn.base = 3;
  state.players[target].hero.armor = 2;
  const result = dispatch(state, { type: 'endTurn', player: state.activePlayer }, catalog);
  expect(result.events.filter((event) => event.type === 'fatigueDamage').map((event) => event.amount))
    .toEqual([1, 2, 3]);
  expect(result.events.filter((event) => event.type === 'heroDamaged')).toEqual([
    { type: 'heroDamaged', player: target, amount: 1, armorAbsorbed: 1, healthDamage: 0 },
    { type: 'heroDamaged', player: target, amount: 2, armorAbsorbed: 1, healthDamage: 1 },
    { type: 'heroDamaged', player: target, amount: 3, armorAbsorbed: 0, healthDamage: 3 },
  ]);
  expect(result.state.players[target].fatigue).toBe(3);
  expect(result.state.players[target].hero.armor).toBe(0);
  expect(getHeroHealth(result.state.players[target].hero)).toBe(26);
});

test('a card drawn with a full hand goes to the graveyard with a burn event', () => {
  const state = started();
  const target = nextPlayer(state);
  const player = state.players[target];
  player.stats.handLimit.base = player.hand.length;
  const top = player.deck[0]!;
  const result = dispatch(state, { type: 'endTurn', player: state.activePlayer }, catalog);
  expect(result.state.players[target].hand).toEqual(player.hand);
  expect(result.state.players[target].graveyard).toEqual([top]);
  expect(result.state.players[target].deck).toEqual(player.deck.slice(1));
  expect(result.events.at(-1)).toEqual({ type: 'cardBurned', player: target, card: top });
});

test('lethal fatigue ends the match and stops further draws', () => {
  const state = started();
  const target = nextPlayer(state);
  state.players[target].deck = [];
  state.players[target].hero.damage = 29;
  state.players[target].stats.drawsPerTurn.base = 3;
  const result = dispatch(state, { type: 'endTurn', player: state.activePlayer }, catalog);
  expect(result.state.winner).toBe(state.activePlayer);
  expect(result.state.players[target].fatigue).toBe(1);
  expect(result.events.at(-1)).toEqual({ type: 'matchEnded', winner: state.activePlayer });
});

test('simultaneous deaths from expiring maxHealth modifiers produce a draw', () => {
  const state = started();
  for (const player of state.players) {
    player.hero.damage = 30;
    player.hero.maxHealth.modifiers.push(modifier('add', 1, 'thisTurn'));
  }
  const result = dispatch(state, { type: 'endTurn', player: state.activePlayer }, catalog);
  expect(result.state.winner).toBe('draw');
  expect(result.events.map((event) => event.type)).toEqual(['turnEnded', 'matchEnded']);
});

test('concede awards victory to the opponent and all subsequent actions fail unchanged', () => {
  const state = started();
  const result = dispatch(state, { type: 'concede', player: state.activePlayer }, catalog);
  expect(result.state.winner).toBe(nextPlayer(state));
  expect(result.events).toEqual([{ type: 'matchEnded', winner: nextPlayer(state) }]);
  freeze(result.state);
  const actions: Action[] = [
    { type: 'concede', player: state.activePlayer }, { type: 'endTurn', player: state.activePlayer },
    { type: 'startMatch', seed: 1, decks: [[], []] },
  ];
  for (const action of actions) {
    const actual = dispatch(result.state, action, catalog);
    expect(actual.error).toBeDefined();
    expect(actual.state).toBe(result.state);
    expect(actual.events).toEqual([]);
  }
});

test('turn actions before start and repeated start are rejected', () => {
  const blank = createMatchState();
  expect(dispatch(blank, { type: 'endTurn', player: blank.activePlayer }, catalog).error).toBeDefined();
  expect(dispatch(blank, { type: 'concede', player: blank.activePlayer }, catalog).error).toBeDefined();
  const state = started();
  expect(dispatch(state, { type: 'startMatch', seed: 1, decks: [[], []] }, catalog).error).toBeDefined();
});
