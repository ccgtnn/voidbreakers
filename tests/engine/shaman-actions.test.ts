import { expect, test } from 'vitest';
import type { EntityRef } from '../../src/effects/index';
import { dispatch, legalActions } from '../../src/engine/index';
import type { Action, MatchState } from '../../src/engine/index';
import { createRng, nextRandom } from '../../src/shared/index';
import { act, cards, end, fixture, hero, put, summon } from './shaman-fixture';

function candidates(state: MatchState): Action[] {
  const player = state.activePlayer;
  const owner = state.players[player];
  const refs: EntityRef[] = [hero(), hero(1), ...state.players.flatMap((entry, index) =>
    entry.board.map(({ instanceId }) => ({
      kind: 'minion' as const, player: index === 0 ? 0 as const : 1 as const, instanceId, zone: 'board' as const,
    })))];
  const actions: Action[] = [{ type: 'endTurn', player }, { type: 'heroPower', player }];
  for (const target of refs) {
    actions.push({ type: 'heroPower', player, target });
    for (const attacker of refs) actions.push({ type: 'attack', player, attacker, defender: target });
  }
  for (const { instanceId, cardId } of owner.hand) {
    const play = { type: 'playCard' as const, player, instanceId };
    const placements = cards.get(cardId)?.type === 'minion'
      ? Array.from({ length: owner.board.length + 1 }, (_, position) => ({ ...play, position })) : [play];
    for (const placement of placements) {
      actions.push(placement, ...refs.map(target => ({ ...placement, target })));
    }
  }
  return actions;
}

const key = (action: Action) => JSON.stringify(Object.entries(action).sort(([a], [b]) => a.localeCompare(b)));

test.each([1, 7, 42, 123])('seed %i: Shaman legalActions iff dispatch accepts canonical candidates', seed => {
  const initial = fixture(3 + seed % 5, seed);
  summon(initial, 'a');
  summon(initial, 'b', 1);
  const played = act(initial, put(initial, 'overload')).state;
  let state = end(end(played).state).state;
  const random = createRng(seed);

  for (let step = 0; step < 12 && state.winner === null; step++) {
    const player = state.activePlayer;
    if (state.players[player].hand.length <= 4) {
      for (const id of ['overload', 'nine', 'summon-pool', 'slime-transform', 'banner', 'kill']) put(state, id);
    }
    const legal = legalActions(state, cards, player);
    const keys = new Set(legal.map(key));
    for (const action of [...legal, ...candidates(state)]) {
      expect(!dispatch(state, action, cards).error, JSON.stringify({ seed, step, action })).toBe(keys.has(key(action)));
    }
    state = dispatch(state, legal[Math.floor(nextRandom(random) * legal.length)]!, cards).state;
  }
});
