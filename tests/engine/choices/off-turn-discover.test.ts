import { expect, test } from 'vitest';
import { createCatalog } from '../../../src/content/index';
import { createRng, nextRandom, shuffle } from '../../../src/shared/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch, getStat, legalActions } from '../../../src/engine/index';
import type { Action, MatchState, PlayerId } from '../../../src/engine/index';

const catalog = createCatalog();
function run(state: MatchState, action: Action) {
  const result = dispatch(state, action, catalog);
  expect(result.error).toBeUndefined();
  for (const choice of result.state.pendingChoices) {
    if (choice.kind === 'discover') expect(choice.player).toBe(result.state.activePlayer);
  }
  return result;
}
function fixture(activePlayer: PlayerId = 1, seed = 42) {
  const state = createMatchState();
  state.activePlayer = activePlayer;
  state.turn = 3;
  state.rng = createRng(seed);
  for (const owner of state.players) {
    owner.manaCrystals = 10;
    owner.stats.drawsPerTurn.base = 0;
  }
  const api = createEffectApi(state, catalog, []);
  api.summon(0, 'mage-16');
  api.summon(1, 'neutral-18');
  const director = state.players[0].board[0]!;
  const baron = state.players[1].board[0]!;
  director.summonedOnTurn = baron.summonedOnTurn = 1;
  const source = { kind: 'minion' as const, player: 0 as const, instanceId: director.instanceId };
  const enemy = { kind: 'minion' as const, player: 1 as const, instanceId: baron.instanceId };
  const attack: Action = { type: 'attack', player: activePlayer,
    attacker: activePlayer === 1 ? enemy : source, defender: activePlayer === 1 ? source : enemy };
  return { state, api, source, attack };
}

test('opponent kills the real Director: filtered offer, automatic choice and one new hand card', () => {
  const f = fixture();
  const rng = structuredClone(f.state.rng);
  const pool = [...catalog].filter(([, c]) => !c.token && c.class === 'mage' && c.type === 'spell').map(([id]) => id).sort();
  const options = shuffle(pool, rng).slice(0, 3);
  const index = Math.floor(nextRandom(rng) * options.length);
  const result = run(f.state, f.attack);
  expect(result.state.pendingChoices).toEqual([]);
  expect(result.state.players[0].hand.map((c) => c.cardId)).toEqual([options[index]]);
  expect(result.state.rng).toEqual(rng);
  const offered = result.events.findIndex((e) => e.type === 'discoverOffered');
  const chosen = result.events.findIndex((e) => e.type === 'discoverChosen');
  expect(offered).toBeLessThan(chosen);
  expect(result.events[offered]).toEqual({ type: 'discoverOffered', player: 0, options });
  expect(result.events[chosen]).toEqual({ type: 'discoverChosen', player: 0, index, cardId: options[index], auto: true });
});

test('Director dies attacking during its owner turn: manual choice remains legal', () => {
  const f = fixture(0);
  const offered = run(f.state, f.attack);
  expect(offered.state.pendingChoices).toHaveLength(1);
  expect(offered.state.players[0].hand).toHaveLength(0);
  expect(offered.events.some((e) => e.type === 'discoverChosen')).toBe(false);
  const actions = legalActions(offered.state, catalog, 0);
  expect(actions).toHaveLength(3);
  expect(legalActions(offered.state, catalog, 1)).toEqual([]);
  for (const action of actions) {
    const chosen = run(offered.state, action);
    expect(chosen.events.find((e) => e.type === 'discoverChosen')).not.toHaveProperty('auto');
    expect(chosen.state.pendingChoices).toEqual([]);
  }
});

test('own end-turn Baron kills Director: transition waits for choose then resumes once', () => {
  const f = fixture(0);
  f.state.players[1].board = [];
  f.api.summon(0, 'neutral-18');
  f.state.players[0].board[0]!.damage = 4;
  f.state.players[1].stats.drawsPerTurn.base = 1;
  f.state.players[1].deck.push(createCardInstance(f.state.nextInstanceId++, 'coin'));
  const end = run(f.state, { type: 'endTurn', player: 0 });
  expect(end.state.activePlayer).toBe(0);
  expect(end.state.turnContinuation).toEqual({ phase: 'endCleanup' });
  expect(end.state.pendingChoices).toHaveLength(1);
  expect(end.events.some((e) => e.type === 'turnStarted' || e.type === 'cardDrawn')).toBe(false);
  const chosen = run(end.state, { type: 'choose', player: 0, index: 0 });
  expect(chosen.state.activePlayer).toBe(1);
  expect(chosen.state.turnContinuation).toBeUndefined();
  expect(chosen.events.filter((e) => e.type === 'turnStarted')).toHaveLength(1);
  expect(chosen.events.filter((e) => e.type === 'cardDrawn')).toHaveLength(1);
});

test.each([false, true])('automatic then targets the created card; full hand=%s skips its modifier', (full) => {
  const f = fixture();
  // Attach the real Glyph continuation to a deathrattle using the public engine API.
  const glyph = catalog.get('mage-08')!.abilities[0]!;
  f.api.addTrigger(f.source, { trigger: { on: 'deathrattle' }, effects: [
    ...structuredClone(glyph.effects),
    { type: 'gainArmor', amount: 2 },
  ] }, true, f.source);
  if (full) for (let i = 0; i < getStat(f.state.players[0].stats.handLimit); i++) {
    f.state.players[0].hand.push(createCardInstance(f.state.nextInstanceId++, 'coin'));
  }
  const before = f.state.players[0].hand.length;
  const result = run(f.state, f.attack);
  expect(result.state.pendingChoices).toEqual([]);
  expect(result.state.players[0].hand).toHaveLength(before + (full ? 0 : 2));
  expect(result.state.players[0].hero.armor).toBe(2);
  const creations = result.events.filter((e) => e.type === (full ? 'cardBurned' : 'cardCreated'));
  expect(creations).toHaveLength(2);
  if (full) expect(result.state.players[0].graveyard.slice(-2).map((c) => c.stats)).toEqual([{}, {}]);
  else expect(getStat(result.state.players[0].hand[1]!.stats.cost!))
    .toBe(catalog.get(result.state.players[0].hand[1]!.cardId)!.cost - 1);
  expect(result.events.filter((e) => e.type === 'discoverChosen' && e.auto)).toHaveLength(2);
});

test.each([1, 42, 123456])('identical state and seed %i produce identical automatic cards and RNG', (seed) => {
  const f = fixture(1, seed);
  const before = structuredClone(f.state);
  expect(run(f.state, f.attack)).toEqual(run(structuredClone(f.state), f.attack));
  expect(f.state).toEqual(before);
});
