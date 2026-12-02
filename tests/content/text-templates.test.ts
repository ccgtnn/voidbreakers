import { expect, test } from 'vitest';
import { createCatalog } from '../../src/content/index';
import { describeCard } from '../../src/effects/index';
import type { CardDef, Duration, Effect, TargetSpec } from '../../src/effects/index';

const card = (effects: Effect[], overrides: Partial<CardDef> = {}): CardDef => ({
  id: 'arbitrary', name: 'Произвольная карта', class: 'neutral', type: 'spell', cost: 0,
  rarity: 'common', tags: [], keywords: [], auras: [],
  abilities: [{ trigger: { on: 'spell' }, effects }], ...overrides,
});
const chosen: TargetSpec = { type: 'chosen', filter: { kind: 'minion' } };
const modify = (stat: 'attack' | 'health', value = 2, target: TargetSpec = chosen, duration: Duration = 'permanent'): Effect => ({
  type: 'modifyStat', stat, value, target, duration, op: 'add',
});

test.each([
  [0, 'урона', 'карт', 'существ'], [1, 'урон', 'карту', 'существо'],
  [2, 'урона', 'карты', 'существа'], [4, 'урона', 'карты', 'существа'],
  [5, 'урона', 'карт', 'существ'], [11, 'урона', 'карт', 'существ'],
  [12, 'урона', 'карт', 'существ'], [14, 'урона', 'карт', 'существ'],
  [21, 'урон', 'карту', 'существо'], [22, 'урона', 'карты', 'существа'],
  [25, 'урона', 'карт', 'существ'], [111, 'урона', 'карт', 'существ'],
] as const)('declines quantities for %i', (n, damage, cards, minions) => {
  expect(describeCard(card([
    { type: 'damage', target: chosen, amount: n }, { type: 'draw', count: n },
    { type: 'summon', cardId: 'unknown', count: n }, { type: 'gainArmor', amount: n },
  ]))).toBe(`Нанесите ${n} ед. урона существу. Возьмите ${n === 1 ? '' : `${n} `}${cards}. `
    + `Призовите ${n === 1 ? 'существо' : n === 2 ? 'двух существ' : `${n} ${minions}`} «unknown». Получите ${n} ед. брони.`);
});

test('catalog descriptions ignore card ids and names without mutating data', () => {
  const catalog = createCatalog();
  const lookup = catalog.get.bind(catalog);
  for (const original of catalog.values()) {
    const before = structuredClone(original);
    expect(describeCard({ ...original, id: 'replaced', name: 'Заменённое имя' }, lookup))
      .toBe(describeCard(original, lookup));
    expect(original).toEqual(before);
  }
});

test('merges equal attack/health buffs independently of object field order', () => {
  const other: TargetSpec = { filter: { side: 'enemy', kind: 'minion' }, type: 'chosen' };
  const target: TargetSpec = { type: 'chosen', filter: { kind: 'minion', side: 'enemy' } };
  expect(describeCard(card([modify('attack', 2, target), modify('health', 2, other)])))
    .toBe('Дайте вражескому существу +2/+2.');
});

test.each([
  [modify('attack'), modify('health', 3)],
  [modify('attack'), modify('health', 2, 'source')],
  [modify('attack'), modify('health', 2, chosen, 'thisTurn')],
  [modify('health'), modify('attack')],
  [modify('attack'), { type: 'draw', count: 1 }, modify('health')],
  [modify('attack', 2, { type: 'random', filter: { kind: 'minion' }, count: 1 }),
    modify('health', 2, { type: 'random', filter: { kind: 'minion' }, count: 1 })],
] satisfies Effect[][])('keeps separate buffs when their semantics differ (%#)', (...effects) => {
  const text = describeCard(card(effects));
  expect(text).not.toContain('/');
  expect(text).toContain('к атаке');
  expect(text).toContain('к здоровью');
});

test('orders keywords, auras and abilities and preserves duration', () => {
  expect(describeCard(card([modify('attack', 3, 'source', 'thisTurn')], {
    keywords: ['taunt'], auras: [{ scope: 'source', stat: 'attack', op: 'add', value: 2 }],
  }))).toBe('Провокация. Это существо получает +2 к атаке. Это существо получает +3 к атаке до конца хода.');
});

test('passes lookup through conditional, discover and registered ability effects', () => {
  const token = card([], { id: 'token', name: 'Тестовый токен', type: 'minion' });
  const summon: Effect = { type: 'summon', cardId: token.id, count: 1 };
  const definition = card([
    { type: 'if', condition: { type: 'targetMatches', filter: { damaged: true } }, then: [summon], else: [summon] },
    { type: 'addTrigger', owner: 'source', once: false, ability: { trigger: { on: 'turnEnd' }, effects: [summon] } },
    { type: 'discover', pool: {}, then: [summon] },
  ]);
  const withNames = describeCard(definition, (id) => id === token.id ? token : undefined);
  expect(withNames.match(/«Тестовый токен»/g)).toHaveLength(4);
  expect(withNames).not.toContain('«token»');
  expect(describeCard(definition)).toBe(describeCard(definition, () => undefined));
  expect(describeCard(definition).match(/«token»/g)).toHaveLength(4);
});

test('empty effect lists emit no text or punctuation, including nested lists', () => {
  expect(describeCard(card([]))).toBe('');
  expect(describeCard(card([{ type: 'if', condition: { type: 'counterAtLeast', name: 'n', value: 1 }, then: [] }]))).toBe('');
});

test('cost floor is not combined across different aura conditions or scopes', () => {
  const definition = card([], { auras: [
    { scope: { kind: 'card', cardType: 'spell', side: 'friendly' }, stat: 'cost', op: 'add', value: -2 },
    { scope: { kind: 'card', cardType: 'spell', side: 'enemy' }, stat: 'cost', op: 'max', value: 1 },
  ] });
  const before = structuredClone(definition);
  expect(describeCard(definition)).not.toContain('(но не меньше');
  expect(describeCard(definition)).toContain('вражеских');
  expect(definition).toEqual(before);
});
