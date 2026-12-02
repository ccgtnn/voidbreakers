import { describe, expect, test } from 'vitest';
import { createCatalog } from '../../src/content/index';
import { createEffectApi, createMatchState, createMinion, hasProperty } from '../../src/engine/index';

const catalog = createCatalog();

function makeMinion(cardId: string) {
  const card = catalog.get(cardId);
  if (!card) throw new Error(`Missing catalog card: ${cardId}`);
  return createMinion(1, card, 0, 0);
}

describe('public hasProperty', () => {
  test('reads taunt from a real catalog card keyword', () => {
    const minion = makeMinion('neutral-13');

    expect(hasProperty(minion, 'taunt')).toBe(true);
  });

  test('reads taunt from a status added by an effect', () => {
    const state = createMatchState();
    const minion = makeMinion('neutral-01');
    state.players[0]!.board.push(minion);
    const api = createEffectApi(state, catalog, []);
    const target = { kind: 'minion', player: 0, instanceId: minion.instanceId, zone: 'board' } as const;
    const source = { kind: 'hero', player: 0 } as const;

    expect(hasProperty(minion, 'taunt')).toBe(false);
    // hasProperty also recognizes effect statuses outside the narrower StatusName union.
    api.addStatus(target, 'taunt' as Parameters<typeof api.addStatus>[1], 'permanent', source);
    expect(hasProperty(minion, 'taunt')).toBe(true);
  });

  test('returns false for an ordinary minion', () => {
    const minion = makeMinion('neutral-01');

    expect(hasProperty(minion, 'taunt')).toBe(false);
  });
});
