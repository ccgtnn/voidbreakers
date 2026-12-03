import type { CardDef } from '../../effects/index';

const chosenMinion = { type: 'chosen', filter: { side: 'any', kind: 'minion' } } as const;
const chosenCharacter = { type: 'chosen', filter: { side: 'any', kind: 'character' } } as const;

export const paladinCards: CardDef[] = [
  // paladin-01 зарезервирован для «Клятвы самопожертвования».
  {
    id: 'paladin-02', name: 'Печать доблести', type: 'spell', cost: 1,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'modifyStat', target: chosenMinion, stat: 'attack', op: 'add', value: 3, duration: 'permanent' },
    ] }],
    tags: ['buff'],
  },
  {
    id: 'paladin-03', name: 'Клинок ополчения', type: 'weapon', cost: 1, attack: 1, durability: 4,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], abilities: [], auras: [],
    tags: ['weapon'],
  },
  {
    id: 'paladin-04', name: 'Освящённый свет', type: 'spell', cost: 2,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'heal', target: chosenCharacter, amount: 6 },
    ] }],
    tags: ['heal'],
  },
  {
    id: 'paladin-05', name: 'Усмирение разлома', type: 'spell', cost: 2,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'modifyStat', target: { type: 'all', filter: { side: 'any', kind: 'minion' } },
        stat: 'health', op: 'set', value: 1, duration: 'permanent' },
    ] }],
    tags: ['aoe'],
  },
  {
    id: 'paladin-06', name: 'Щитоносец Бастиона', type: 'minion', cost: 2, attack: 2, health: 2,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: ['divineShield'], abilities: [], auras: [],
    tags: ['shield'],
  },
  {
    id: 'paladin-07', name: 'Призыв клятвы', type: 'spell', cost: 3,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'summon', cardId: 'paladin-15', count: 3 },
      { type: 'equipWeapon', cardId: 'paladin-03' },
    ] }],
    tags: ['summon', 'weapon'],
  },
  {
    id: 'paladin-08', name: 'Инквизитор-миротворец', type: 'minion', cost: 3, attack: 3, health: 3,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [
      { type: 'modifyStat', target: { type: 'chosen', filter: { side: 'enemy', kind: 'minion' } },
        stat: 'attack', op: 'set', value: 1, duration: 'permanent' },
    ] }],
    tags: ['tempo'],
  },
  {
    id: 'paladin-09', name: 'Благословение бастиона', type: 'spell', cost: 4,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'modifyStat', target: chosenMinion, stat: 'attack', op: 'add', value: 4, duration: 'permanent' },
      { type: 'modifyStat', target: chosenMinion, stat: 'health', op: 'add', value: 4, duration: 'permanent' },
    ] }],
    tags: ['buff'],
  },
  {
    id: 'paladin-10', name: 'Карающий импульс', type: 'spell', cost: 4,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'character' } }, amount: 2 },
    ] }],
    tags: ['aoe', 'removal'],
  },
  {
    id: 'paladin-11', name: 'Меч Истинного Света', type: 'weapon', cost: 4, attack: 4, durability: 2,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'beforeAttack' }, effects: [{ type: 'heal', target: 'friendlyHero', amount: 2 }] }],
    tags: ['weapon', 'heal'],
  },
  {
    id: 'paladin-12', name: 'Суд Ордена', type: 'spell', cost: 4,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: chosenCharacter, amount: 3 }, { type: 'draw', count: 1 },
    ] }],
    tags: ['removal', 'draw'],
  },
  {
    id: 'paladin-13', name: 'Страж Цитадели', type: 'minion', cost: 7, attack: 5, health: 6,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [{ type: 'heal', target: 'friendlyHero', amount: 6 }] }],
    tags: ['heal'],
  },
  {
    id: 'paladin-14', name: 'Верховный храмовник Аурелиан', type: 'minion', cost: 8, attack: 6, health: 6,
    class: 'paladin', faction: 'protectorate', rarity: 'legendary', keywords: ['divineShield', 'taunt'], auras: [],
    abilities: [{ trigger: { on: 'deathrattle' }, effects: [{ type: 'equipWeapon', cardId: 'paladin-16' }] }],
    tags: ['shield', 'taunt', 'weapon'],
  },
  {
    id: 'paladin-15', name: 'Рекрут Разлома', type: 'minion', cost: 1, attack: 1, health: 1,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], abilities: [], auras: [],
    token: true, tags: [],
  },
  {
    id: 'paladin-16', name: 'Осколок Рассвета', type: 'weapon', cost: 5, attack: 4, durability: 3,
    class: 'paladin', faction: 'protectorate', rarity: 'common', keywords: [], abilities: [], auras: [],
    token: true, tags: ['weapon'],
  },
];
