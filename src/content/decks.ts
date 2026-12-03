export type DeckDef = {
  id: string;
  name: string;
  hero: 'virgil' | 'soladris' | 'kael' | 'irga';
  cards: string[];
};

export const starterDecks: DeckDef[] = [
  {
    id: 'starter-virgil',
    name: 'Бастион Ардена',
    hero: 'virgil',
    cards: [
      'warrior-01', 'warrior-01',
      'warrior-02',
      'warrior-03', 'warrior-03',
      'warrior-04', 'warrior-04',
      'warrior-05', 'warrior-05',
      'warrior-06', 'warrior-06',
      'warrior-07', 'warrior-07',
      'warrior-08',
      'warrior-09', 'warrior-09',
      'warrior-10',
      'warrior-11',
      'warrior-12',
      'warrior-13',
      'warrior-14',
      'warrior-15',
      'neutral-05',
      'neutral-11', 'neutral-11',
      'neutral-13', 'neutral-13',
      'neutral-14',
      'neutral-12',
      'neutral-04',
    ],
  },
  {
    id: 'starter-soladris',
    name: 'Тишина льда',
    hero: 'soladris',
    cards: [
      'mage-01', 'mage-01',
      'mage-02', 'mage-02',
      'mage-03',
      'mage-05', 'mage-05',
      'mage-06', 'mage-06',
      'mage-07',
      'mage-08',
      'mage-09', 'mage-09',
      'mage-10',
      'mage-11',
      'mage-12', 'mage-12',
      'mage-13', 'mage-13',
      'mage-14',
      'mage-15',
      'mage-16',
      'neutral-03', 'neutral-03',
      'neutral-06',
      'neutral-15',
      'neutral-04',
      'neutral-12',
      'neutral-13',
      'neutral-16',
    ],
  },
  {
    id: 'starter-kael',
    name: 'Клятва бастиона',
    hero: 'kael',
    cards: [
      'paladin-02', 'paladin-02',
      'paladin-05', 'paladin-05',
      'paladin-06', 'paladin-06',
      'paladin-07', 'paladin-07',
      'paladin-08', 'paladin-08',
      'paladin-09', 'paladin-09',
      'paladin-10', 'paladin-10',
      'paladin-11', 'paladin-11',
      'paladin-12', 'paladin-12',
      'paladin-13', 'paladin-13',
      'paladin-14',
      'neutral-01', 'neutral-02', 'neutral-03', 'neutral-05',
      'neutral-04', 'neutral-06', 'neutral-15',
      'neutral-10', 'neutral-13',
    ],
  },
  {
    id: 'starter-irga', name: 'Стая Безупречных', hero: 'irga',
    cards: [
      'hunter-01', 'hunter-01',
      'hunter-02', 'hunter-02',
      'hunter-03', 'hunter-03',
      'hunter-04', 'hunter-04',
      'hunter-06', 'hunter-06',
      'hunter-07', 'hunter-07',
      'hunter-09', 'hunter-09',
      'hunter-10', 'hunter-10',
      'hunter-12', 'hunter-12',
      'hunter-13', 'hunter-13',
      'hunter-14',
      'neutral-01', 'neutral-01', 'neutral-02', 'neutral-05', 'neutral-05',
      'neutral-14', 'neutral-14', 'neutral-04', 'neutral-04',
    ],
  },
];

export function getDeck(id: string): DeckDef | undefined {
  return starterDecks.find((deck) => deck.id === id);
}
