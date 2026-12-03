import { expect, test } from 'vitest';
import type { Duration, EntityRef } from '../../../src/effects/index';
import { createEffectApi, getStat } from '../../../src/engine/index';
import { catalog, end, fixture, hero } from '../auras/fixture';

const present = (state: ReturnType<typeof fixture>['state']) => ({
  modifiers: state.players[0].hero.stats.attack.modifiers.length,
  statuses: state.players[0].hero.statuses.length,
});
function apply(duration: Duration, activePlayer: 0 | 1 = 0) {
  const f = fixture();
  f.state.activePlayer = activePlayer;
  f.api.addModifier(hero(), 'attack', 'add', 2, duration, hero());
  f.api.addStatus(hero(), 'stealth', duration, hero());
  return f.state;
}

test('thisTurn expires for both target owners at the end of the current turn', () => {
  const f = fixture();
  for (const player of [0, 1] as const) {
    f.api.addModifier(hero(player), 'attack', 'add', 2, 'thisTurn', hero());
    f.api.addStatus(hero(player), 'stealth', 'thisTurn', hero());
  }
  const state = end(f.state);
  for (const owner of state.players) {
    expect(owner.hero.stats.attack.modifiers).toEqual([]);
    expect(owner.hero.statuses).toEqual([]);
  }
});

test('nextTurn applied in owner turn lasts through this turn, enemy turn and next owner turn', () => {
  const state = apply('nextTurn');
  const currentEnd = end(state), enemyEnd = end(currentEnd), nextOwnerEnd = end(enemyEnd);
  expect(present(currentEnd)).toEqual({ modifiers: 1, statuses: 1 });
  expect(present(enemyEnd)).toEqual({ modifiers: 1, statuses: 1 });
  expect(present(nextOwnerEnd)).toEqual({ modifiers: 0, statuses: 0 });
});

test('nextTurn applied in opponent turn expires at the next owner turn end', () => {
  const state = apply('nextTurn', 1);
  const enemyEnd = end(state);
  expect(present(enemyEnd)).toEqual({ modifiers: 1, statuses: 1 });
  expect(present(end(enemyEnd))).toEqual({ modifiers: 0, statuses: 0 });
});

test.each([1, 2, 3])('{turns:%i} counts owner turn endings, including the application turn', (turns) => {
  let state = apply({ turns });
  for (let count = 1; count <= turns; count++) {
    state = end(state);
    expect(present(state)).toEqual({ modifiers: count < turns ? 1 : 0, statuses: count < turns ? 1 : 0 });
    if (count < turns) {
      state = end(state);
      expect(present(state)).toEqual({ modifiers: 1, statuses: 1 });
    }
  }
});

test('{turns:2} on an enemy target ignores the application turn ending', () => {
  let state = apply({ turns: 2 }, 1);
  state = end(state);
  expect(present(state)).toEqual({ modifiers: 1, statuses: 1 });
  state = end(end(end(state)));
  expect(present(state)).toEqual({ modifiers: 0, statuses: 0 });
});

test('permanent survives many turn changes', () => {
  let state = apply('permanent');
  for (let i = 0; i < 8; i++) state = end(state);
  expect(present(state)).toEqual({ modifiers: 1, statuses: 1 });
});

test('timed modifiers expire on hero maxHealth, player, minion, weapon, hand/deck/graveyard cards', () => {
  const f = fixture();
  const minion = f.summon();
  const state = f.play('blade').state;
  const api = createEffectApi(state, catalog, []);
  api.createCard(0, 'unit', 'hand'); api.createCard(0, 'unit', 'deck');
  const grave = state.players[0].hand.pop()!;
  state.players[0].graveyard.push(grave);
  api.createCard(0, 'unit', 'hand');
  const refs: EntityRef[] = [hero(), { kind: 'player', player: 0 }, minion,
    { kind: 'weapon', player: 0, instanceId: state.players[0].weapon!.instanceId },
    ...(['hand', 'deck', 'graveyard'] as const).map((zone): EntityRef => ({ kind: 'card', player: 0,
      instanceId: state.players[0][zone][0]!.instanceId, zone }))];
  for (const ref of refs) api.addModifier(ref, 'health', 'add', 1, { turns: 1 }, hero());
  const next = end(state), owner = next.players[0];
  expect(getStat(owner.hero.maxHealth)).toBe(30);
  const stats = [owner.stats, owner.board[0]!.stats, owner.weapon!.stats,
    owner.hand[0]!.stats, owner.deck[0]!.stats, owner.graveyard[0]!.stats];
  for (const collection of stats) expect(collection.health!.modifiers).toEqual([]);
});

test('timing survives serialization and follows a card moving hand to board to graveyard', () => {
  const f = fixture();
  const id = f.put('unit');
  f.api.addModifier({ kind: 'card', player: 0, instanceId: id, zone: 'hand' }, 'attack', 'add', 4, 'nextTurn', hero());
  let state = f.run({ type: 'playCard', player: 0, instanceId: id }).state;
  expect(getStat(state.players[0].board[0]!.stats.attack)).toBe(7);
  createEffectApi(state, catalog, []).destroy({ kind: 'minion', player: 0, instanceId: id });
  state = end(JSON.parse(JSON.stringify(state)));
  expect(state.players[0].graveyard[0]!.stats.attack!.modifiers).toHaveLength(1);
  state = end(end(state));
  expect(state.players[0].graveyard[0]!.stats.attack!.modifiers).toEqual([]);
});

test('frozen after a spent attack ignores generic duration expiration', () => {
  for (const duration of ['thisTurn', 'nextTurn', { turns: 1 }, 'whileSourceAlive', 'permanent'] as Duration[]) {
    const f = fixture();
    const source = f.summon();
    f.state.players[0].hero.attacksThisTurn = 1;
    f.api.addStatus(hero(), 'frozen', duration, source);
    f.api.destroy(source);
    const first = end(f.state);
    expect(first.players[0].hero.statuses[0]!.status).toBe('frozen');
    expect(end(end(first)).players[0].hero.statuses).toEqual([]);
  }
});
