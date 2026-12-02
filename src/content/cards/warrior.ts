import type { CardDef } from '../../effects/index';

export const warriorCards: CardDef[] = [
  {
    id: 'warrior-01', name: 'Щитовой отпор', type: 'spell', cost: 1,
    class: 'warrior', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: { type: 'chosen', filter: { side: 'any', kind: 'minion' } }, amount: 2 },
      { type: 'gainArmor', amount: 2 },
    ] }],
    tags: ['removal', 'armor'],
  },
  {
    id: 'warrior-02', name: 'Таран щитом', type: 'spell', cost: 1,
    class: 'warrior', faction: 'protectorate', rarity: 'epic', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: { type: 'chosen', filter: { side: 'any', kind: 'minion' } },
        amount: { type: 'armor', of: 'friendly', max: 10 } },
    ] }],
    tags: ['removal', 'armor'],
  },
  {
    id: 'warrior-03', name: 'Строевой вихрь', type: 'spell', cost: 1,
    class: 'warrior', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: { type: 'all', filter: { side: 'any', kind: 'minion' } }, amount: 1 },
      { type: 'gainArmor', amount: { type: 'count', filter: { side: 'friendly', kind: 'minion' } } },
    ] }],
    tags: ['aoe', 'armor'],
  },
  {
    id: 'warrior-04', name: 'Оружейник Бастиона', type: 'minion', cost: 2, attack: 1, health: 4,
    class: 'warrior', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'damaged', who: 'friendly', targetKind: 'minion' }, effects: [
      { type: 'gainArmor', amount: 1 },
    ] }],
    tags: ['armor'],
  },
  {
    id: 'warrior-05', name: 'Приговор', type: 'spell', cost: 2,
    class: 'warrior', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'destroy', target: { type: 'chosen', filter: { side: 'enemy', kind: 'minion', damaged: true } } },
    ] }],
    tags: ['removal'],
  },
  {
    id: 'warrior-06', name: 'Сомкнуть щиты', type: 'spell', cost: 2,
    class: 'warrior', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'gainArmor', amount: 5 }, { type: 'draw', count: 1 },
    ] }],
    tags: ['armor', 'draw'],
  },
  {
    id: 'warrior-07', name: 'Топор присяги', type: 'weapon', cost: 2, attack: 2, durability: 2,
    class: 'warrior', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'afterAttack' }, effects: [{ type: 'gainArmor', amount: 1 }] }],
    tags: ['weapon', 'armor'],
  },
  {
    id: 'warrior-08', name: 'Чугунная плита', type: 'spell', cost: 3,
    class: 'warrior', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [{ type: 'gainArmor', amount: 8 }] }],
    tags: ['armor'],
  },
  {
    id: 'warrior-09', name: 'Ветеран-щитоносец', type: 'minion', cost: 4, attack: 2, health: 6,
    class: 'warrior', faction: 'protectorate', rarity: 'common', keywords: ['taunt'], abilities: [],
    auras: [{ stat: 'attack', op: 'add', value: 3, scope: 'source', condition: 'whileDamaged' }],
    tags: ['taunt'],
  },
  {
    id: 'warrior-10', name: 'Контрбатарея', type: 'minion', cost: 5, attack: 3, health: 3,
    class: 'warrior', faction: 'protectorate', rarity: 'rare', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [
      { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'minion' } }, amount: 5, split: true },
    ] }],
    tags: ['aoe', 'removal'],
  },
  {
    id: 'warrior-11', name: 'Секира Ардена', type: 'weapon', cost: 5, attack: 4, durability: 3,
    class: 'warrior', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'afterAttack', targetKind: 'minion' }, effects: [
      { type: 'gainArmor', amount: 2 },
    ] }],
    tags: ['weapon', 'armor'],
  },
  {
    id: 'warrior-12', name: 'Великая чистка', type: 'spell', cost: 8,
    class: 'warrior', faction: 'protectorate', rarity: 'epic', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'gainArmor', amount: { type: 'count', filter: { side: 'enemy', kind: 'minion' }, multiplier: 2 } },
      { type: 'destroy', target: { type: 'all', filter: { side: 'any', kind: 'minion' } } },
    ] }],
    tags: ['armor', 'aoe', 'removal'],
  },
  {
    id: 'warrior-13', name: 'Осадный тяжеловес', type: 'minion', cost: 6, attack: 4, health: 7,
    class: 'warrior', faction: 'protectorate', rarity: 'epic', keywords: ['taunt'], abilities: [],
    abilities: [{ trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [
      { type: 'modifyStat', target: { type: 'all', filter: {
        side: 'friendly', kind: 'card', zone: 'hand', cardType: 'minion', keyword: 'taunt',
      } }, stat: 'attack', op: 'add', value: 1, duration: 'permanent' },
      { type: 'modifyStat', target: { type: 'all', filter: {
        side: 'friendly', kind: 'card', zone: 'hand', cardType: 'minion', keyword: 'taunt',
      } }, stat: 'health', op: 'add', value: 1, duration: 'permanent' },
    ] }],
    tags: ['taunt'],
  },
  {
    id: 'warrior-14', name: 'Комендант Хальвар Стерн', type: 'minion', cost: 7, attack: 4, health: 9,
    class: 'warrior', faction: 'protectorate', rarity: 'legendary', keywords: ['taunt'], auras: [],
    abilities: [{ trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [{ type: 'gainArmor', amount: 4 }] }],
    tags: ['taunt', 'armor'],
  },
  {
    id: 'warrior-15', name: 'Последний Рубеж', type: 'minion', cost: 9, attack: 8, health: 8,
    class: 'warrior', faction: 'protectorate', rarity: 'legendary', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [
      { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'minion' } },
        amount: { type: 'armor', of: 'friendly' }, split: true },
      { type: 'loseArmor', amount: { type: 'armor', of: 'friendly', multiplier: 0.5 } },
    ] }],
    tags: ['armor', 'aoe', 'finisher'],
  },
];
