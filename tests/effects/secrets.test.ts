import { expect, test } from 'vitest';
import { describeCard, validateCard, type CardDef } from '../../src/effects/index';

const secret = (): CardDef => ({ id: 'test-mine', name: 'Мина', type: 'spell', cost: 2, class: 'hunter',
  rarity: 'common', keywords: [], abilities: [], auras: [], tags: [],
  secret: { trigger: { on: 'beforeAttack', who: 'enemy', targetKind: 'hero' }, effects: [
    { type: 'damage', target: { type: 'all', filter: { kind: 'character', side: 'enemy' } }, amount: 2 },
  ] } });

test('secret describes its hidden delayed effect and validates from data without a card-id exception', () => {
  const card = secret();
  expect(validateCard(card)).toEqual([]);
  expect(describeCard(card)).toBe('Секрет: когда враг атакует вашего героя, нанесите 2 ед. урона всем вражеским персонажам.');
  expect(describeCard({ ...card, id: 'different-id' })).toBe(describeCard(card));
});

test.each(['minion', 'spellTrigger', 'wrongZone', 'chosen', 'discover', 'empty'] as const)('secret validation rejects %s', reason => {
  const card = secret();
  if (reason === 'minion') card.type = 'minion';
  if (reason === 'spellTrigger') card.secret!.trigger.on = 'spell';
  if (reason === 'wrongZone') card.secret!.trigger.activeIn = ['hand'];
  if (reason === 'chosen') card.secret!.effects = [{ type: 'damage', target: { type: 'chosen', filter: { kind: 'minion' } }, amount: 2 }];
  if (reason === 'discover') card.secret!.effects = [{ type: 'discover', pool: {} }];
  if (reason === 'empty') card.secret!.effects = [];
  expect(validateCard(card).length).toBeGreaterThan(0);
});

test('secret reveal trigger on a weapon is described without making it a secret itself', () => {
  const card = secret(); delete card.secret; card.type = 'weapon';
  card.abilities = [{ trigger: { on: 'secretRevealed', who: 'friendly' }, effects: [
    { type: 'modifyStat', target: 'source', stat: 'durability', op: 'add', value: 1, duration: 'permanent' },
  ] }];
  expect(validateCard(card)).toEqual([]);
  expect(describeCard(card)).toBe('Когда раскрывается ваш секрет, получает +1 к прочности.');
  expect(describeCard({ ...card, id: 'another-weapon' })).toBe(describeCard(card));
});
