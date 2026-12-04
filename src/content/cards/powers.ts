import type { CardDef } from '../../effects/index';

export const powerCards: CardDef[] = [
  {
    id: 'power-virgil', name: 'Укрепиться', type: 'heroPower', cost: 2,
    class: 'warrior', faction: 'protectorate', rarity: 'free', token: true,
    keywords: [], auras: [], tags: ['armor'],
    abilities: [{ trigger: { on: 'spell' }, effects: [{ type: 'gainArmor', amount: 2 }] }],
  },
  {
    id: 'power-soladris', name: 'Ментальный укол', type: 'heroPower', cost: 2,
    class: 'mage', faction: 'choir', rarity: 'free', token: true,
    keywords: [], auras: [], tags: ['ping'],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'damage', target: { type: 'chosen', filter: { side: 'any', kind: 'character' } }, amount: 1 },
    ] }],
  },
  {
    id: 'power-kael', name: 'Зов ополчения', type: 'heroPower', cost: 2,
    class: 'paladin', faction: 'protectorate', rarity: 'free', token: true,
    keywords: [], auras: [], tags: ['summon'],
    abilities: [{ trigger: { on: 'spell' }, effects: [{ type: 'summon', cardId: 'paladin-15', count: 1 }] }],
  },
  {
    id: 'power-irga', name: 'Точный выстрел', type: 'heroPower', cost: 2,
    class: 'hunter', faction: 'flawless', rarity: 'free', token: true,
    keywords: [], auras: [], tags: ['removal'],
    abilities: [{ trigger: { on: 'spell' }, effects: [{ type: 'damage', target: 'enemyHero', amount: 2 }] }],
  },
  {
    id: 'power-serafina', name: 'Резонанс света', type: 'heroPower', cost: 2,
    class: 'priest', faction: 'choir', rarity: 'free', token: true,
    keywords: [], auras: [], tags: ['heal'],
    abilities: [{ trigger: { on: 'spell' }, effects: [
      { type: 'heal', target: { type: 'chosen', filter: { kind: 'character' } }, amount: 2 },
    ] }],
  },
];
