import { describe, expect, it } from 'vitest';
import { createMinion, type StoredStatus } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { minionFlags } from '../../src/ui/game/selectors';

describe('minion property flags', () => {
  it('reads taunt granted by a status on a minion without the card keyword', () => {
    const card = catalog.get('neutral-01')!;
    const minion = createMinion(56, card, 0, 1);
    expect(card.keywords).not.toContain('taunt');
    expect(minionFlags(minion, []).taunt).toBe(false);

    minion.statuses = [{ status: 'taunt' as StoredStatus['status'], duration: 'permanent',
      source: { kind: 'hero', player: 0 }, appliedOnTurn: 1 }];
    expect(minionFlags(minion, []).taunt).toBe(true);
  });
});
