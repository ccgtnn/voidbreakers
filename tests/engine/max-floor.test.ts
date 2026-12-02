import { expect, test } from 'vitest';
import { createCatalog } from '../../src/content/index';
import { createCardInstance, createMatchState, createMinion, getStat } from '../../src/engine/index';
import { refreshAuras } from '../../src/engine/auras/index';

const catalog = createCatalog();

function costWithConductor(cardId: string): number {
  const conductor = catalog.get('mage-16');
  if (!conductor) throw new Error('Missing mage-16 in the real catalog');
  const state = createMatchState();
  state.players[0].board.push(createMinion(state.nextInstanceId++, conductor, 0, state.turn));
  const card = createCardInstance(state.nextInstanceId++, cardId);
  state.players[0].hand.push(card);
  refreshAuras(state, catalog);
  return getStat(card.stats.cost!);
}

test.each([
  ['coin', 0, 0],
  ['mage-09', 3, 1],
  ['mage-02', 1, 1],
  ['mage-06', 2, 1],
])('real catalog: %s with base cost %i costs %i with Безмолвный Дирижёр on board', (cardId, _base, expected) => {
  expect(costWithConductor(cardId)).toBe(expected);
});
