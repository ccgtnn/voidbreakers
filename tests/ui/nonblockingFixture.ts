import { expect } from 'vitest';
import { createCardInstance, createEffectApi, type PlayerId } from '../../src/engine/index';
import { act, match, newMatch, skipAnimations, viewer } from '../../src/ui/game/store';
import { catalog } from '../../src/ui/game/catalog';

export function humanPosition(ids: string[] = []) {
  newMatch('hot-seat'); skipAnimations();
  while (match.value.pendingChoices.length) {
    expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
    skipAnimations();
  }
  const player = viewer.value, enemy = (1 - player) as PlayerId;
  const owner = match.value.players[player];
  owner.manaCrystals = 10; owner.manaSpent = 0;
  for (const p of match.value.players) { p.board = []; p.hand = []; }
  const cards = ids.map(id => createCardInstance(match.value.nextInstanceId++, id));
  owner.hand.push(...cards);
  const play = (index: number, extra = {}) => act({ type: 'playCard', player, instanceId: cards[index]!.instanceId, ...extra });
  const summon = (side: PlayerId, id = 'neutral-09') => {
    createEffectApi(match.value, catalog, []).summon(side, id);
    const minion = match.value.players[side].board.at(-1)!; minion.summonedOnTurn = 0;
    return { kind: 'minion' as const, player: side, instanceId: minion.instanceId };
  };
  return { player, enemy, owner, cards, play, summon };
}
