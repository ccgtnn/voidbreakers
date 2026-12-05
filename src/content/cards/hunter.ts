import type { CardDef } from '../../effects/index';

const character = { type: 'chosen', filter: { side: 'any', kind: 'character' } } as const;
const beast = { type: 'chosen', filter: { side: 'friendly', kind: 'minion', tribe: 'beast' } } as const;
const enemyMinion = { side: 'enemy', kind: 'minion' } as const;

export const hunterCards: CardDef[] = [
  {
    id: 'hunter-01', name: 'Прицельный выстрел', type: 'spell', cost: 1,
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], auras: [], tags: ['removal'],
    abilities: [{ trigger: { on: 'spell' }, effects: [{ type: 'damage', target: character, amount: 2 }] }],
  },
  {
    id: 'hunter-02', name: 'Метка Безупречных', type: 'spell', cost: 1,
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], auras: [], tags: ['removal'],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'modifyStat', target: { type: 'chosen', filter: { side: 'any', kind: 'minion' } },
        stat: 'health', op: 'set', value: 1, duration: 'permanent' },
    ] }],
  },
  {
    id: 'hunter-03', name: 'Альфа-гончая', type: 'minion', cost: 1, attack: 1, health: 1, tribes: ['beast'],
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], abilities: [], tags: ['buff'],
    auras: [{ stat: 'attack', op: 'add', value: 1,
      scope: { side: 'friendly', kind: 'minion', tribe: 'beast', excludeSource: true } }],
  },
  {
    id: 'hunter-04', name: 'Механо-падальщик', type: 'minion', cost: 2, attack: 2, health: 2, tribes: ['beast'],
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], auras: [], tags: ['buff'],
    abilities: [{ trigger: { on: 'minionDied', who: 'friendly', whose: 'friendly', tribe: 'beast' }, effects: [
      { type: 'modifyStat', target: 'source', stat: 'attack', op: 'add', value: 2, duration: 'permanent' },
      { type: 'modifyStat', target: 'source', stat: 'health', op: 'add', value: 1, duration: 'permanent' },
    ] }],
  },
  {
    id: 'hunter-05', name: 'Резонансная мина', type: 'spell', cost: 2,
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], auras: [], tags: ['aoe'], abilities: [],
    secret: { trigger: { on: 'beforeAttack', who: 'enemy', targetKind: 'hero' }, effects: [
      { type: 'damage', target: { type: 'all', filter: { kind: 'character', side: 'enemy' } }, amount: 2 },
    ] },
  },
  {
    id: 'hunter-06', name: 'Приказ: Устранить', type: 'spell', cost: 3,
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], auras: [], tags: ['removal'],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'if', condition: { type: 'countAtLeast', filter: { side: 'friendly', kind: 'minion', tribe: 'beast' }, value: 1 },
        then: [{ type: 'damage', target: character, amount: 5 }],
        else: [{ type: 'damage', target: character, amount: 3 }] },
    ] }],
  },
  {
    id: 'hunter-07', name: 'Зов стаи', type: 'spell', cost: 3,
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], auras: [], tags: ['summon'],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'summon', cardId: 'hunter-15', count: { type: 'count', filter: enemyMinion } },
    ] }],
  },
  {
    id: 'hunter-08', name: 'Карабин Безупречных', type: 'weapon', cost: 3, attack: 3, durability: 2,
    class: 'hunter', faction: 'flawless', rarity: 'rare', keywords: [], auras: [], tags: [],
    abilities: [{ trigger: { on: 'secretRevealed', who: 'friendly' }, effects: [
      { type: 'modifyStat', target: 'source', stat: 'durability', op: 'add', value: 1, duration: 'permanent' },
    ] }],
  },
  {
    id: 'hunter-09', name: 'Смертельный выстрел', type: 'spell', cost: 3,
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], auras: [], tags: ['removal'],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'destroy', target: { type: 'random', filter: enemyMinion, count: 1 } },
    ] }],
  },
  {
    id: 'hunter-10', name: 'Повелитель стаи', type: 'minion', cost: 4, attack: 4, health: 3,
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], auras: [], tags: ['buff', 'taunt'],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [
      { type: 'modifyStat', target: beast, stat: 'attack', op: 'add', value: 2, duration: 'permanent' },
      { type: 'modifyStat', target: beast, stat: 'health', op: 'add', value: 2, duration: 'permanent' },
      { type: 'addKeyword', target: beast, keyword: 'taunt', duration: 'permanent' },
    ] }],
  },
  {
    id: 'hunter-11', name: 'Призматический залп', type: 'spell', cost: 4,
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], auras: [], tags: ['aoe', 'removal'],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: { type: 'random', filter: enemyMinion, count: 2 }, amount: 3 },
    ] }],
  },
  {
    id: 'hunter-12', name: 'Золотой панцирник', type: 'minion', cost: 5, attack: 2, health: 5, tribes: ['beast'],
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], abilities: [], tags: ['charge'],
    auras: [{ keyword: 'charge', scope: { side: 'friendly', kind: 'minion', tribe: 'beast' } }],
  },
  {
    id: 'hunter-13', name: 'Прайм-хищник', type: 'minion', cost: 6, attack: 6, health: 5, tribes: ['beast'],
    class: 'hunter', faction: 'flawless', rarity: 'rare', keywords: [], auras: [], tags: ['summon'],
    abilities: [{ trigger: { on: 'deathrattle' }, effects: [{ type: 'summon', cardId: 'hunter-16', count: 2 }] }],
  },
  {
    id: 'hunter-14', name: 'Альфа-Бегемот Гронд', type: 'minion', cost: 9, attack: 8, health: 8, tribes: ['beast'],
    class: 'hunter', faction: 'flawless', rarity: 'legendary', keywords: ['charge'], abilities: [], auras: [], tags: ['charge'],
  },
  {
    id: 'hunter-15', name: 'Гончая-загонщица', type: 'minion', cost: 1, attack: 1, health: 1, tribes: ['beast'],
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: ['charge'], abilities: [], auras: [],
    token: true, tags: ['charge'],
  },
  {
    id: 'hunter-16', name: 'Щенок стаи', type: 'minion', cost: 1, attack: 2, health: 2, tribes: ['beast'],
    class: 'hunter', faction: 'flawless', rarity: 'common', keywords: [], abilities: [], auras: [], token: true, tags: [],
  },
];
