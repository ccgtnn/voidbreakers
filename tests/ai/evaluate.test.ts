import { expect, test } from 'vitest';
import { DEFAULT_WEIGHTS, chooseAction } from '../../src/ai/index';
import { evaluate } from '../../src/ai/evaluate';
import { createEffectApi, createStat } from '../../src/engine/index';
import { catalog, ready, unit } from './fixture';

test('health, armor, current minion stats, keywords, weapon and hand score symmetrically', () => {
  const state = ready();
  const w = DEFAULT_WEIGHTS;
  const minion = unit(state, 0, 3, 5, true);
  createEffectApi(state, catalog, []).addModifier(
    { kind: 'minion', player: 0, instanceId: minion.instanceId },
    'attack', 'add', 2, 'permanent', { kind: 'hero', player: 0 });
  minion.damage = 2;
  state.players[0].hero.armor = 4;
  state.players[0].hero.damage = 1;
  const weapon = [...catalog.values()].find((card) => card.type === 'weapon')!;
  state.players[0].weapon = { instanceId: state.nextInstanceId++, cardId: weapon.id,
    stats: { attack: createStat(2), durability: createStat(3) }, destroyed: false, triggers: [] };
  const bonus = (catalog.get(minion.cardId)!.keywords ?? []).reduce((sum, keyword) =>
    sum + (typeof keyword === 'string' ? w[keyword] : w[keyword.type] * keyword.amount), 0);
  const expected = 3 * w.heroHealth + 5 * w.minionAttack + 3 * w.minionHealth
    + bonus + 6 * w.weapon + w.minionAlive + w.lethalThreat * (5 / 30) ** 2;
  expect(evaluate(state, catalog, 0)).toBe(expected);
  expect(evaluate(state, catalog, 1)).toBe(-expected);
  minion.keywords = [];
  expect(evaluate(state, catalog, 0)).toBe(expected - bonus);
});

test('status-granted taunt adds value to an otherwise identical minion', () => {
  const state = ready();
  const minion = unit(state, 0, 2, 3);
  const before = evaluate(state, catalog, 0);
  const api = createEffectApi(state, catalog, []);
  api.addStatus({ kind: 'minion', player: 0, instanceId: minion.instanceId },
    'taunt' as Parameters<typeof api.addStatus>[1], 'permanent', { kind: 'hero', player: 0 });
  expect(evaluate(state, catalog, 0)).toBe(before + DEFAULT_WEIGHTS.taunt);
});

test('hero attack counts as one weapon-weighted attack without a weapon', () => {
  const state = ready();
  const before = evaluate(state, catalog, 0);
  state.players[0].hero.stats.attack = createStat(2);
  expect(state.players[0].weapon).toBeNull();
  expect(evaluate(state, catalog, 0)).toBe(before + 2 * DEFAULT_WEIGHTS.weapon);
});

test('terminal wins and losses override any material advantage', () => {
  const state = ready();
  state.winner = 0;
  expect(evaluate(state, catalog, 0)).toBe(Infinity);
  expect(evaluate(state, catalog, 1)).toBe(-Infinity);
});

test('weight overrides affect selection without changing defaults', () => {
  const state = ready(); unit(state, 0, 3, 3);
  expect(chooseAction(state, catalog, 0).type).toBe('attack');
  expect(chooseAction(state, catalog, 0, { weights: { heroHealth: 0, lethalThreat: 0 } }).type).toBe('endTurn');
  expect(DEFAULT_WEIGHTS.heroHealth).toBe(1);
});

test('granted and aura keywords score like intrinsic ones, with additive spellDamage', () => {
  const state = ready();
  const minion = unit(state, 0, 2, 3);
  minion.keywords = ['taunt', 'divineShield', { type: 'spellDamage', amount: 3 }];
  const intrinsic = evaluate(state, catalog, 0);
  minion.keywords = [{ type: 'spellDamage', amount: 1 }];
  minion.grantedKeywords = [
    { keyword: 'taunt', duration: 'permanent', source: { kind: 'hero', player: 0 } },
    { keyword: 'spellDamage', duration: 'permanent', source: { kind: 'hero', player: 0 } },
  ];
  minion.auraKeywords = [{ id: 'shield', keyword: 'divineShield' }, { id: 'spell', keyword: 'spellDamage' }];
  expect(evaluate(state, catalog, 0)).toBe(intrinsic);
  expect(createEffectApi(state, catalog, []).spellDamage(0)).toBe(3);
  minion.auraKeywords[0]!.consumed = true;
  expect(evaluate(state, catalog, 0)).toBe(intrinsic - DEFAULT_WEIGHTS.divineShield);
});
