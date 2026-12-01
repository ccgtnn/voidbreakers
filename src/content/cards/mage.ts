import type { CardDef } from '../../effects/index';

const frozen = { status: 'frozen', duration: 'permanent' } as const;
const anyCharacter = { side: 'any', kind: 'character' } as const;
const chosenCharacter = { type: 'chosen', filter: anyCharacter } as const;
const enemyMinions = { side: 'enemy', kind: 'minion' } as const;

export const mageCards: CardDef[] = [
  {
    id: 'mage-01', name: 'Осколки тишины', type: 'spell', cost: 1,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'character' } }, amount: 3, split: true },
    ] }],
    tags: ['removal'],
  },
  {
    id: 'mage-02', name: 'Ледяная игла', type: 'spell', cost: 1,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'if', condition: { type: 'targetMatches', filter: { status: 'frozen' } },
        then: [{ type: 'damage', target: chosenCharacter, amount: 3 }],
        else: [{ type: 'addStatus', target: chosenCharacter, ...frozen }] },
    ] }],
    tags: ['freeze', 'removal'],
  },
  {
    id: 'mage-03', name: 'Отражение хора', type: 'spell', cost: 1,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'summon', cardId: 'mage-04', count: 2 },
    ] }],
    tags: ['taunt'],
  },
  {
    id: 'mage-04', name: 'Отражение', type: 'minion', cost: 0, attack: 0, health: 2,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: ['taunt'], abilities: [], auras: [],
    token: true, tags: ['taunt'],
  },
  {
    id: 'mage-05', name: 'Послушник хора', type: 'minion', cost: 1, attack: 1, health: 2,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'afterSpell', whose: 'friendly' }, effects: [
      { type: 'modifyStat', target: 'source', stat: 'attack', op: 'add', value: 1, duration: 'permanent' },
    ] }],
    tags: [],
  },
  {
    id: 'mage-06', name: 'Иней', type: 'spell', cost: 2,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: chosenCharacter, amount: 3 },
      { type: 'addStatus', target: chosenCharacter, ...frozen },
    ] }],
    tags: ['freeze', 'removal'],
  },
  {
    id: 'mage-07', name: 'Звон безмолвия', type: 'spell', cost: 2,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: { type: 'all', filter: { ...enemyMinions, not: { status: 'frozen' } } }, amount: 1 },
      { type: 'damage', target: { type: 'all', filter: { ...enemyMinions, status: 'frozen' } }, amount: 2 },
    ] }],
    tags: ['freeze', 'aoe'],
  },
  {
    id: 'mage-08', name: 'Глиф памяти', type: 'spell', cost: 2,
    class: 'mage', faction: 'choir', rarity: 'epic', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'discover', pool: { class: 'mage', cardType: 'spell' }, then: [
        { type: 'modifyStat', target: 'eventTarget', stat: 'cost', op: 'add', value: -1, duration: 'permanent' },
      ] },
    ] }],
    tags: ['discover', 'cost-reduction'],
  },
  {
    id: 'mage-09', name: 'Шёпот знания', type: 'spell', cost: 3,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [{ type: 'draw', count: 2 }] }],
    tags: ['draw'],
  },
  {
    id: 'mage-10', name: 'Конус стужи', type: 'spell', cost: 3,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'addStatus', target: { type: 'chosenAndAdjacent', filter: { side: 'any', kind: 'minion' } }, ...frozen },
      { type: 'damage', target: { type: 'chosenAndAdjacent', filter: { side: 'any', kind: 'minion' } }, amount: 1 },
    ] }],
    tags: ['freeze', 'aoe'],
  },
  {
    id: 'mage-11', name: 'Холод хора', type: 'spell', cost: 4,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'addStatus', target: { type: 'all', filter: enemyMinions }, ...frozen },
    ] }],
    tags: ['freeze', 'aoe'],
  },
  {
    id: 'mage-12', name: 'Певчий элементаль льда', type: 'minion', cost: 4, attack: 3, health: 6,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'dealtDamage', who: 'source' }, effects: [
      { type: 'addStatus', target: 'eventTarget', ...frozen },
    ] }],
    tags: ['freeze'],
  },
  {
    id: 'mage-13', name: 'Псионический удар', type: 'spell', cost: 4,
    class: 'mage', faction: 'choir', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: chosenCharacter, amount: 6 },
    ] }],
    tags: ['removal', 'burn'],
  },
  {
    id: 'mage-14', name: 'Метель хора', type: 'spell', cost: 6,
    class: 'mage', faction: 'choir', rarity: 'rare', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: { type: 'all', filter: enemyMinions }, amount: 2 },
      { type: 'addStatus', target: { type: 'all', filter: enemyMinions }, ...frozen },
    ] }],
    tags: ['freeze', 'aoe'],
  },
  {
    id: 'mage-15', name: 'Эйра Велес, Певчая Инея', type: 'minion', cost: 7, attack: 5, health: 7,
    class: 'mage', faction: 'choir', rarity: 'legendary', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [
      { type: 'addStatus', target: { type: 'all', filter: enemyMinions }, ...frozen },
      { type: 'addTrigger', owner: 'player', once: true, ability: {
        trigger: { on: 'turnStart', whose: 'friendly' }, effects: [
          { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'character', status: 'frozen' } }, amount: 2 },
        ],
      } },
    ] }],
    tags: ['freeze', 'aoe'],
  },
  {
    id: 'mage-16', name: 'Безмолвный Дирижёр', type: 'minion', cost: 9, attack: 6, health: 6,
    class: 'mage', faction: 'choir', rarity: 'legendary', keywords: [],
    abilities: [{ trigger: { on: 'deathrattle' }, effects: [
      { type: 'discover', pool: { class: 'mage', cardType: 'spell' } },
    ] }],
    auras: [
      { stat: 'cost', op: 'add', value: -2, scope: { side: 'friendly', kind: 'card', zone: 'hand', cardType: 'spell' } },
      { stat: 'cost', op: 'max', value: 1, scope: { side: 'friendly', kind: 'card', zone: 'hand', cardType: 'spell' } },
    ],
    tags: ['discover', 'cost-reduction'],
  },
];
