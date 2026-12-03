import { expect, test } from 'vitest';
import { createEffectApi, dispatch, legalActions } from '../../src/engine/index';
import type { Action } from '../../src/engine/index';
import type { EntityRef } from '../../src/effects/index';
import { cards, fixture, hero } from './tribes-fixture';
import { refreshAuras } from '../../src/engine/auras/index';

const key = (action: Action) => JSON.stringify(action);

test.each(Array.from({ length: 8 }, (_, i) => i + 1))('seed %i: tribe/keyword legalActions iff dispatch accepts', seed => {
  const f = fixture();
  f.summon('charger'); f.summon(); f.summon('mech'); f.summon('beast', 1); f.summon('mech', 1);
  let state = f.state;
  let rng = seed;
  const random = () => { rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0; return rng / 2 ** 32; };
  for (let step = 0; step < 12 && state.winner === null; step++) {
    const player = state.activePlayer;
    state.players[player].manaSpent = 0;
    const api = createEffectApi(state, cards, []);
    if (state.players[player].hand.length < 6) {
      for (const id of ['taunt', 'shield', 'charge', 'silence', 'kill', 'shot']) api.createCard(player, id, 'hand');
    }
    refreshAuras(state, cards);
    const legal = legalActions(state, cards, player);
    const keys = new Set(legal.map(key));
    const refs: EntityRef[] = [hero(0), hero(1), ...state.players.flatMap((owner, player) => owner.board
      .map(unit => ({ kind: 'minion' as const, player: player as 0 | 1, instanceId: unit.instanceId, zone: 'board' as const })))];
    const candidates: Action[] = [...legal];
    for (const attacker of refs) for (const defender of refs) candidates.push({ type: 'attack', player, attacker, defender });
    for (const card of state.players[player].hand) {
      for (const target of refs) candidates.push({ type: 'playCard', player, instanceId: card.instanceId, target });
      candidates.push({ type: 'playCard', player, instanceId: card.instanceId });
    }
    for (const action of candidates) {
      expect(!dispatch(state, action, cards).error, JSON.stringify({ seed, step, action })).toBe(keys.has(key(action)));
    }
    const chosen = legal[Math.floor(random() * legal.length)]!;
    state = dispatch(state, chosen, cards).state;
    const copy = structuredClone(state);
    refreshAuras(copy, cards);
    expect(copy).toEqual(state);
  }
});
