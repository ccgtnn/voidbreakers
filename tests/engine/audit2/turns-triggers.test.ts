import { expect, test } from 'vitest';
import { createEffectApi, dispatch, getStat, legalActions } from '../../../src/engine/index';
import { definition, fixture } from './fixture';

const digger = definition('digger', { abilities: [
  { trigger: { on: 'deathrattle' }, effects: [{ type: 'discover', pool: { cardType: 'minion' } }] },
  { trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [{ type: 'destroy', target: 'source' }] },
] });

test('3: end-turn deathrattle discover suspends transition until choose, then draws exactly once', () => {
  const f = fixture([digger]);
  f.summon('digger');
  f.state.players[1].stats.drawsPerTurn.base = 1;
  f.put('unit', 1, 'deck');
  f.put('unit', 1, 'deck');
  const end = f.end();
  expect(f.state.pendingChoices[0]?.kind).toBe('discover');
  expect([f.state.activePlayer, f.state.turn]).toEqual([0, 3]);
  expect(f.state.players[1].hand).toHaveLength(0);
  expect(end.events.some((e) => e.type === 'turnStarted' || e.type === 'cardDrawn')).toBe(false);
  const actions = legalActions(f.state, f.catalog, 0);
  expect(actions.length).toBeGreaterThan(0);
  for (const action of actions) {
    expect(action.type).toBe('choose');
    expect(dispatch(f.state, action, f.catalog).error).toBeUndefined();
  }
  expect(dispatch(f.state, { type: 'endTurn', player: 0 }, f.catalog).error).toBeTruthy();
  const chosen = f.run({ type: 'choose', player: 0, index: 0 });
  expect([f.state.activePlayer, f.state.turn]).toEqual([1, 4]);
  expect(f.state.players[1].hand).toHaveLength(1);
  expect(chosen.events.filter((e) => e.type === 'cardDrawn' && e.player === 1)).toHaveLength(1);
  f.play('unit');
  expect(f.state.players[1].deck).toHaveLength(1);
});

test.each(['cardPlayed', 'minionSummoned'] as const)('7: %s friendly/any excludes self; source still includes self', (on) => {
  for (const who of ['friendly', 'any', 'source'] as const) {
    const watcher = definition('watcher', { cost: 0, attack: 1, abilities: [{ trigger: { on, who }, effects: [
      { type: 'modifyStat', target: 'source', stat: 'attack', op: 'add', value: 1, duration: 'permanent' },
    ] }] });
    const f = fixture([watcher]);
    f.play('watcher');
    expect(getStat(f.state.players[0].board[0]!.stats.attack)).toBe(who === 'source' ? 2 : 1);
    f.play('unit');
    expect(getStat(f.state.players[0].board[0]!.stats.attack)).toBe(2);
  }
});

test.each([0, 3])('8: immune hero with %i armor fatigues without damage or heroDamaged', (armor) => {
  const f = fixture([definition('draw', { type: 'spell', cost: 0, abilities: [
    { trigger: { on: 'spell' }, effects: [{ type: 'draw', count: 2 }] },
  ] })]);
  f.api.addStatus({ kind: 'hero', player: 0 }, 'immune', 'permanent', { kind: 'hero', player: 0 });
  f.state.players[0].hero.armor = armor;
  const result = f.play('draw');
  expect(f.state.players[0].fatigue).toBe(2);
  expect(f.state.players[0].hero.damage).toBe(0);
  expect(f.state.players[0].hero.armor).toBe(armor);
  expect(result.events.filter((e) => e.type === 'heroDamaged')).toEqual([]);
  expect(result.events.filter((e) => e.type === 'fatigueDamage').map((e) => e.amount)).toEqual([1, 2]);
});

test('3: turn-start discover defers draws and multiple queued choices resume only after the last one', () => {
  const f = fixture([definition('startDig', { abilities: [{ trigger: { on: 'turnStart', whose: 'friendly' }, effects: [
    { type: 'discover', pool: { cardType: 'minion' } },
    { type: 'discover', pool: { cardType: 'minion' } },
  ] }] })]);
  f.summon('startDig', 1);
  f.state.players[1].stats.drawsPerTurn.base = 2;
  f.put('unit', 1, 'deck');
  f.put('unit', 1, 'deck');
  f.end();
  expect([f.state.activePlayer, f.state.turn, f.state.players[1].deck.length]).toEqual([1, 4, 2]);
  f.run({ type: 'choose', player: 1, index: 0 });
  expect(f.state.players[1].deck).toHaveLength(2);
  const result = f.run({ type: 'choose', player: 1, index: 0 });
  expect(result.events.filter((e) => e.type === 'cardDrawn')).toHaveLength(2);
  expect(result.events.some((e) => e.type === 'turnStarted' || e.type === 'manaGained')).toBe(false);
});


test('3: coin-triggered off-turn discover resolves automatically before the first turn', () => {
  const f = fixture();
  f.state.turn = 0;
  const deck = Array<string>(10).fill('unit');
  f.run({ type: 'startMatch', seed: 42, decks: [deck, deck] });
  const first = f.state.activePlayer, second = first === 0 ? 1 : 0;
  const api = createEffectApi(f.state, f.catalog, []);
  api.addTrigger({ kind: 'player', player: second }, { trigger: { on: 'cardDrawn', who: 'friendly' },
    effects: [{ type: 'discover', pool: { cardType: 'minion' } }] }, true, { kind: 'hero', player: second });
  f.run({ type: 'mulligan', player: first, replace: [] });
  const result = f.run({ type: 'mulligan', player: second, replace: [] });
  expect(f.state.pendingChoices).toEqual([]);
  expect(result.events).toContainEqual(expect.objectContaining({ type: 'discoverChosen', player: second, auto: true }));
  expect(f.state.turn).toBe(1);
  expect(result.events.filter((e) => e.type === 'turnStarted')).toHaveLength(1);
  expect(result.events.filter((e) => e.type === 'cardDrawn' && e.player === second)).toHaveLength(1);
  expect(result.events.filter((e) => e.type === 'cardDrawn' && e.player === first)).toHaveLength(1);
  expect(f.state.players[second].hand.filter((c) => c.cardId === 'coin')).toHaveLength(1);
});
