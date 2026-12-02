import { expect, test, vi } from 'vitest';
import { createCardInstance, createEffectApi, createMatchState, dispatch, legalActions } from '../../../src/engine/index';
import type { Action, MatchState } from '../../../src/engine/index';
import type { EntityRef } from '../../../src/effects/index';
import { actionError } from '../../../src/engine/validate';
import { refreshAuras } from '../../../src/engine/auras/index';
import { catalog, ready, start } from './fixture';

function seeded(seed: number) {
  let value = seed | 0;
  return () => { value ^= value << 13; value ^= value >>> 17; value ^= value << 5; return (value >>> 0) / 4294967296; };
}

function expectCurrentAuras(state: MatchState) {
  const refreshed = structuredClone(state);
  refreshAuras(refreshed, catalog);
  expect(refreshed).toEqual(state);
}

test.each(Array.from({ length: 20 }, (_, i) => i + 1))('seed %i: up to 150 randomly selected legal actions all dispatch', (seed) => {
  const random = seeded(seed * 7919);
  expectCurrentAuras(createMatchState());
  let { state } = start(seed);
  expectCurrentAuras(state);
  let steps = 0;
  for (; steps < 150 && state.winner === null; steps++) {
    const player = state.pendingChoices[0]?.player ?? state.activePlayer;
    const actions = legalActions(state, catalog, player);
    expect(actions.length).toBeGreaterThan(0);
    const action = actions[Math.floor(random() * actions.length)]!;
    const result = dispatch(state, action, catalog);
    expect(result.error, JSON.stringify({ seed, steps, action })).toBeUndefined();
    state = result.state;
    expectCurrentAuras(state);
  }
  expect(state.winner !== null || steps === 150).toBe(true);
});

// Omitted default positions, optional board zones and ignored spell positions are aliases.
function key(state: MatchState, action: Action): string {
  const canonical = { ...action };
  if (canonical.type === 'playCard') {
    const card = state.players[canonical.player].hand.find((c) => c.instanceId === canonical.instanceId);
    if (catalog.get(card?.cardId ?? '')?.type === 'minion') canonical.position ??= state.players[canonical.player].board.length;
    else delete canonical.position;
  }
  const sorted = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sorted);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
      .filter(([k, v]) => v !== undefined && !(k === 'zone' && v === 'board'))
      .sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, sorted(v)]));
    return value;
  };
  return JSON.stringify(sorted(canonical));
}

/** Independent superset of action shapes, intentionally including bad owners/targets/positions. */
function candidates(state: MatchState): Action[] {
  const refs: EntityRef[] = ([0, 1] as const).flatMap((player): EntityRef[] => [
    { kind: 'hero', player }, { kind: 'hero', player, zone: 'hand' }, { kind: 'player', player },
    { kind: 'minion', player, instanceId: -1 }, { kind: 'card', player, instanceId: -1, zone: 'hand' },
    { kind: 'weapon', player, instanceId: -1 },
    ...state.players[player].board.map((m): EntityRef => ({ kind: 'minion', player, instanceId: m.instanceId })),
    ...(['hand', 'deck', 'graveyard'] as const).flatMap((zone) => state.players[player][zone]
      .slice(0, 1).map((c): EntityRef => ({ kind: 'card', player, instanceId: c.instanceId, zone }))),
  ]);
  const all: Action[] = [];
  for (const player of [0, 1] as const) {
    all.push({ type: 'endTurn', player }, { type: 'mulligan', player, replace: [] },
      { type: 'mulligan', player, replace: [-1] });
    for (const index of [-1, 0, 1, 2, 3, 0.5]) all.push({ type: 'choose', player, index });
    for (const target of [undefined, ...refs]) {
      all.push({ type: 'heroPower', player, ...(target ? { target } : {}) });
      for (const instanceId of [-1, ...state.players[player].hand.map((c) => c.instanceId)]) {
        for (const position of [undefined, -1, 0, 1, 0.5, state.players[player].board.length, state.players[player].board.length + 1]) {
          all.push({ type: 'playCard', player, instanceId, ...(target ? { target } : {}),
            ...(position === undefined ? {} : { position }) });
        }
      }
    }
    for (const attacker of refs) for (const defender of refs) all.push({ type: 'attack', player, attacker, defender });
  }
  return all;
}

