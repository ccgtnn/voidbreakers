import { effectScope, shallowRef } from 'vue';
import { describe, expect, it } from 'vitest';
import { createCardInstance, createEffectApi, createMatchState, dispatch, legalActions,
  type Action, type MatchState, type PlayerId } from '../../src/engine/index';
import type { EntityRef } from '../../src/effects/index';
import { createRng } from '../../src/shared/index';
import { catalog } from '../../src/ui/game/catalog';
import { heroes } from '../../src/ui/game/store';
import { appendHistory, buildHistory, historyLabel } from '../../src/ui/game/history';
import { useHistory } from '../../src/ui/game/useHistory';

function fixture(activePlayer: PlayerId = 0) {
  const state = createMatchState();
  state.activePlayer = activePlayer;
  state.turn = 3;
  state.rng = createRng(42);
  for (const [i, p] of state.players.entries()) {
    p.manaCrystals = 10;
    p.stats.drawsPerTurn.base = 0;
    p.heroPower = { cardId: heroes[i]!.powerCardId, usedThisTurn: false };
  }
  return state;
}
function run(before: MatchState, action: Action) {
  const result = dispatch(before, action, catalog);
  expect(result.error).toBeUndefined();
  return { ...result, entries: buildHistory(result.events, { before, after: result.state, catalog, heroes }) };
}
function summon(state: MatchState, player: PlayerId, id: string) {
  createEffectApi(state, catalog, []).summon(player, id);
  const minion = state.players[player].board.at(-1)!;
  minion.summonedOnTurn = 1;
  return { kind: 'minion' as const, player, instanceId: minion.instanceId };
}
function play(state: MatchState, id: string, target?: EntityRef) {
  const card = createCardInstance(state.nextInstanceId++, id);
  state.players[state.activePlayer].hand.push(card);
  return run(state, { type: 'playCard', player: state.activePlayer, instanceId: card.instanceId, ...(target ? { target } : {}) });
}

