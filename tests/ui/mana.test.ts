import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { expect, test } from 'vitest';
import { createMatchState, createStat } from '../../src/engine/index';
import { manaCrystals } from '../../src/ui/game/selectors';
import ManaColumn from '../../src/ui/components/ManaColumn.vue';

const cases = [
  { name: 'ordinary mana', count: 5, spent: 2, locked: 0, pending: 0, lit: 3, dim: 2, locks: 0 },
  { name: 'partial lock', count: 5, spent: 1, locked: 2, pending: 0, lit: 2, dim: 1, locks: 2 },
  { name: 'full lock', count: 5, spent: 0, locked: 5, pending: 0, lit: 0, dim: 0, locks: 5 },
  { name: 'lock beyond scale', count: 3, spent: 0, locked: 8, pending: 0, lit: 0, dim: 0, locks: 3 },
  { name: 'empty scale', count: 0, spent: 0, locked: 8, pending: 0, lit: 0, dim: 0, locks: 0 },
  { name: 'pending only', count: 5, spent: 1, locked: undefined, pending: 3, lit: 4, dim: 1, locks: 0 },
  { name: 'missing fields', count: 5, spent: 2, locked: undefined, pending: undefined, lit: 3, dim: 2, locks: 0 },
  { name: 'current and pending locks', count: 5, spent: 1, locked: 2, pending: 4, lit: 2, dim: 1, locks: 2 },
  { name: 'temporary mana', count: 5, spent: 0, temp: 2, locked: 2, pending: 0, lit: 5, dim: 0, locks: 2 },
  { name: 'Coin with Overload at 10 crystals', count: 10, spent: 0, temp: 1, locked: 2, pending: 0, lit: 9, dim: 0, locks: 1 },
  { name: 'maximum scale', count: 10, spent: 0, temp: 3, locked: 2, pending: 0, lit: 10, dim: 0, locks: 0 },
  { name: 'Coin mana spent', count: 10, spent: 1, temp: 1, locked: 2, pending: 0, lit: 8, dim: 0, locks: 2 },
  { name: 'spending beyond Coin', count: 10, spent: 2, temp: 1, locked: 2, pending: 0, lit: 7, dim: 1, locks: 2 },
  { name: 'temporary overflow spent', count: 10, spent: 1, temp: 3, locked: 2, pending: 0, lit: 10, dim: 0, locks: 0 },
  { name: 'temporary mana exhausted', count: 10, spent: 3, temp: 3, locked: 2, pending: 0, lit: 8, dim: 0, locks: 2 },
];

for (const side of ['player', 'enemy'] as const) {
  test.each(cases)(`${side}: $name`, async (row) => {
    const player = createMatchState().players[0];
    player.manaCrystals = row.count;
    player.manaSpent = row.spent;
    player.stats.tempMana = createStat(row.temp ?? 0);
    if (row.locked !== undefined) player.manaLocked = row.locked;
    if (row.pending !== undefined) player.overloadPending = row.pending;
    const crystals = manaCrystals(player);
    expect(crystals.lit + crystals.dim + crystals.locked).toBeLessThanOrEqual(10);
    expect(crystals).toEqual({ lit: row.lit, dim: row.dim, locked: row.locks });
    const html = await renderToString(createSSRApp(ManaColumn, { side, crystals }));
    expect(html).toContain(`aria-label="Мана: ${row.lit}"`);
    expect(html.match(/class="mana-cell"/g) ?? []).toHaveLength(row.lit + row.dim + row.locks);
    const crystalClasses = [...html.matchAll(/class="([^"]*)"/g)]
      .map(match => match[1]!.split(/\s+/)).filter(tokens => tokens.includes('mana-crystal'));
    expect(crystalClasses.filter(tokens => tokens.includes('lit'))).toHaveLength(row.lit);
    expect(html.match(/class="mana-crystal"/g) ?? []).toHaveLength(row.dim);
    expect(crystalClasses.filter(tokens => tokens.includes('locked'))).toHaveLength(row.locks);
    expect(html.match(/class="mana-lock"/g) ?? []).toHaveLength(row.locks);
    expect(html.match(/role="img" aria-label="Кристалл маны заблокирован Перегрузкой"/g) ?? [])
      .toHaveLength(row.locks);
    expect(html.match(/class="mana-lock" aria-hidden="true"/g) ?? []).toHaveLength(row.locks);
  });
}