function audit(state: MatchState) {
  const before = structuredClone(state);
  const listed = [0, 1].flatMap((p) => legalActions(state, catalog, p as 0 | 1));
  const keys = new Set(listed.map((a) => key(state, a)));
  expect(keys.size).toBe(listed.length);
  for (const action of listed) expect(dispatch(state, action, catalog).error).toBeUndefined();
  for (const action of candidates(state)) {
    const accepted = dispatch(state, action, catalog).error === undefined;
    expect(accepted, JSON.stringify(action)).toBe(keys.has(key(state, action)));
  }
  expect(state).toEqual(before);
}

test('exhaustive action shapes agree with dispatch in combat, target, cost and board-slot states', () => {
  const state = ready('damagePower');
  state.players[0].hand = ['unit', 'bolt', 'cry', 'blade', 'armorPower', 'missing'].map((id) => createCardInstance(state.nextInstanceId++, id));
  state.players[1].hand = [];
  const api = createEffectApi(state, catalog, []);
  api.summon(0, 'charge'); api.summon(1, 'taunt'); api.summon(1, 'rush');
  audit(state);
  const blade = state.players[0].hand.find((c) => c.cardId === 'blade')!;
  const armed = dispatch(state, { type: 'playCard', player: 0, instanceId: blade.instanceId }, catalog).state;
  audit(armed);
  state.players[0].stats.boardSlots.base = 1;
  state.players[0].manaSpent = 10;
  audit(state);
  state.players[0].heroPower!.usedThisTurn = true;
  state.winner = 1;
  audit(state);
});

test('exhaustive choice shapes, empty target pools and unstarted state agree with dispatch', () => {
  audit(createMatchState());
  const opening = start().state;
  opening.players[0].hand = opening.players[0].hand.slice(0, 1);
  opening.players[1].hand = opening.players[1].hand.slice(0, 1);
  audit(opening);
  const state = ready('minionPower');
  state.players[0].hand = [createCardInstance(state.nextInstanceId++, 'cry'), createCardInstance(state.nextInstanceId++, 'bolt')];
  state.players[1].hand = [];
  audit(state);
  state.activePlayer = 1;
  state.pendingChoices = [{ kind: 'discover', player: 1, options: ['unit', 'taunt'], then: [],
    source: { kind: 'hero', player: 1 }, sourceType: 'heroPower' }];
  audit(state);
  expect(legalActions(state, catalog, 0)).toEqual([]);
  expect(legalActions(state, catalog, 1)).toEqual([{ type: 'choose', player: 1, index: 0 }, { type: 'choose', player: 1, index: 1 }]);
});

test('both mulligans expose one template, including the player behind the FIFO head', () => {
  const state = start().state;
  for (const player of [0, 1] as const) expect(legalActions(state, catalog, player))
    .toEqual([{ type: 'mulligan', player, replace: [] }]);
  const next = dispatch(state, { type: 'mulligan', player: 1, replace: [] }, catalog).state;
  expect(legalActions(next, catalog, 1)).toEqual([]);
});

test('legalActions and actionError read current auras without cloning or mutating frozen input', () => {
  const state = ready('damagePower');
  state.players[0].hand = [createCardInstance(state.nextInstanceId++, 'bolt')];
  state.players[0].manaCrystals = 0;
  const api = createEffectApi(state, catalog, []);
  api.summon(0, 'discount');
  // Direct test setup bypasses dispatch: prepare its aura invariant explicitly.
  refreshAuras(state, catalog);
  const before = structuredClone(state);
  const freeze = (value: object) => { Object.freeze(value); for (const item of Object.values(value)) if (item && typeof item === 'object') freeze(item); };
  freeze(state);
  const spy = vi.spyOn(globalThis, 'structuredClone').mockImplementation(() => { throw new Error('validation cloned state'); });
  let actions: Action[];
  try {
    actions = legalActions(state, catalog, 0);
    for (const action of actions) expect(actionError(state, action, catalog)).toBeUndefined();
  } finally { spy.mockRestore(); }
  expect(actions!.some((a) => a.type === 'playCard')).toBe(true);
  expect(state).toEqual(before);
  for (const action of actions!) expect(dispatch(state, action, catalog).error).toBeUndefined();
});