describe('dispatch history with real engine and catalog', () => {
  it('records a played minion once and ignores bookkeeping', () => {
    const result = play(fixture(), 'neutral-01');
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]).toMatchObject({ kind: 'card', player: 0, cardId: 'neutral-01' });
    expect(result.entries[0]!.outcomes.every(s => !/Мана|Ход|Добор/.test(s))).toBe(true);
  });
  it('keeps spell target, damage and freeze names', () => {
    const state = fixture();
    const target = summon(state, 1, 'neutral-18');
    const result = play(state, 'mage-06', target);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]!.outcomes).toContain(`Заморожено: ${catalog.get('neutral-18')!.name}`);
    expect(result.entries[0]!.targetCardId).toBe('neutral-18');
    const damage = result.events.find(e => e.type === 'minionDamaged');
    expect(damage).toBeDefined();
    if (damage?.type === 'minionDamaged') expect(result.entries[0]!.outcomes)
      .toContain(`${catalog.get('neutral-18')!.name}: −${damage.amount}`);
  });
  it('records both damage events and both deaths in a mutual kill', () => {
    const state = fixture();
    const attacker = summon(state, 0, 'neutral-01');
    const defender = summon(state, 1, 'neutral-03');
    for (const p of state.players) { p.board[0]!.stats.attack.base = 20; }
    const { entries } = run(state, { type: 'attack', player: 0, attacker, defender });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: 'attack', cardId: 'neutral-01', targetCardId: 'neutral-03' });
    expect(entries[0]!.outcomes).toEqual(expect.arrayContaining([
      `${catalog.get('neutral-01')!.name}: −20`, `${catalog.get('neutral-03')!.name}: −20`,
      `${catalog.get('neutral-01')!.name} погибает`, `${catalog.get('neutral-03')!.name} погибает`,
    ]));
  });
  it('records hero power and armor', () => {
    const { entries } = run(fixture(), { type: 'heroPower', player: 0 });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: 'heroPower', cardId: heroes[0]!.powerCardId,
      outcomes: ['Получено 2 ед. брони'] });
  });
  it('separates off-turn Director discover from the opponent attack', () => {
    const state = fixture(1);
    const defender = summon(state, 0, 'mage-16');
    const attacker = summon(state, 1, 'neutral-18');
    const { entries } = run(state, { type: 'attack', player: 1, attacker, defender });
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ kind: 'attack', player: 1, cardId: 'neutral-18' });
    expect(entries[1]).toMatchObject({ kind: 'discover', player: 0, auto: true });
    expect(historyLabel(entries[1]!)).toBe('Раскопка (случайно)');
    expect(catalog.has(entries[1]!.cardId)).toBe(true);
  });
  it('labels a manual discover', () => {
    const state = fixture();
    const attacker = summon(state, 0, 'mage-16');
    const defender = summon(state, 1, 'neutral-18');
    const killed = run(state, { type: 'attack', player: 0, attacker, defender });
    const { entries } = run(killed.state, { type: 'choose', player: 0, index: 0 });
    expect(entries).toHaveLength(1);
    expect(entries[0]!.kind).toBe('discover');
    expect(historyLabel(entries[0]!)).toBe('Раскопка');
  });
  it('does not record end turn or its draw', () => {
    const state = fixture();
    state.players[1].stats.drawsPerTurn.base = 1;
    state.players[1].deck.push(createCardInstance(state.nextInstanceId++, 'neutral-01'));
    const result = run(state, { type: 'endTurn', player: 0 });
    expect(result.events.some(e => e.type === 'cardDrawn')).toBe(true);
    expect(result.entries).toEqual([]);
  });
  it('records lethal damage and a fatigue match end without an action event', () => {
    const state = fixture();
    state.players[1].hero.damage = 29;
    const attacker = summon(state, 0, 'neutral-01');
    const result = run(state, { type: 'attack', player: 0, attacker, defender: { kind: 'hero', player: 1 } });
    expect(result.entries[0]!.outcomes).toContain(`${heroes[1]!.name} погибает`);
    const fatigue = fixture();
    fatigue.players[1].hero.damage = 29;
    fatigue.players[1].stats.drawsPerTurn.base = 1;
    expect(run(fatigue, { type: 'endTurn', player: 0 }).entries).toHaveLength(1);
  });
  it('keeps the match result after a crowded end-turn damage wave', () => {
    const state = fixture();
    summon(state, 0, 'neutral-18');
    for (const id of ['neutral-01', 'neutral-03', 'neutral-09', 'neutral-13']) summon(state, 1, id);
    state.players[1].hero.damage = 29;
    const { entries, events } = run(state, { type: 'endTurn', player: 0 });
    expect(events.filter(e => e.type === 'minionDamaged' || e.type === 'heroDamaged').length)
      .toBeGreaterThanOrEqual(6);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.outcomes).toHaveLength(5);
    expect(entries[0]!.outcomes.slice(-2)).toEqual([
      `${heroes[1]!.name} погибает`, `Победа: ${heroes[0]!.name}`,
    ]);
  });
  it('uses the attacking hero weapon even when it breaks in the dispatch', () => {
    const armed = play(fixture(), 'warrior-07').state;
    armed.players[0].weapon!.stats.durability.base = 1;
    const { entries, state } = run(armed, { type: 'attack', player: 0,
      attacker: { kind: 'hero', player: 0 }, defender: { kind: 'hero', player: 1 } });
    expect(state.players[0].weapon).toBeNull();
    expect(entries[0]).toMatchObject({ kind: 'attack', player: 0,
      cardId: 'warrior-07', targetCardId: heroes[1]!.id });
  });
  it('limits and deduplicates consequences to five', () => {
    const state = fixture();
    for (const id of ['neutral-01', 'neutral-03', 'mage-05', 'mage-12', 'mage-16', 'neutral-18']) summon(state, 1, id);
    const result = play(state, 'mage-14');
    expect(result.entries[0]!.outcomes).toHaveLength(5);
    const duplicates = fixture();
    for (let i = 0; i < 3; i++) summon(duplicates, 1, 'neutral-01');
    expect(play(duplicates, 'mage-07').entries[0]!.outcomes).toHaveLength(2);
    expect(new Set(result.entries[0]!.outcomes).size).toBe(result.entries[0]!.outcomes.length);
  });
  it('keeps the twelve newest records with distinct ids and clears on a new match', () => {
    const scope = effectScope();
    const state = shallowRef(fixture());
    const events = shallowRef<ReturnType<typeof dispatch>['events']>([]);
    const entries = scope.run(() => useHistory(state, events))!;
    for (let i = 0; i < 15; i++) {
      const result = play(fixture(), 'neutral-01');
      state.value = result.state;
      events.value = result.events;
    }
    expect(entries.value.map(e => e.id)).toEqual(Array.from({ length: 12 }, (_, i) => 15 - i));
    expect(appendHistory(entries.value, [])).toHaveLength(12);
    const started = dispatch(createMatchState(), { type: 'startMatch', seed: 3, decks: [[], []] }, catalog);
    state.value = started.state;
    events.value = started.events;
    expect(entries.value).toEqual([]);
    expect(legalActions(state.value, catalog, state.value.activePlayer).length).toBeGreaterThan(0);
    scope.stop();
  });
});
