import type { CardDef } from '../../effects/index';

const minion = { type: 'chosen', filter: { kind: 'minion' } } as const;
const character = { type: 'chosen', filter: { kind: 'character' } } as const;

export const priestCards: CardDef[] = [
  {
    id: 'priest-01', name: 'Литургия стойкости', type: 'spell', cost: 1,
    class: 'priest', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'modifyStat', target: minion, stat: 'health', op: 'add', value: 2, duration: 'permanent' },
      { type: 'draw', count: 1 },
    ] }], tags: ['buff', 'draw'],
  },
  {
    id: 'priest-02', name: 'Карающий луч', type: 'spell', cost: 1,
    class: 'priest', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: character, amount: 2 },
    ] }], tags: ['removal'],
  },
  {
    id: 'priest-03', name: 'Послушница Маяка', type: 'minion', cost: 1, attack: 1, health: 3,
    class: 'priest', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'healed', who: 'any', targetKind: 'minion' }, effects: [
      { type: 'draw', count: 1 },
    ] }], tags: ['draw'],
  },
  {
    id: 'priest-04', name: 'Удар разлома', type: 'spell', cost: 2,
    class: 'priest', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: 'enemyHero', amount: 5 },
    ] }], tags: ['removal'],
  },
  {
    id: 'priest-05', name: 'Слово Пустоты: Скорбь', type: 'spell', cost: 2,
    class: 'priest', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'destroy', target: { type: 'chosen', filter: { kind: 'minion', not: { attackAtLeast: 4 } } } },
    ] }], tags: ['removal'],
  },
  {
    id: 'priest-06', name: 'Укрепление оболочки', type: 'spell', cost: 2,
    class: 'priest', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'modifyStat', target: minion, stat: 'health', op: 'add',
        value: { type: 'targetStat', stat: 'health' }, duration: 'permanent' },
    ] }], tags: ['buff'],
  },
  {
    id: 'priest-07', name: 'Слово Пустоты: Распад', type: 'spell', cost: 3,
    class: 'priest', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'destroy', target: { type: 'chosen', filter: { kind: 'minion', attackAtLeast: 5 } } },
    ] }], tags: ['removal'],
  },
  {
    id: 'priest-08', name: 'Отголосок разума', type: 'spell', cost: 3,
    class: 'priest', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'copyFromDeck', side: 'enemy', count: 2 },
    ] }], tags: ['value'],
  },
  {
    id: 'priest-09', name: 'Капеллан Бастиона', type: 'minion', cost: 3, attack: 3, health: 4,
    class: 'priest', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'deathrattle' }, effects: [
      { type: 'modifyStat', target: { type: 'random', count: 1, filter: { kind: 'minion', side: 'friendly' } },
        stat: 'health', op: 'add', value: 3, duration: 'permanent' },
    ] }], tags: ['buff'],
  },
  {
    id: 'priest-10', name: 'Литургист-еретик', type: 'minion', cost: 4, attack: 3, health: 5,
    class: 'priest', faction: 'choir', rarity: 'rare', keywords: [], abilities: [],
    auras: [{ scope: { kind: 'player', side: 'friendly' }, stat: 'healingToDamage', op: 'add', value: 1 }],
    tags: ['removal'],
  },
  {
    id: 'priest-11', name: 'Вспышка очищения', type: 'spell', cost: 5,
    class: 'priest', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: { type: 'all', filter: { kind: 'minion', side: 'enemy' } }, amount: 2 },
      { type: 'heal', target: { type: 'all', filter: { kind: 'character', side: 'friendly' } }, amount: 2 },
    ] }], tags: ['aoe', 'heal'],
  },
  {
    id: 'priest-12', name: 'Хранитель Реликвария', type: 'minion', cost: 6, attack: 6, health: 6,
    class: 'priest', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [
      { type: 'modifyStat', target: { type: 'chosen', filter: { kind: 'minion', side: 'friendly' } },
        stat: 'health', op: 'add', value: 3, duration: 'permanent' },
    ] }], tags: ['buff'],
  },
  {
    id: 'priest-13', name: 'Очищающий залп', type: 'spell', cost: 6,
    class: 'priest', faction: 'choir', rarity: 'rare', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: character, amount: 5 },
      { type: 'heal', target: 'friendlyHero', amount: 5 },
    ] }], tags: ['removal', 'heal'],
  },
  {
    id: 'priest-14', name: 'Архилитургист Валарис', type: 'minion', cost: 7, attack: 7, health: 7,
    class: 'priest', faction: 'choir', rarity: 'legendary', keywords: [], abilities: [],
    auras: [{ scope: { kind: 'player', side: 'friendly' }, stat: 'spellAndHeroPowerMultiplier', op: 'multiply', value: 2 }],
    tags: ['value'],
  },
  {
    id: 'priest-15', name: 'Подчинение разлома', type: 'spell', cost: 10,
    class: 'priest', faction: 'choir', rarity: 'legendary', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'takeControl', target: { type: 'chosen', filter: { kind: 'minion', side: 'enemy', zone: 'board' } } },
    ] }], tags: ['removal'],
  },
];
