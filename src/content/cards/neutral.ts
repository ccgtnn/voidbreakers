import type { CardDef } from '../../effects/index';

const chosenCharacter = { type: 'chosen', filter: { side: 'any', kind: 'character' } } as const;
const frozen = { status: 'frozen', duration: 'permanent' } as const;

export const neutralCards: CardDef[] = [
  {
    id: 'neutral-01', name: 'Сержант-подстрекатель', type: 'minion', cost: 1, attack: 1, health: 1,
    class: 'neutral', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [
      { type: 'modifyStat', target: { type: 'chosen', filter: { side: 'any', kind: 'minion' } },
        stat: 'attack', op: 'add', value: 2, duration: 'thisTurn' },
    ] }],
    tags: ['tempo'],
  },
  {
    id: 'neutral-02', name: 'Оруженосец врат', type: 'minion', cost: 1, attack: 1, health: 1,
    class: 'neutral', rarity: 'common', keywords: ['divineShield'], abilities: [], auras: [],
    tags: ['shield'],
  },
  {
    id: 'neutral-03', name: 'Ледяной осколок', type: 'minion', cost: 1, attack: 2, health: 1,
    class: 'neutral', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [
      { type: 'addStatus', target: chosenCharacter, ...frozen },
    ] }],
    tags: ['freeze'],
  },
  {
    id: 'neutral-04', name: 'Трюмный сборщик', type: 'minion', cost: 2, attack: 2, health: 1,
    class: 'neutral', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'deathrattle' }, effects: [{ type: 'draw', count: 1 }] }],
    tags: ['draw'],
  },
  {
    id: 'neutral-05', name: 'Ржавоед', type: 'minion', cost: 2, attack: 3, health: 2,
    class: 'neutral', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [{ type: 'destroyWeapon', side: 'enemy' }] }],
    tags: ['tech'],
  },
  {
    id: 'neutral-06', name: 'Кровник-начётчик', type: 'minion', cost: 2, attack: 1, health: 2,
    class: 'neutral', rarity: 'rare', keywords: [{ type: 'spellDamage', amount: 1 }], auras: [],
    abilities: [{ trigger: { on: 'deathrattle' }, effects: [{ type: 'draw', count: 1 }] }],
    tags: ['spell-damage', 'draw'],
  },
  {
    id: 'neutral-07', name: 'Вестник Угасания', type: 'minion', cost: 2, attack: 0, health: 7,
    class: 'neutral', rarity: 'epic', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'turnStart', whose: 'friendly' }, effects: [
      { type: 'destroy', target: { type: 'all', filter: { side: 'any', kind: 'minion' } } },
    ] }],
    tags: ['board-clear'],
  },
  {
    id: 'neutral-08', name: 'Жатвенный голем', type: 'minion', cost: 3, attack: 2, health: 3,
    class: 'neutral', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'deathrattle' }, effects: [
      { type: 'summon', cardId: 'neutral-09', count: 1 },
    ] }],
    tags: ['value'],
  },
  {
    id: 'neutral-09', name: 'Обломок голема', type: 'minion', cost: 1, attack: 2, health: 1,
    class: 'neutral', rarity: 'common', keywords: [], abilities: [], auras: [],
    token: true, tags: [],
  },
  {
    id: 'neutral-10', name: 'Смоляной страж', type: 'minion', cost: 3, attack: 1, health: 5,
    class: 'neutral', rarity: 'common', keywords: ['taunt'], abilities: [],
    auras: [{ stat: 'attack', op: 'add', value: 2, scope: 'source', condition: 'opponentTurn' }],
    tags: ['taunt'],
  },
  {
    id: 'neutral-11', name: 'Послушник боли', type: 'minion', cost: 3, attack: 1, health: 3,
    class: 'neutral', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'damaged', who: 'source' }, effects: [{ type: 'draw', count: 1 }] }],
    tags: ['draw'],
  },
  {
    id: 'neutral-12', name: 'Лекарь пустошей', type: 'minion', cost: 3, attack: 3, health: 3,
    class: 'neutral', rarity: 'common', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [
      { type: 'heal', target: chosenCharacter, amount: 3 },
    ] }],
    tags: ['heal'],
  },
  {
    id: 'neutral-13', name: 'Стражник заставы', type: 'minion', cost: 4, attack: 3, health: 5,
    class: 'neutral', rarity: 'common', keywords: ['taunt'], abilities: [], auras: [],
    tags: ['taunt'],
  },
  {
    id: 'neutral-14', name: 'Охотник на гигантов', type: 'minion', cost: 4, attack: 4, health: 2,
    class: 'neutral', rarity: 'epic', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [
      { type: 'destroy', target: { type: 'chosen', filter: { side: 'any', kind: 'minion', attackAtLeast: 7 } } },
    ] }],
    tags: ['removal'],
  },
  {
    id: 'neutral-15', name: 'Лазурный толкователь', type: 'minion', cost: 5, attack: 4, health: 4,
    class: 'neutral', rarity: 'rare', keywords: [{ type: 'spellDamage', amount: 1 }], auras: [],
    abilities: [{ trigger: { on: 'battlecry' }, effects: [{ type: 'draw', count: 1 }] }],
    tags: ['spell-damage', 'draw'],
  },
  {
    id: 'neutral-16', name: 'Неотступный страж врат', type: 'minion', cost: 6, attack: 5, health: 5,
    class: 'neutral', rarity: 'legendary', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'deathrattle' }, effects: [
      { type: 'summon', cardId: 'neutral-17', count: 1 },
    ] }],
    tags: ['value'],
  },
  {
    id: 'neutral-17', name: 'Дух стража', type: 'minion', cost: 4, attack: 4, health: 4,
    class: 'neutral', rarity: 'common', keywords: ['taunt'], abilities: [], auras: [],
    token: true, tags: ['taunt'],
  },
  {
    id: 'neutral-18', name: 'Пепельный барон', type: 'minion', cost: 7, attack: 7, health: 6,
    class: 'neutral', rarity: 'legendary', keywords: [], auras: [],
    abilities: [{ trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [
      { type: 'damage', target: { type: 'all', filter: {
        side: 'any', kind: 'character', excludeSource: true,
      } }, amount: 2 },
    ] }],
    tags: ['board-clear'],
  },
  {
    id: 'coin', name: 'Монета', type: 'spell', cost: 0,
    class: 'neutral', rarity: 'free', token: true, keywords: [], auras: [],
    tags: ['tempo'],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'modifyStat', target: 'friendlyPlayer', stat: 'tempMana', op: 'add', value: 1, duration: 'thisTurn' },
    ] }],
  },
];
